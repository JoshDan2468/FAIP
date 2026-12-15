import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { inferenceInputSchema, inferenceResponseSchema } from "@faip/contracts";
import { createInferenceClient } from "../integrations/inference.js";

const fixture = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../services/inference/tests/fixtures/${name}.json`, import.meta.url),
      "utf8",
    ),
  );
const input = inferenceInputSchema.parse(fixture("input"));
const manifest = JSON.parse(
  readFileSync(
    new URL("../../../../services/inference/model-manifest.json", import.meta.url),
    "utf8",
  ),
) as { modelVersion: string };
const config = {
  internalUrl: "http://127.0.0.1:8001",
  serviceToken: "disposable-service-test-token-0123456789",
};
const responseBody = () => ({
  modelVersion: manifest.modelVersion,
  prediction: (fixture("baselines") as Record<string, unknown>).baseline,
});

describe("prepared internal inference adapter", () => {
  it("rejects non-finite numbers for every raw numeric field", () => {
    for (const field of Object.keys(input))
      for (const value of [NaN, Infinity, -Infinity])
        expect(inferenceInputSchema.safeParse({ ...input, [field]: value }).success).toBe(false);
  });
  it("times out while reading a response body, without forwarding stream errors", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      async (_url, options) =>
        new Response(
          new ReadableStream({
            start(controller) {
              options?.signal?.addEventListener(
                "abort",
                () => controller.error(new Error("private stream details")),
                { once: true },
              );
            },
          }),
          { headers: { "content-type": "application/json" } },
        ),
    );
    await expect(
      createInferenceClient({ ...config, timeoutMs: 5 }, fetcher).predict(input),
    ).rejects.toMatchObject({ code: "TIMEOUT" });
  });
  it("validates actual Python output and sends only raw model inputs and service credentials", async () => {
    const output = responseBody();
    expect(inferenceResponseSchema.parse(output)).toEqual(output);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json(output));
    expect(await createInferenceClient(config, fetcher).predict(input)).toEqual(output);
    expect(fetcher).toHaveBeenCalledWith(
      new URL("http://127.0.0.1:8001/predict"),
      expect.objectContaining({
        method: "POST",
        redirect: "error",
        cache: "no-store",
        body: JSON.stringify(input),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.serviceToken}`,
        },
      }),
    );
  });
  it("rejects provisional UI fields, non-finite values, missing fields and fractional insulation before fetching", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const client = createInferenceClient(config, fetcher);
    for (const value of [
      { ...input, assetId: "unmapped" },
      { ...input, P_inlet: Infinity },
      { ...input, insulation: 0.5 },
      { T_inlet: 40 },
    ])
      await expect(client.predict(value as typeof input)).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([401, 500, 503, 422])("sanitizes upstream failure %s", async (status) => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("sensitive upstream body", { status }));
    await expect(createInferenceClient(config, fetcher).predict(input)).rejects.toMatchObject({
      code: status === 422 ? "MODEL_REJECTED" : "UNAVAILABLE",
    });
  });
  it("aborts timed-out calls without returning network error details", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => reject(new Error("private hostname")), {
            once: true,
          });
        }),
    );
    await expect(
      createInferenceClient({ ...config, timeoutMs: 5 }, fetcher).predict(input),
    ).rejects.toMatchObject({ code: "TIMEOUT" });
  });
  it.each([
    Response.json({ modelVersion: "fake", prediction: {} }),
    new Response("not JSON", { headers: { "content-type": "application/json" } }),
    new Response("html"),
    new Response("x".repeat(131073), { headers: { "content-type": "application/json" } }),
  ])("rejects malformed or oversized output", async (response) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    await expect(createInferenceClient(config, fetcher).predict(input)).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
  it("rejects request paths, credentials in URLs and invalid timeout configuration", () => {
    for (const internalUrl of [
      "file:///private",
      "http://user:password@localhost",
      "http://localhost/route",
      "http://localhost?token=secret",
    ])
      expect(() => createInferenceClient({ ...config, internalUrl })).toThrow();
    expect(() => createInferenceClient({ ...config, serviceToken: "short" })).toThrow();
    expect(() => createInferenceClient({ ...config, timeoutMs: 0 })).toThrow();
  });
});

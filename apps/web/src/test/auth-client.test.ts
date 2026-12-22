import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthenticationError, authRequest } from "@/lib/auth-client";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function rejectWhenAborted(signal: AbortSignal | null | undefined) {
  return new Promise<Response>((_resolve, reject) => {
    const abort = () => reject(new DOMException("The request was aborted", "AbortError"));
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}

describe("authentication request timeout and cancellation", () => {
  it("bounds time waiting for response headers without retrying the request", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      rejectWhenAborted(init?.signal),
    );
    vi.stubGlobal("fetch", fetcher);

    const pending = authRequest("/verify-email-code", {
      email: "ada@example.test",
      code: "000042",
    });
    const timedOut = expect(pending).rejects.toMatchObject({
      code: "REQUEST_TIMEOUT",
      message: expect.stringContaining("Try signing in first"),
    });
    await vi.advanceTimersByTimeAsync(90_000);

    await timedOut;
    expect(fetcher).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("bounds time consuming a response body and clears its timeout", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const signal = init?.signal;
      return {
        ok: true,
        status: 200,
        json: () => rejectWhenAborted(signal),
      } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetcher);

    const pending = authRequest("/verify-email-code", {
      email: "ada@example.test",
      code: "000042",
    });
    const timedOut = expect(pending).rejects.toMatchObject({
      code: "REQUEST_TIMEOUT",
      message: expect.stringContaining("It may already have completed"),
    });
    await vi.advanceTimersByTimeAsync(90_000);

    await timedOut;
    expect(fetcher).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("honours caller cancellation and clears the timeout", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      rejectWhenAborted(init?.signal),
    );
    vi.stubGlobal("fetch", fetcher);
    const caller = new AbortController();

    const pending = authRequest("/sign-out", {}, { signal: caller.signal });
    caller.abort();

    await expect(pending).rejects.toMatchObject({ code: "REQUEST_CANCELLED" });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the timeout after a normal response", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async () => Response.json({ status: true }));
    vi.stubGlobal("fetch", fetcher);

    await expect(
      authRequest("/verify-email-code", { email: "ada@example.test", code: "000042" }),
    ).resolves.toEqual({
      status: true,
    });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

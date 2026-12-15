import {
  inferenceInputSchema,
  inferenceResponseSchema,
  type InferenceInput,
} from "@faip/contracts";

export class InferenceError extends Error {
  constructor(
    public readonly code:
      "INVALID_INPUT" | "UNAVAILABLE" | "TIMEOUT" | "INVALID_RESPONSE" | "MODEL_REJECTED",
  ) {
    super(`Inference ${code.toLowerCase().replaceAll("_", " ")}`);
  }
}
export interface InferenceConfig {
  internalUrl: string;
  serviceToken: string;
  timeoutMs?: number;
}
export type InferenceClient = ReturnType<typeof createInferenceClient>;

// Prepared integration only: no browser/public route calls this adapter yet.
// The caller supplies operator configuration, never request-controlled URLs or credentials.
export function createInferenceClient(config: InferenceConfig, fetcher: typeof fetch = fetch) {
  const origin = new URL(config.internalUrl);
  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/"
  )
    throw new Error("Inference URL must be a configured HTTP(S) origin");
  if (
    config.serviceToken.length < 32 ||
    config.serviceToken.trim() !== config.serviceToken ||
    /[\r\n]/.test(config.serviceToken)
  )
    throw new Error("Invalid inference service credential");
  const timeoutMs = config.timeoutMs ?? 5000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000)
    throw new Error("Invalid inference timeout");
  return {
    async predict(input: InferenceInput) {
      const parsed = inferenceInputSchema.safeParse(input);
      if (!parsed.success) throw new InferenceError("INVALID_INPUT");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetcher(new URL("/predict", origin), {
          method: "POST",
          redirect: "error",
          cache: "no-store",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.serviceToken}`,
          },
          body: JSON.stringify(parsed.data),
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw new InferenceError(response.status === 422 ? "MODEL_REJECTED" : "UNAVAILABLE");
        }
        if (!response.headers.get("content-type")?.includes("application/json"))
          throw new InferenceError("INVALID_RESPONSE");
        // Bound the complete response, including chunked bodies, before JSON parsing.
        const reader = response.body?.getReader();
        if (!reader) throw new InferenceError("INVALID_RESPONSE");
        const chunks: Uint8Array[] = [];
        let size = 0;
        try {
          for (;;) {
            const chunk = await reader.read();
            if (chunk.done) break;
            size += chunk.value.byteLength;
            if (size > 131072) throw new InferenceError("INVALID_RESPONSE");
            chunks.push(chunk.value);
          }
        } finally {
          await reader.cancel();
        }
        let body: unknown;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
          throw new InferenceError("INVALID_RESPONSE");
        }
        const output = inferenceResponseSchema.safeParse(body);
        if (!output.success) throw new InferenceError("INVALID_RESPONSE");
        return output.data;
      } catch (error) {
        if (controller.signal.aborted) throw new InferenceError("TIMEOUT");
        if (error instanceof InferenceError) throw error;
        throw new InferenceError("UNAVAILABLE");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

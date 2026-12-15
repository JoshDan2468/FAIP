import type { ZodType } from "zod";
import { ApiError } from "../shared/errors.js";

export function parseRequest<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiError(422, "VALIDATION_ERROR", "Invalid request parameters");
  return result.data;
}

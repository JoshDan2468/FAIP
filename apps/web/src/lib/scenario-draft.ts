import { modelInputSpecification } from "@faip/contracts";

export function parseDraftValues(values: {
  modelInputs: Record<string, string>;
  inputSources: Record<string, string>;
}) {
  const modelInputs: Record<string, number> = {};
  const inputSources: Record<string, string> = {};
  const invalidFields: string[] = [];

  for (const field of modelInputSpecification) {
    const raw = values.modelInputs[field.name]?.trim();
    if (raw) {
      const parsed = Number(raw);
      if (
        !Number.isFinite(parsed) ||
        (field.expectedType === "integer" && !Number.isInteger(parsed))
      ) {
        invalidFields.push(field.name);
      } else {
        modelInputs[field.name] = parsed;
      }
    }
    const source = values.inputSources[field.name]?.trim();
    if (source) inputSources[field.name] = source;
  }

  return { modelInputs, inputSources, invalidFields };
}

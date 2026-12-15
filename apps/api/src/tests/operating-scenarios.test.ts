import { describe, expect, it } from "vitest";
import {
  inferenceInputSchema,
  modelInputSpecification,
  operatingScenarioCreateSchema,
  scenarioModelInputsSchema,
} from "@faip/contracts";

describe("legacy model input specification and scenario drafts", () => {
  it("documents exactly the required fields declared by the active strict prediction contract", () => {
    const names = Object.keys(inferenceInputSchema.shape);
    expect(modelInputSpecification.map((field) => field.name)).toEqual(names);
    expect(modelInputSpecification).toHaveLength(18);
    expect(modelInputSpecification.every((field) => field.required)).toBe(true);
    expect(modelInputSpecification.every((field) => field.range.startsWith("No scientifically approved range established"))).toBe(true);
  });

  it("keeps integer insulation while allowing incomplete draft values", () => {
    expect(scenarioModelInputsSchema.safeParse({ insulation: 1 }).success).toBe(true);
    expect(scenarioModelInputsSchema.safeParse({ insulation: 1.5 }).success).toBe(false);
    expect(scenarioModelInputsSchema.safeParse({ insulation: "1" }).success).toBe(false);
    expect(operatingScenarioCreateSchema.safeParse({ name: "Restart" }).success).toBe(true);
    expect(
      scenarioModelInputsSchema.safeParse({ T_inlet: 1, unapproved_or_unknown: 2 }).success,
    ).toBe(false);
  });
});

import { useMemo, useState } from "react";
import { modelInputSpecification, type ScenarioModelInputs } from "@faip/contracts";
import { Check, ChevronDown, CircleAlert, Rows3, Waypoints } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type ScenarioInputDraft = {
  modelInputs: Record<string, string>;
  inputSources: Record<string, string>;
};

type Props = {
  draft: ScenarioInputDraft;
  invalidFields: readonly string[];
  disabled?: boolean;
  onValueChange(name: string, value: string): void;
  onSourceChange(name: string, value: string): void;
};

export const fieldLabels: Record<(typeof modelInputSpecification)[number]["name"], string> = {
  T_inlet: "Inlet temperature",
  P_inlet: "Inlet pressure",
  Q_gas: "Gas flow input",
  Q_oil: "Oil flow input",
  Q_water: "Water flow input",
  D_pipe: "Pipeline diameter",
  T_seawater: "Seawater temperature",
  gas_gravity: "Gas gravity",
  oil_API: "Oil API gravity",
  salinity: "Salinity",
  H2S: "H₂S composition",
  CO2: "CO₂ composition",
  wax_content: "Wax content",
  asphaltene_index: "Asphaltene index",
  insulation: "Insulation code",
  chemical_injection: "Chemical injection input",
  age_days: "Age in days",
  shutdown_time: "Shutdown duration",
};

const fieldGroups = [
  {
    id: "inlet-and-flow",
    title: "Inlet and flow inputs",
    detail: "Temperature, pressure and flow values identified by the model field names.",
    fields: ["T_inlet", "P_inlet", "Q_gas", "Q_oil", "Q_water"],
  },
  {
    id: "pipeline-and-environment",
    title: "Pipeline and environment",
    detail: "Pipeline diameter, seawater temperature and the model's integer insulation code.",
    fields: ["D_pipe", "T_seawater", "insulation", "age_days"],
  },
  {
    id: "fluid-properties",
    title: "Fluid properties and composition",
    detail: "Fluid and composition fields from the original model contract.",
    fields: ["gas_gravity", "oil_API", "salinity", "H2S", "CO2", "wax_content", "asphaltene_index"],
  },
  {
    id: "operating-history",
    title: "Operational and mitigation parameters",
    detail: "Chemical injection and shutdown inputs from the original contract.",
    fields: ["chemical_injection", "shutdown_time"],
  },
] as const;

const allFields = modelInputSpecification;

export function ScenarioInputEditor({
  draft,
  invalidFields,
  disabled = false,
  onValueChange,
  onSourceChange,
}: Props) {
  const [mode, setMode] = useState<"guided" | "all">("guided");
  const [openGroups, setOpenGroups] = useState(() => new Set<string>([fieldGroups[0].id]));
  const invalid = useMemo(() => new Set(invalidFields), [invalidFields]);
  const completeCount = allFields.filter((field) => {
    const value = draft.modelInputs[field.name]?.trim();
    return Boolean(value) && !invalid.has(field.name);
  }).length;

  function renderField(field: (typeof allFields)[number], compact = false) {
    const value = draft.modelInputs[field.name] ?? "";
    const source = draft.inputSources[field.name] ?? "";
    const hasValue = Boolean(value.trim());
    const hasError = invalid.has(field.name);
    const inputId = `scenario-input-${field.name}`;
    const helpId = `${inputId}-help`;
    const errorId = `${inputId}-error`;
    const sourceId = `scenario-source-${field.name}`;

    if (compact) {
      return (
        <tr key={field.name} className="border-t border-border align-top">
          <th scope="row" className="min-w-48 px-3 py-3 text-left font-normal">
            <div className="font-medium">{fieldLabels[field.name]}</div>
            <code className="mt-1 block font-mono text-xs text-muted-foreground">{field.name}</code>
            <p id={helpId} className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
              {field.meaning}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Required by model · {field.expectedType}
            </p>
            <span className="mt-1 inline-block text-[11px] text-amber-700 dark:text-amber-300">
              Unit unresolved
            </span>
          </th>
          <td className="min-w-40 px-3 py-3">
            <Input
              id={inputId}
              data-testid={`model-input-${field.name}`}
              aria-label={`Value for ${field.name} (${field.expectedType})`}
              aria-required="true"
              type="text"
              inputMode={field.expectedType === "integer" ? "numeric" : "decimal"}
              autoComplete="off"
              value={value}
              onChange={(event) => onValueChange(field.name, event.target.value)}
              aria-invalid={hasError}
              aria-describedby={`${helpId} ${errorId}`}
              disabled={disabled}
              className="min-w-32 font-mono"
            />
            <p id={errorId} className={hasError ? "mt-1 text-xs text-destructive" : "sr-only"}>
              {hasError
                ? field.expectedType === "integer"
                  ? `Enter a whole number for ${field.name}.`
                  : `Enter a finite number for ${field.name}.`
                : ""}
            </p>
          </td>
          <td className="min-w-52 px-3 py-3">
            <Input
              id={sourceId}
              aria-label={`Source / provenance note for ${field.name} (optional)`}
              type="text"
              maxLength={500}
              value={source}
              onChange={(event) => onSourceChange(field.name, event.target.value)}
              disabled={disabled}
              placeholder="Optional source note"
            />
            <p className="mt-1 text-right text-[11px] text-muted-foreground">{source.length}/500</p>
          </td>
          <td className="min-w-32 px-3 py-3">
            {hasError ? (
              <span className="inline-flex items-center gap-1 text-xs text-destructive">
                <CircleAlert size={14} aria-hidden="true" /> Invalid type
              </span>
            ) : hasValue ? (
              <span className="inline-flex items-center gap-1 text-xs text-teal-700 dark:text-teal">
                <Check size={14} aria-hidden="true" /> Type valid
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Missing</span>
            )}
          </td>
        </tr>
      );
    }

    return (
      <article
        key={field.name}
        className={`min-w-0 rounded-lg border p-3 ${hasError ? "border-destructive/50 bg-destructive/5" : "border-border bg-card/50"}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Label htmlFor={inputId} className="block font-medium">
              {fieldLabels[field.name]}
            </Label>
            <code className="mt-0.5 block font-mono text-xs text-muted-foreground">
              {field.name}
            </code>
          </div>
          <span
            className={`rounded border px-2 py-0.5 text-[11px] ${hasError ? "border-destructive/30 text-destructive" : hasValue ? "border-teal/30 text-teal-800 dark:text-teal" : "border-border text-muted-foreground"}`}
          >
            {hasError ? "Invalid type" : hasValue ? "Entered" : "Missing"}
          </span>
        </div>
        <p id={helpId} className="mt-2 min-h-10 text-xs leading-5 text-muted-foreground">
          {field.meaning}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-muted-foreground">
            {field.expectedType === "integer" ? "Whole number" : "Number"} · required by model
          </span>
          <span className="font-medium text-amber-700 dark:text-amber-300">Unit unresolved</span>
        </div>
        <Input
          id={inputId}
          data-testid={`model-input-${field.name}`}
          aria-required="true"
          type="text"
          inputMode={field.expectedType === "integer" ? "numeric" : "decimal"}
          autoComplete="off"
          value={value}
          onChange={(event) => onValueChange(field.name, event.target.value)}
          aria-invalid={hasError}
          aria-describedby={`${helpId} ${errorId}`}
          disabled={disabled}
          className="mt-2 font-mono"
        />
        <p
          id={errorId}
          role={hasError ? "alert" : undefined}
          className={hasError ? "mt-1 text-xs text-destructive" : "sr-only"}
        >
          {hasError
            ? field.expectedType === "integer"
              ? `Enter a whole number for ${field.name}.`
              : `Enter a finite number for ${field.name}.`
            : ""}
        </p>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor={sourceId} className="text-xs">
            Source / provenance note for {field.name}{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id={sourceId}
            type="text"
            maxLength={500}
            value={source}
            onChange={(event) => onSourceChange(field.name, event.target.value)}
            disabled={disabled}
            placeholder="Add a source or reference"
          />
          <p className="text-right text-[11px] text-muted-foreground">{source.length}/500</p>
        </div>
      </article>
    );
  }

  return (
    <section aria-labelledby="scenario-inputs-heading" className="space-y-4">
      <div className="rounded-lg border border-border bg-surface-alt/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-teal-700 dark:text-teal">
              Input completeness
            </p>
            <h4 id="scenario-inputs-heading" className="mt-1 text-base font-semibold">
              {completeCount} of 18 values entered with valid field types
            </h4>
          </div>
          <span className="rounded-md border border-border px-2.5 py-1 font-mono text-xs text-muted-foreground">
            {invalid.size} invalid · {18 - completeCount - invalid.size} missing
          </span>
        </div>
        <progress
          className="mt-3 h-2 w-full accent-teal"
          max={18}
          value={completeCount}
          aria-label={`Input completeness: ${completeCount} of 18 values entered with valid field types`}
        />
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Completion tracks transport types only; it is not a scientific readiness result. No units,
          ranges, defaults, or categorical options are approved. Source notes are optional for draft
          saving and required for assessment preparation.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div>
          <h5 className="font-semibold">Model inputs</h5>
          <p className="text-xs text-muted-foreground">
            18 original fields · saved values stay unchanged until Save draft
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Input entry mode">
          <Button
            type="button"
            size="sm"
            variant={mode === "guided" ? "secondary" : "outline"}
            aria-pressed={mode === "guided"}
            onClick={() => setMode("guided")}
          >
            <Waypoints size={16} aria-hidden="true" /> Guided entry
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "all" ? "secondary" : "outline"}
            aria-pressed={mode === "all"}
            onClick={() => setMode("all")}
          >
            <Rows3 size={16} aria-hidden="true" /> View all inputs
          </Button>
        </div>
      </div>

      {mode === "guided" ? (
        <div className="space-y-2">
          {fieldGroups.map((group) => (
            <details
              key={group.id}
              open={openGroups.has(group.id)}
              onToggle={(event) => {
                const open = event.currentTarget.open;
                setOpenGroups((current) => {
                  const next = new Set(current);
                  if (open) next.add(group.id);
                  else next.delete(group.id);
                  return next;
                });
              }}
              className="group rounded-lg border border-border bg-background open:border-teal/35"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <div>
                  <span className="font-medium">{group.title}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {group.fields.length} fields
                  </span>
                  <p className="mt-1 text-xs text-muted-foreground">{group.detail}</p>
                </div>
                <ChevronDown
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="grid gap-3 border-t border-border p-3 md:grid-cols-2">
                {group.fields.map((name) => {
                  const field = allFields.find((item) => item.name === name);
                  return field ? renderField(field) : null;
                })}
              </div>
            </details>
          ))}
        </div>
      ) : (
        <div
          className="max-w-full overflow-x-auto rounded-lg border border-border"
          role="region"
          aria-label="All model inputs; use horizontal scrolling on narrow screens"
          tabIndex={0}
        >
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <caption className="sr-only">
              All 18 model inputs, saved draft values, optional source notes and type status
            </caption>
            <thead className="bg-surface-alt text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-3">
                  Input parameter
                </th>
                <th scope="col" className="px-3 py-3">
                  Draft value
                </th>
                <th scope="col" className="px-3 py-3">
                  Source / provenance
                </th>
                <th scope="col" className="px-3 py-3">
                  Entry status
                </th>
              </tr>
            </thead>
            <tbody>{allFields.map((field) => renderField(field, true))}</tbody>
          </table>
        </div>
      )}
      <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <CircleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0">
          Pasted text remains an unvalidated draft string. FAIP checks finite numbers and the
          integer requirement for <code className="font-mono">insulation</code> before saving;
          invalid values are never silently converted.
        </span>
      </p>
    </section>
  );
}

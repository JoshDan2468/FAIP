import { useMemo, useState } from "react";
import { modelInputSpecification, type ScenarioModelInputs } from "@faip/contracts";
import { ChevronDown, Info, Rows3, Waypoints } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type ScenarioInputDraft = {
  modelInputs: Record<string, string>;
  inputSources: Record<string, string>;
};

type Props = {
  draft: ScenarioInputDraft;
  invalidFields: readonly string[];
  disabled?: boolean;
  activeGroup?: number | undefined;
  mode?: "guided" | "all" | undefined;
  onModeChange?(mode: "guided" | "all"): void;
  sourceNotesOpen?: boolean | undefined;
  onSourceNotesOpenChange?(open: boolean): void;
  showSourceAction?: boolean | undefined;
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
    title: "Inlet & flow",
    detail: "Enter the five values from your engineering data sources.",
    fields: ["T_inlet", "P_inlet", "Q_gas", "Q_oil", "Q_water"],
  },
  {
    id: "pipeline",
    title: "Pipeline",
    detail: "Enter the two pipeline characteristics specified by the model.",
    fields: ["D_pipe", "T_seawater"],
  },
  {
    id: "fluid-properties",
    title: "Fluid properties",
    detail: "Enter fluid properties and composition from the source data.",
    fields: ["gas_gravity", "oil_API", "salinity", "H2S", "CO2"],
  },
  {
    id: "deposits-and-mitigation",
    title: "Deposits & mitigation",
    detail: "Record deposit properties, insulation and chemical injection inputs.",
    fields: ["wax_content", "asphaltene_index", "insulation", "chemical_injection"],
  },
  {
    id: "operations",
    title: "Operations",
    detail: "Enter operating age and shutdown duration inputs.",
    fields: ["age_days", "shutdown_time"],
  },
] as const;

export const scenarioInputGroups = fieldGroups;

const allFields = modelInputSpecification;

export function ScenarioSourceNotesDialog({
  open,
  onOpenChange,
  draft,
  disabled = false,
  onSourceChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  draft: ScenarioInputDraft;
  disabled?: boolean;
  onSourceChange(name: string, value: string): void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="prediction-source-dialog">
        <DialogHeader>
          <DialogTitle>Source notes</DialogTitle>
          <DialogDescription>
            Record where each model input came from. Notes are optional for draft saving; the
            existing assessment preparation requirements still apply.
          </DialogDescription>
        </DialogHeader>
        <div className="prediction-source-dialog-body">
          {fieldGroups.map((group) => (
            <section key={group.id} aria-labelledby={`source-group-${group.id}`}>
              <h3 id={`source-group-${group.id}`}>{group.title}</h3>
              <div className="prediction-source-dialog-fields">
                {group.fields.map((name) => {
                  const field = allFields.find((item) => item.name === name);
                  const source = draft.inputSources[name] ?? "";
                  if (!field) return null;
                  return (
                    <div key={name} className="prediction-source-dialog-field">
                      <p>
                        {fieldLabels[field.name]}
                        <code>{field.name}</code>
                      </p>
                      <TextField
                        id={`prediction-source-${name}`}
                        label={`Source note · ${fieldLabels[field.name]}`}
                        hint={`${source.length}/500 characters · optional for drafts`}
                        width="full"
                        type="text"
                        maxLength={500}
                        value={source}
                        onChange={(event) => onSourceChange(field.name, event.target.value)}
                        disabled={disabled}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <div className="prediction-source-dialog-footer">
          <Button type="button" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ScenarioInputEditor({
  draft,
  invalidFields,
  disabled = false,
  activeGroup,
  mode: providedMode,
  onModeChange,
  sourceNotesOpen: providedSourceNotesOpen,
  onSourceNotesOpenChange,
  showSourceAction = true,
  onValueChange,
  onSourceChange,
}: Props) {
  const [localMode, setLocalMode] = useState<"guided" | "all">("guided");
  const [localSourceNotesOpen, setLocalSourceNotesOpen] = useState(false);
  const mode = providedMode ?? localMode;
  const sourceNotesOpen = providedSourceNotesOpen ?? localSourceNotesOpen;
  const setSourceNotesOpen = onSourceNotesOpenChange ?? setLocalSourceNotesOpen;
  const [openGroups, setOpenGroups] = useState(() => new Set<string>([fieldGroups[0].id]));
  const invalid = useMemo(() => new Set(invalidFields), [invalidFields]);
  function renderField(field: (typeof allFields)[number]) {
    const value = draft.modelInputs[field.name] ?? "";
    const hasError = invalid.has(field.name);
    const inputId = `scenario-input-${field.name}`;

    return (
      <div key={field.name} className="prediction-model-field">
        <div className="prediction-model-field-control">
          <TextField
            id={inputId}
            data-testid={`model-input-${field.name}`}
            label={fieldLabels[field.name]}
            error={
              hasError
                ? field.expectedType === "integer"
                  ? `Enter a whole number for ${fieldLabels[field.name]}.`
                  : `Enter a finite number for ${fieldLabels[field.name]}.`
                : undefined
            }
            width="numeric"
            type="text"
            inputMode={field.expectedType === "integer" ? "numeric" : "decimal"}
            autoComplete="off"
            value={value}
            onChange={(event) => onValueChange(field.name, event.target.value)}
            aria-required="true"
            disabled={disabled}
            controlClassName="font-mono"
          />
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="prediction-field-info"
                aria-label={`Engineering information for ${fieldLabels[field.name]}`}
                title={`About ${fieldLabels[field.name]}`}
              >
                <Info size={16} aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="prediction-field-guidance" align="end">
              <strong>{fieldLabels[field.name]}</strong>
              <p>{field.meaning}</p>
              <p>
                Model key: <code>{field.name}</code>. Expected input: {field.expectedType}. The
                application does not define an approved unit or operating range for this field.
              </p>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    );
  }

  return (
    <section aria-label="Model inputs" className="space-y-3">
      <div
        className="flex flex-wrap items-center justify-end gap-2 border-b border-border pb-2"
        role="group"
        aria-label="Input entry mode"
      >
        <Button
          type="button"
          size="sm"
          variant={mode === "guided" ? "secondary" : "outline"}
          aria-pressed={mode === "guided"}
          onClick={() => {
            setLocalMode("guided");
            onModeChange?.("guided");
          }}
        >
          <Waypoints size={16} aria-hidden="true" /> Guided entry
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "all" ? "secondary" : "outline"}
          aria-pressed={mode === "all"}
          onClick={() => {
            setLocalMode("all");
            onModeChange?.("all");
          }}
        >
          <Rows3 size={16} aria-hidden="true" /> View all inputs
        </Button>
        {showSourceAction && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setSourceNotesOpen(true)}
          >
            Source notes
          </Button>
        )}
      </div>

      {activeGroup !== undefined && mode === "guided" ? (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {(fieldGroups[activeGroup]?.fields ?? []).map((name) => {
            const field = allFields.find((item) => item.name === name);
            return field ? renderField(field) : null;
          })}
        </div>
      ) : mode === "guided" ? (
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
        <div role="group" className="prediction-all-fields-grid" aria-label="All 18 model inputs">
          {allFields.map((field) => renderField(field))}
        </div>
      )}
      {showSourceAction && (
        <ScenarioSourceNotesDialog
          open={sourceNotesOpen}
          onOpenChange={setSourceNotesOpen}
          draft={draft}
          disabled={disabled}
          onSourceChange={onSourceChange}
        />
      )}
    </section>
  );
}

import {
  modelInputSpecification,
  type EngineeringAsset,
  type EngineeringProject,
  type OperatingScenario,
} from "@faip/contracts";
import type { jsPDF } from "jspdf";

export const ENGINEERING_REVIEW_LIMITATION_STATEMENT =
  "Engineering review only. This document does not contain validated hydrate prediction results.";

export type ScenarioInputComparison = {
  name: (typeof modelInputSpecification)[number]["name"];
  left: number | undefined;
  right: number | undefined;
  leftSource: string | undefined;
  rightSource: string | undefined;
  status: "changed" | "unchanged" | "missing-left" | "missing-right" | "missing-both";
};

function savedValue(scenario: OperatingScenario, name: ScenarioInputComparison["name"]) {
  return Object.prototype.hasOwnProperty.call(scenario.modelInputs, name)
    ? scenario.modelInputs[name]
    : undefined;
}

export function compareScenarioInputs(
  left: OperatingScenario,
  right: OperatingScenario,
): ScenarioInputComparison[] {
  if (
    left.id === right.id ||
    left.organisationId !== right.organisationId ||
    left.assetId !== right.assetId
  ) {
    throw new Error("Scenarios must belong to the same workspace and asset.");
  }

  return modelInputSpecification.map((field) => {
    const leftValue = savedValue(left, field.name);
    const rightValue = savedValue(right, field.name);
    const leftMissing = leftValue === undefined;
    const rightMissing = rightValue === undefined;
    const status: ScenarioInputComparison["status"] = leftMissing
      ? rightMissing
        ? "missing-both"
        : "missing-left"
      : rightMissing
        ? "missing-right"
        : Object.is(leftValue, rightValue)
          ? "unchanged"
          : "changed";
    return {
      name: field.name,
      left: leftValue,
      right: rightValue,
      leftSource: left.inputSources[field.name],
      rightSource: right.inputSources[field.name],
      status,
    };
  });
}

export type EngineeringReviewPdfInput = {
  workspace: { id: string; name: string };
  project: EngineeringProject;
  asset: EngineeringAsset;
  scenario: OperatingScenario;
  comparison?: OperatingScenario;
};

export type ReviewInputRow = {
  name: ScenarioInputComparison["name"];
  value: number | undefined;
  source: string | undefined;
};

export type EngineeringReviewDocument = {
  generatedAt: string;
  workspace: EngineeringReviewPdfInput["workspace"];
  project: Pick<EngineeringProject, "id" | "name">;
  asset: Pick<
    EngineeringAsset,
    "id" | "identifier" | "name" | "specifications" | "material" | "assetType"
  >;
  scenario: Pick<
    OperatingScenario,
    | "id"
    | "name"
    | "description"
    | "version"
    | "status"
    | "modelInputs"
    | "inputSources"
    | "readiness"
  >;
  inputs: ReviewInputRow[];
  comparison?: {
    scenario: EngineeringReviewDocument["scenario"];
    inputs: ScenarioInputComparison[];
  };
  limitation: string;
};

export function buildEngineeringReviewDocument(
  input: EngineeringReviewPdfInput,
  generatedAt = new Date(),
): EngineeringReviewDocument {
  const { workspace, project, asset, scenario, comparison } = input;
  if (
    project.organisationId !== workspace.id ||
    asset.organisationId !== workspace.id ||
    asset.projectId !== project.id ||
    scenario.organisationId !== workspace.id ||
    scenario.assetId !== asset.id
  ) {
    throw new Error("Engineering review records do not share the selected workspace and asset.");
  }
  if (
    comparison &&
    (comparison.id === scenario.id ||
      comparison.organisationId !== workspace.id ||
      comparison.assetId !== asset.id)
  ) {
    throw new Error("Compared scenario does not belong to the selected workspace and asset.");
  }

  const snapshot = ({
    id,
    name,
    description,
    version,
    status,
    modelInputs,
    inputSources,
    readiness,
  }: OperatingScenario): EngineeringReviewDocument["scenario"] => ({
    id,
    name,
    description,
    version,
    status,
    modelInputs,
    inputSources,
    readiness,
  });

  return {
    generatedAt: generatedAt.toISOString(),
    workspace,
    project: { id: project.id, name: project.name },
    asset: {
      id: asset.id,
      identifier: asset.identifier,
      name: asset.name,
      material: asset.material,
      assetType: asset.assetType,
      specifications: asset.specifications,
    },
    scenario: snapshot(scenario),
    inputs: modelInputSpecification.map((field) => ({
      name: field.name,
      value: savedValue(scenario, field.name),
      source: scenario.inputSources[field.name],
    })),
    ...(comparison
      ? {
          comparison: {
            scenario: snapshot(comparison),
            inputs: compareScenarioInputs(scenario, comparison),
          },
        }
      : {}),
    limitation: ENGINEERING_REVIEW_LIMITATION_STATEMENT,
  };
}

const specificationRows = (specifications: EngineeringAsset["specifications"]) => [
  ["Length", String(specifications.lengthM), "m"],
  ["Outer diameter", String(specifications.outerDiameterMm), "mm"],
  ["Wall thickness", String(specifications.wallThicknessMm), "mm"],
  ["Design pressure", String(specifications.designPressureBarg), "barg"],
  ["Design temperature", String(specifications.designTemperatureC), "°C"],
  ["Water depth", String(specifications.waterDepthM), "m"],
];

const displayValue = (value: number | undefined) =>
  value === undefined ? "Missing" : String(value);

const sourceValue = (value: string | undefined) => value ?? "No source note recorded";

function lastTableFinalY(doc: jsPDF) {
  const lastAutoTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  if (!lastAutoTable) throw new Error("The PDF table could not be positioned.");
  return lastAutoTable.finalY;
}

function addPageChrome(doc: jsPDF, page: number, pages: number) {
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  doc.setDrawColor(30, 66, 91);
  doc.setLineWidth(0.6);
  doc.line(36, 38, width - 36, 38);
  doc.setTextColor(19, 51, 74);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("FAIP  |  Engineering Review", 36, 29);
  doc.setTextColor(92, 111, 127);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Page ${page} of ${pages}`, width - 36, height - 22, { align: "right" });
  doc.text("Read-only engineering preparation", 36, height - 22);
}

function addSectionTitle(doc: jsPDF, title: string, y: number) {
  doc.setFont("helvetica", "bold");
  doc.setTextColor(14, 54, 79);
  doc.setFontSize(11);
  doc.text(title, 40, y);
  return y + 10;
}

export async function createEngineeringReviewPdf(
  input: EngineeringReviewPdfInput,
  generatedAt = new Date(),
): Promise<Uint8Array> {
  const data = buildEngineeringReviewDocument(input, generatedAt);
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ format: "a4", unit: "pt", compress: false });
  const width = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;

  doc.setFont("helvetica", "bold");
  doc.setTextColor(10, 39, 58);
  doc.setFontSize(22);
  doc.text("Engineering Review", margin, 76);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 92, 110);
  doc.text("Flow Assurance Intelligence Platform", margin, 94);
  doc.text(`Generated ${data.generatedAt}`, margin, 108);

  const limitationLines = doc.splitTextToSize(data.limitation, width - 2 * margin - 20) as string[];
  const limitationHeight = Math.max(34, limitationLines.length * 12 + 18);
  doc.setFillColor(246, 239, 220);
  doc.setDrawColor(203, 154, 57);
  doc.roundedRect(margin, 120, width - 2 * margin, limitationHeight, 4, 4, "FD");
  doc.setFont("helvetica", "bold");
  doc.setTextColor(93, 64, 14);
  doc.setFontSize(10);
  doc.text(limitationLines, margin + 10, 139);

  const pageTableOptions = {
    theme: "grid" as const,
    margin: { left: margin, right: margin, top: 58, bottom: 42 },
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 5,
      overflow: "linebreak" as const,
      valign: "top" as const,
      lineColor: [213, 224, 230] as [number, number, number],
      textColor: [35, 55, 69] as [number, number, number],
    },
    headStyles: {
      fillColor: [16, 58, 83] as [number, number, number],
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: "bold" as const,
    },
    alternateRowStyles: { fillColor: [244, 248, 249] as [number, number, number] },
    rowPageBreak: "avoid" as const,
  };

  let y = 120 + limitationHeight + 18;
  y = addSectionTitle(doc, "Workspace and engineering records", y);
  autoTable(doc, {
    ...pageTableOptions,
    startY: y,
    head: [["Record", "Name / identifier", "Record ID"]],
    body: [
      ["Workspace", data.workspace.name, data.workspace.id],
      ["Project", data.project.name, data.project.id],
      ["Pipeline asset", `${data.asset.identifier} · ${data.asset.name}`, data.asset.id],
    ],
    columnStyles: { 0: { cellWidth: 82 }, 1: { cellWidth: 210 }, 2: { cellWidth: 220 } },
  });

  let nextY = lastTableFinalY(doc) + 22;
  if (nextY > pageHeight - 105) {
    doc.addPage();
    nextY = 74;
  }
  nextY = addSectionTitle(doc, "Saved asset specifications", nextY);
  autoTable(doc, {
    ...pageTableOptions,
    startY: nextY,
    head: [["Specification", "Saved value", "Unit"]],
    body: specificationRows(data.asset.specifications),
    columnStyles: { 0: { cellWidth: 190 }, 1: { cellWidth: 150 }, 2: { cellWidth: 150 } },
  });

  nextY = lastTableFinalY(doc) + 22;
  if (nextY > pageHeight - 130) {
    doc.addPage();
    nextY = 74;
  }
  nextY = addSectionTitle(doc, "Selected operating scenario", nextY);
  autoTable(doc, {
    ...pageTableOptions,
    startY: nextY,
    head: [["Scenario", "Identifier", "Revision / status"]],
    body: [
      [
        data.scenario.name,
        data.scenario.id,
        `Revision ${data.scenario.version} · ${data.scenario.status}`,
      ],
    ],
    columnStyles: { 0: { cellWidth: 190 }, 1: { cellWidth: 210 }, 2: { cellWidth: 90 } },
  });
  let scenarioSectionFinalY = lastTableFinalY(doc);
  if (data.scenario.description) {
    let descriptionY = scenarioSectionFinalY + 18;
    if (descriptionY > pageHeight - 110) {
      doc.addPage();
      descriptionY = 74;
    }
    descriptionY = addSectionTitle(doc, "Scenario description", descriptionY);
    autoTable(doc, {
      ...pageTableOptions,
      startY: descriptionY,
      head: [["Saved description"]],
      body: [[data.scenario.description]],
      rowPageBreak: "auto",
      columnStyles: { 0: { cellWidth: 470 } },
    });
    scenarioSectionFinalY = lastTableFinalY(doc);
  }

  nextY = scenarioSectionFinalY + 22;
  if (nextY > pageHeight - 120) {
    doc.addPage();
    nextY = 74;
  }
  nextY = addSectionTitle(doc, "Saved operating inputs and provenance", nextY);
  autoTable(doc, {
    ...pageTableOptions,
    startY: nextY,
    head: [["Model field", "Saved value", "Unit status", "Source / provenance"]],
    body: data.inputs.map((row) => [
      row.name,
      displayValue(row.value),
      "Unit unresolved",
      sourceValue(row.source),
    ]),
    columnStyles: {
      0: { cellWidth: 100 },
      1: { cellWidth: 88 },
      2: { cellWidth: 92 },
      3: { cellWidth: 210 },
    },
  });

  const readiness = data.scenario.readiness;
  const readinessRows = [
    ["Readiness status", "Blocked"],
    ["Missing required inputs", readiness.missingFields.join(", ") || "None reported"],
    [
      "Invalid input formats",
      readiness.invalidFields.join(", ") || "None reported by readiness service",
    ],
    [
      "Unresolved units and definitions",
      readiness.unresolvedUnitOrDefinitionFields.join(", ") || "No unresolved fields reported",
    ],
    [
      "Unapproved scientific ranges",
      readiness.unapprovedRangeFields.join(", ") || "No unapproved fields reported",
    ],
    ["Missing source notes", readiness.sourceNotesMissing.join(", ") || "None reported"],
    [
      "Engineering configuration",
      "Not assessed — no approved configuration validation rules are available.",
    ],
    ["Model execution", "Unavailable; executionEnabled=false."],
    ["Readiness note", readiness.explanation],
  ];
  nextY = lastTableFinalY(doc) + 22;
  if (nextY > pageHeight - 135) {
    doc.addPage();
    nextY = 74;
  }
  nextY = addSectionTitle(doc, "Readiness findings and scientific limitations", nextY);
  autoTable(doc, {
    ...pageTableOptions,
    startY: nextY,
    head: [["Finding", "Current result"]],
    body: readinessRows,
    columnStyles: { 0: { cellWidth: 150 }, 1: { cellWidth: 360 } },
  });

  if (data.comparison) {
    doc.addPage();
    nextY = addSectionTitle(doc, "Same-asset scenario comparison", 74);
    autoTable(doc, {
      ...pageTableOptions,
      startY: nextY,
      head: [["Scenario", "Identifier", "Revision / status"]],
      body: [
        [
          data.scenario.name,
          data.scenario.id,
          `Revision ${data.scenario.version} · ${data.scenario.status}`,
        ],
        [
          data.comparison.scenario.name,
          data.comparison.scenario.id,
          `Revision ${data.comparison.scenario.version} · ${data.comparison.scenario.status}`,
        ],
      ],
      columnStyles: { 0: { cellWidth: 190 }, 1: { cellWidth: 210 }, 2: { cellWidth: 90 } },
    });
    nextY = lastTableFinalY(doc) + 20;
    nextY = addSectionTitle(doc, "Per-field comparison (no engineering interpretation)", nextY);
    autoTable(doc, {
      ...pageTableOptions,
      startY: nextY,
      head: [
        [
          "Model field",
          "Scenario A value / source",
          "Scenario B value / source",
          "Unit status",
          "Change",
        ],
      ],
      body: data.comparison.inputs.map((row) => [
        row.name,
        `${displayValue(row.left)}\nSource: ${sourceValue(row.leftSource)}`,
        `${displayValue(row.right)}\nSource: ${sourceValue(row.rightSource)}`,
        "Unit unresolved",
        row.status.replaceAll("-", " "),
      ]),
      columnStyles: {
        0: { cellWidth: 72 },
        1: { cellWidth: 145 },
        2: { cellWidth: 145 },
        3: { cellWidth: 75 },
        4: { cellWidth: 53 },
      },
    });
    nextY = lastTableFinalY(doc) + 20;
    if (nextY > pageHeight - 140) {
      doc.addPage();
      nextY = 74;
    }
    nextY = addSectionTitle(doc, "Comparison readiness findings", nextY);
    autoTable(doc, {
      ...pageTableOptions,
      startY: nextY,
      head: [["Finding", "Scenario A", "Scenario B"]],
      body: [
        ["Readiness", "Blocked", "Blocked"],
        [
          "Missing inputs",
          readiness.missingFields.join(", ") || "None reported",
          data.comparison.scenario.readiness.missingFields.join(", ") || "None reported",
        ],
        [
          "Invalid formats",
          readiness.invalidFields.join(", ") || "None reported",
          data.comparison.scenario.readiness.invalidFields.join(", ") || "None reported",
        ],
        [
          "Unresolved units / definitions",
          readiness.unresolvedUnitOrDefinitionFields.join(", ") || "None reported",
          data.comparison.scenario.readiness.unresolvedUnitOrDefinitionFields.join(", ") ||
            "None reported",
        ],
        [
          "Unapproved ranges",
          readiness.unapprovedRangeFields.join(", ") || "None reported",
          data.comparison.scenario.readiness.unapprovedRangeFields.join(", ") || "None reported",
        ],
        [
          "Missing source notes",
          readiness.sourceNotesMissing.join(", ") || "None reported",
          data.comparison.scenario.readiness.sourceNotesMissing.join(", ") || "None reported",
        ],
        [
          "Engineering configuration",
          "Not assessed — no approved configuration rules.",
          "Not assessed — no approved configuration rules.",
        ],
        [
          "Model execution",
          "Unavailable; executionEnabled=false.",
          "Unavailable; executionEnabled=false.",
        ],
      ],
      columnStyles: { 0: { cellWidth: 145 }, 1: { cellWidth: 180 }, 2: { cellWidth: 180 } },
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    addPageChrome(doc, page, pageCount);
  }
  return new Uint8Array(doc.output("arraybuffer"));
}

export async function downloadEngineeringReviewPdf(
  input: EngineeringReviewPdfInput,
  comparison = false,
) {
  const bytes = await createEngineeringReviewPdf(input);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const base = `${input.asset.identifier}-${input.scenario.name}`
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  anchor.href = url;
  anchor.download = `faip-${base}-${comparison ? "comparison" : "engineering-review"}.pdf`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

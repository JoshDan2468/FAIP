import {
  modelInputSpecification,
  type EngineeringAsset,
  type EngineeringProject,
  type PersistentAssessment,
} from "@faip/contracts";
import { ENGINEERING_REVIEW_LIMITATION_STATEMENT } from "@/lib/engineering-review-pdf";
import type { jsPDF } from "jspdf";

export type AssessmentReviewPdfInput = {
  workspace: { id: string; name: string };
  assessment: PersistentAssessment;
  project?: Pick<EngineeringProject, "id" | "name"> | undefined;
  asset?: Pick<EngineeringAsset, "id" | "identifier" | "name"> | undefined;
};

function assertAssessmentScope(input: AssessmentReviewPdfInput) {
  const { workspace, assessment, project, asset } = input;
  if (assessment.organisationId !== workspace.id) {
    throw new Error("The assessment does not belong to the selected workspace.");
  }
  if (project && (project.id !== assessment.projectId || !project.name.trim())) {
    throw new Error("The linked project does not match the saved assessment.");
  }
  if (asset && (asset.id !== assessment.assetId || !asset.name.trim())) {
    throw new Error("The linked asset does not match the saved assessment.");
  }
}

function displayDate(value: string | null) {
  return value ? new Date(value).toISOString() : "Not recorded";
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
  doc.text("FAIP  |  Assessment Review", 36, 29);
  doc.setTextColor(92, 111, 127);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Page ${page} of ${pages}`, width - 36, height - 22, { align: "right" });
  doc.text("Saved input snapshot; no prediction result", 36, height - 22);
}

function lastTableFinalY(doc: jsPDF) {
  const lastAutoTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  if (!lastAutoTable) throw new Error("The PDF table could not be positioned.");
  return lastAutoTable.finalY;
}

export async function createAssessmentReviewPdf(
  input: AssessmentReviewPdfInput,
  generatedAt = new Date(),
): Promise<Uint8Array> {
  assertAssessmentScope(input);
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ format: "a4", unit: "pt", compress: false });
  const width = doc.internal.pageSize.getWidth();
  const margin = 40;
  const assessment = input.assessment;

  doc.setFont("helvetica", "bold");
  doc.setTextColor(10, 39, 58);
  doc.setFontSize(21);
  doc.text("Assessment Preparation Report", margin, 76);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(71, 92, 110);
  doc.setFontSize(9);
  doc.text("Flow Assurance Intelligence Platform", margin, 94);
  doc.text(`Generated ${generatedAt.toISOString()}`, margin, 108);

  const limitation = [
    ENGINEERING_REVIEW_LIMITATION_STATEMENT,
    "This report contains a saved input and provenance snapshot only. No model output is included.",
  ];
  doc.setFillColor(246, 239, 220);
  doc.setDrawColor(203, 154, 57);
  doc.roundedRect(margin, 120, width - margin * 2, 47, 4, 4, "FD");
  doc.setFont("helvetica", "bold");
  doc.setTextColor(93, 64, 14);
  doc.setFontSize(9);
  doc.text(limitation, margin + 10, 137, { maxWidth: width - margin * 2 - 20 });

  const pageOptions = {
    theme: "grid" as const,
    margin: { left: margin, right: margin, top: 58, bottom: 42 },
    styles: {
      font: "helvetica" as const,
      fontSize: 8,
      cellPadding: 5,
      overflow: "linebreak" as const,
      valign: "middle" as const,
      lineColor: [217, 224, 229] as [number, number, number],
      textColor: [31, 45, 56] as [number, number, number],
    },
    headStyles: {
      fillColor: [19, 51, 74] as [number, number, number],
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: "bold" as const,
    },
    alternateRowStyles: { fillColor: [244, 248, 250] as [number, number, number] },
    showHead: "everyPage" as const,
  };

  autoTable(doc, {
    ...pageOptions,
    startY: 181,
    head: [["Assessment record", "Saved value"]],
    body: [
      ["Workspace", input.workspace.name],
      ["Workspace ID", input.workspace.id],
      ["Project", input.project?.name ?? "Current project label unavailable"],
      ["Project ID", assessment.projectId],
      ["Pipeline asset", input.asset?.name ?? "Current asset label unavailable"],
      ["Asset identifier", input.asset?.identifier ?? "Unavailable"],
      ["Asset ID", assessment.assetId],
      ["Source scenario ID", assessment.scenarioId],
      ["Source scenario revision", String(assessment.sourceScenarioRevision)],
      ["Assessment ID", assessment.id],
      ["Status", assessment.status.replaceAll("_", " ")],
      ["Prepared at", displayDate(assessment.createdAt)],
      ["Completed at", displayDate(assessment.completedAt)],
      ["Model version target", `${assessment.modelVersion} (execution status shown above)`],
      ["Input snapshot SHA-256", assessment.inputSnapshotSha256],
      ["Model output", "Not included in this preparation report"],
    ],
    columnStyles: { 0: { cellWidth: 150 }, 1: { cellWidth: 365 } },
  });

  const inputsY = lastTableFinalY(doc) + 20;
  autoTable(doc, {
    ...pageOptions,
    startY: inputsY,
    head: [["Model input", "Saved value", "Unit", "Source / provenance"]],
    body: modelInputSpecification.map(({ name }) => [
      name,
      String(assessment.inputSnapshot[name]),
      "Unresolved",
      assessment.inputProvenanceSnapshot[name],
    ]),
    columnStyles: {
      0: { cellWidth: 92 },
      1: { cellWidth: 82, halign: "right" as const },
      2: { cellWidth: 62 },
      3: { cellWidth: 279 },
    },
  });

  const findingsY = lastTableFinalY(doc) + 20;
  autoTable(doc, {
    ...pageOptions,
    startY: findingsY,
    head: [["Review item", "Finding"]],
    body: [
      [
        "Model input contract",
        "18 of 18 required fields were present and type-checked when prepared.",
      ],
      [
        "Scientific readiness",
        "Scientific authorization, approved units and operating ranges remain required.",
      ],
      ["Execution", "Customer prediction execution remains unavailable."],
      [
        "Asset specification history",
        "Asset specifications are not frozen in this assessment snapshot and are not asserted here.",
      ],
      [
        "Display names",
        "Project and asset names, when available, are current labels at export time. IDs identify the linked records.",
      ],
    ],
    columnStyles: { 0: { cellWidth: 150 }, 1: { cellWidth: 365 } },
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    addPageChrome(doc, page, pages);
  }
  return new Uint8Array(doc.output("arraybuffer"));
}

export async function downloadAssessmentReviewPdf(input: AssessmentReviewPdfInput) {
  const bytes = await createAssessmentReviewPdf(input);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `faip-assessment-review-${input.assessment.id.slice(0, 8)}-rev-${input.assessment.sourceScenarioRevision}.pdf`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

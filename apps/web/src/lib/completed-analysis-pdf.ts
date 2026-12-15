import {
  assessmentSchema,
  modelInputSpecification,
  type EngineeringAsset,
  type EngineeringProject,
  type PersistentAssessment,
} from "@faip/contracts";
import type { jsPDF } from "jspdf";

export type ReportVisualizationMode = "external" | "cutaway" | "cross-section";
export type CompletedAnalysisPdfInput = {
  assessment: PersistentAssessment;
  project: EngineeringProject | null;
  asset: EngineeringAsset | null;
  visualizations?: Partial<Record<ReportVisualizationMode, string>>;
};

const labels = {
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
  H2S: "H2S composition",
  CO2: "CO2 composition",
  wax_content: "Wax content",
  asphaltene_index: "Asphaltene index",
  insulation: "Insulation code",
  chemical_injection: "Chemical injection input",
  age_days: "Age input",
  shutdown_time: "Shutdown duration",
};
const NAVY = [16, 47, 70] as const;
const GREY = [79, 99, 115] as const;
const MARGIN = 44;
const MODEL_NAME = "FAIP Research Model v2.1";

function text(value: string) {
  // Built-in PDF fonts support Latin-1; normalize unsupported punctuation while
  // preserving normal engineering names, rather than emitting missing glyphs.
  return value
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\x20-\xff\n]/g, "?");
}
function date(value: string) {
  return new Date(value)
    .toISOString()
    .replace("T", " ")
    .replace(/\.\d{3}Z$/, " UTC");
}
function validate(input: CompletedAnalysisPdfInput) {
  const a = assessmentSchema.parse(input.assessment);
  if (
    a.status !== "completed" ||
    !a.completedAt ||
    !a.modelOutputSnapshot ||
    a.modelVersion !== a.modelOutputSnapshot.modelVersion
  )
    throw new Error("A completed, consistent saved analysis is required.");
  if (
    input.project &&
    (input.project.id !== a.projectId ||
      input.project.organisationId !== a.organisationId ||
      input.project.deletedAt)
  )
    throw new Error("The project does not belong to this saved analysis.");
  if (
    input.asset &&
    (input.asset.id !== a.assetId ||
      input.asset.projectId !== a.projectId ||
      input.asset.organisationId !== a.organisationId ||
      input.asset.deletedAt)
  )
    throw new Error("The pipeline does not belong to this saved analysis.");
  return a;
}

/** Pure report projection: no fetch, inference, conversion or threshold calculation. */
export function completedAnalysisReportData(input: CompletedAnalysisPdfInput) {
  const assessment = validate(input);
  return {
    assessment,
    output: assessment.modelOutputSnapshot!,
    parameters: modelInputSpecification.map(({ name }) => ({
      name,
      label: labels[name],
      value: assessment.inputSnapshot[name],
      unit: "Unconfirmed",
    })),
  };
}

export function completedAnalysisReportFilename(input: CompletedAnalysisPdfInput) {
  const a = validate(input);
  const name =
    (input.asset?.name || "saved-analysis")
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 70)
      .toLowerCase() || "saved-analysis";
  return `faip-hydrate-risk-${name}-${a.completedAt!.slice(0, 10)}-r${a.sourceScenarioRevision}.pdf`;
}

export function completedAnalysisFilename(
  input: Pick<CompletedAnalysisPdfInput, "assessment" | "asset">,
) {
  return completedAnalysisReportFilename({ ...input, project: null });
}

export async function createCompletedAnalysisPdf(
  input: CompletedAnalysisPdfInput,
  generatedAt = new Date(),
): Promise<Uint8Array> {
  const { assessment: a, output: result, parameters } = completedAnalysisReportData(input);
  if (!Number.isFinite(generatedAt.getTime())) throw new Error("Invalid report date.");
  const [{ jsPDF: Pdf }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new Pdf({ format: "a4", unit: "pt", compress: false });
  const W = doc.internal.pageSize.getWidth(),
    H = doc.internal.pageSize.getHeight(),
    CW = W - MARGIN * 2;
  const reference = `FAIP-HRA-${generatedAt.toISOString().replace(/\D/g, "").slice(0, 17)}`;
  doc.setProperties({
    title: "FAIP - Hydrate Risk Analysis Report",
    subject: "Saved research-model analysis",
    author: "Flow Assurance Intelligence Platform",
    creator: "FAIP",
  });
  function paragraph(
    value: string,
    x: number,
    y: number,
    width = CW,
    fontSize = 10,
    color: readonly [number, number, number] = GREY,
  ) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text(value), width) as string[];
    doc.text(lines, x, y, { lineHeightFactor: 1.45 });
    return y + lines.length * fontSize * 1.45;
  }
  function heading(title: string, n: string, y = 82) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...NAVY);
    doc.setFontSize(10);
    doc.text(n, MARGIN, y);
    doc.setFontSize(20);
    doc.text(title, MARGIN, y + 29);
    return y + 55;
  }
  function table(
    head: string[],
    body: (string | number)[][],
    y: number,
    widths?: Record<number, { cellWidth: number }>,
  ) {
    autoTable(doc, {
      startY: y,
      head: [head],
      body: body.map((row) => row.map((v) => text(String(v)))),
      margin: { left: MARGIN, right: MARGIN, top: 74, bottom: 54 },
      theme: "striped",
      styles: {
        font: "helvetica",
        fontSize: 9,
        cellPadding: 7,
        textColor: [...NAVY],
        overflow: "linebreak",
        lineColor: [221, 228, 233],
      },
      headStyles: { fillColor: [...NAVY], textColor: [255, 255, 255], fontStyle: "bold" },
      alternateRowStyles: { fillColor: [243, 247, 249] },
      columnStyles: widths ?? {},
    });
    return (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  }
  function logo(x: number, y: number, size: number) {
    // Same rounded-square pipeline mark as components/brand/Logo.tsx.
    doc.setFillColor(0, 170, 166);
    doc.roundedRect(x, y, size, size, size * 0.23, size * 0.23, "F");
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(size * 0.081);
    doc.setLineCap("round");
    doc.path([
      { op: "m", c: [x + size * 0.25, y + size * 0.67] },
      {
        op: "c",
        c: [
          x + size * 0.25,
          y + size * 0.51,
          x + size * 0.36,
          y + size * 0.46,
          x + size * 0.5,
          y + size * 0.46,
        ],
      },
      {
        op: "c",
        c: [
          x + size * 0.64,
          y + size * 0.46,
          x + size * 0.75,
          y + size * 0.5,
          x + size * 0.75,
          y + size * 0.33,
        ],
      },
    ]);
    doc.stroke();
    doc.setFillColor(...NAVY);
    doc.circle(x + size * 0.25, y + size * 0.67, size * 0.075, "F");
    doc.setFillColor(255, 255, 255);
    doc.circle(x + size * 0.75, y + size * 0.33, size * 0.075, "F");
  }
  function image(mode: ReportVisualizationMode, title: string, y: number, height: number) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...NAVY);
    doc.text(title, MARGIN, y);
    const uri = input.visualizations?.[mode];
    let captured = false;
    if (uri && /^data:image\/(png|jpeg);base64,/.test(uri)) {
      try {
        const props = doc.getImageProperties(uri);
        const scale = Math.min(CW / props.width, height / props.height);
        doc.addImage(
          uri,
          props.fileType,
          MARGIN + (CW - props.width * scale) / 2,
          y + 14 + (height - props.height * scale) / 2,
          props.width * scale,
          props.height * scale,
          undefined,
          "FAST",
        );
        captured = true;
      } catch {
        /* Optional capture failure never discards the core analysis. */
      }
    }
    if (!captured) {
      doc.setFillColor(242, 246, 249);
      doc.rect(MARGIN, y + 14, CW, height, "F");
      paragraph(
        "Visualization capture unavailable. Saved engineering inputs, results and technical chart remain included in this report.",
        MARGIN + 20,
        y + 14 + height / 2 - 10,
        CW - 40,
        11,
      );
    }
    paragraph(
      "Illustrative assembly and environment; display-scaled. Not surveyed geometry, a spatial prediction or a hydrate blockage map.",
      MARGIN,
      y + height + 29,
      CW,
      8.5,
    );
  }

  // 1: cover, with deliberately restrained branding and a single status statement.
  logo(MARGIN, 64, 44);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(29);
  doc.setTextColor(...NAVY);
  doc.text("FAIP", MARGIN + 58, 96);
  paragraph("Flow Assurance Intelligence Platform", MARGIN, 137, CW, 12);
  doc.setDrawColor(0, 151, 153);
  doc.setLineWidth(3);
  doc.line(MARGIN, 178, MARGIN + 62, 178);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(32);
  doc.setTextColor(...NAVY);
  doc.text(["Hydrate Risk", "Analysis Report"], MARGIN, 245, { lineHeightFactor: 1.2 });
  let coverY = 364;
  coverY = paragraph("PROJECT", MARGIN, coverY, CW, 8);
  const projectName = input.project?.name || "Project unavailable";
  const assetName = input.asset?.name || "Saved pipeline analysis";
  coverY = paragraph(projectName, MARGIN, coverY + 5, CW, projectName.length > 70 ? 12 : 16, NAVY);
  coverY = paragraph("PIPELINE ASSET", MARGIN, coverY + 19, CW, 8);
  coverY = paragraph(assetName, MARGIN, coverY + 5, CW, assetName.length > 70 ? 12 : 16, NAVY);
  coverY = paragraph(
    `Analysis completed: ${date(a.completedAt!)}\nReport reference: ${reference}\nReport issued: ${date(generatedAt.toISOString())}`,
    MARGIN,
    Math.max(coverY + 25, 540),
    CW,
    10,
  );
  doc.setFillColor(239, 244, 247);
  doc.rect(MARGIN, Math.max(coverY + 20, 651), CW, 78, "F");
  paragraph("RESEARCH DEMONSTRATION", MARGIN + 14, Math.max(coverY + 42, 676), CW - 28, 10, NAVY);
  paragraph(
    "Model outputs have not been validated for operational engineering decisions. This report records saved results; it does not provide operating recommendations.",
    MARGIN + 14,
    Math.max(coverY + 60, 694),
    CW - 28,
    9,
  );

  // 2: summary/results and current saved asset properties.
  doc.addPage();
  let y = heading("Analysis summary", "01");
  y = paragraph(
    `The completed saved analysis reports ${result.riskLabel.toLowerCase()} hydrate risk, with hydrate ${result.hydrateFlag ? "detected" : "not detected"}. The raw severity score is ${result.severity}; maximum subcooling is ${result.maxSubcooling} in an unconfirmed model unit. The transient result contains ${result.transient.time.length} samples.`,
    MARGIN,
    y,
  );
  y = table(
    ["Prediction result", "Persisted value"],
    [
      ["Hydrate risk classification", result.riskLabel],
      ["Classification code", result.classification],
      ["Raw severity score", result.severity],
      ["Hydrate detected", result.hydrateFlag ? "Yes" : "No"],
      ["Maximum subcooling", `${result.maxSubcooling} (unit unconfirmed)`],
      ["Transient samples", result.transient.time.length],
      ["Model", MODEL_NAME],
    ],
    y + 10,
    { 0: { cellWidth: 240 } },
  );
  y = paragraph("Current saved pipeline properties", MARGIN, y + 27, CW, 12, NAVY);
  y = paragraph(
    "These properties are the current asset revision at export time. Geometry and names were not frozen with the historical assessment; they are not the submitted model inputs.",
    MARGIN,
    y + 5,
    CW,
    9,
  );
  const asset = input.asset;
  const value = (v: unknown, unit = "") =>
    typeof v === "number" && Number.isFinite(v) ? `${v}${unit ? " " + unit : ""}` : "Not recorded";
  if (asset)
    table(
      ["Asset property", "Current saved value"],
      [
        ["Asset", asset.name],
        ["Identifier / revision", `${asset.identifier} / ${asset.version}`],
        [
          "Length / outside diameter",
          `${value(asset.specifications.lengthM, "m")} / ${value(asset.specifications.outerDiameterMm, "mm")}`,
        ],
        [
          "Wall thickness / water depth",
          `${value(asset.specifications.wallThicknessMm, "mm")} / ${value(asset.specifications.waterDepthM, "m")}`,
        ],
        [
          "Design pressure / temperature",
          `${value(asset.specifications.designPressureBarg, "barg")} / ${value(asset.specifications.designTemperatureC, "deg C")}`,
        ],
        [
          "Material / insulation",
          `${asset.material || "Not recorded"} / ${asset.insulation || "Not recorded"}`,
        ],
        ["Last updated", date(asset.updatedAt)],
      ],
      y + 8,
      { 0: { cellWidth: 190 } },
    );
  else
    paragraph(
      "Current asset properties are unavailable. The immutable assessment inputs and saved model results remain available below.",
      MARGIN,
      y + 12,
    );

  // 3: all inputs exactly as persisted, without unapproved unit labels.
  doc.addPage();
  y = heading("Submitted engineering parameters", "02");
  y = paragraph(
    "All 18 values are reproduced from the immutable assessment input snapshot. Units, reference bases and operating ranges have not received scientific confirmation; no conversions are applied.",
    MARGIN,
    y,
  );
  y = table(
    ["Parameter", "Model field", "Submitted value", "Unit / basis"],
    parameters.map((p) => [p.label, p.name, String(p.value), p.unit]),
    y + 15,
    {
      0: { cellWidth: 168 },
      1: { cellWidth: 113 },
      2: { cellWidth: 110 },
      3: { cellWidth: CW - 391 },
    },
  );
  paragraph(
    `Saved scenario revision: ${a.sourceScenarioRevision}. Current pipeline specifications are listed separately and are not substituted for the model's diameter or insulation inputs.`,
    MARGIN,
    y + 25,
    CW,
    9,
  );

  // 4: vector chart, plotting only returned time/temperature and equilibrium data.
  doc.addPage();
  y = heading("Transient analysis", "03");
  paragraph("Actual persisted model series", MARGIN, y, CW, 11, NAVY);
  const times = result.transient.time,
    temps = result.transient.temperatureProfile,
    eq = result.transient.hydrateEquilibrium;
  const left = MARGIN + 43,
    top = 198,
    width = CW - 55,
    height = 330;
  const minX = Math.min(...times),
    maxX = Math.max(...times),
    rawMin = Math.min(...temps, eq),
    rawMax = Math.max(...temps, eq);
  const span = rawMax - rawMin || Math.max(1, Math.abs(rawMax) * 0.1),
    minY = rawMin - span * 0.06,
    maxY = rawMax + span * 0.06;
  const px = (v: number) => left + ((v - minX) / (maxX - minX || 1)) * width;
  const py = (v: number) => top + height - ((v - minY) / (maxY - minY)) * height;
  const tick = (v: number) => Number(v.toPrecision(5)).toString();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  for (let i = 0; i <= 5; i++) {
    const gy = top + (height * i) / 5,
      tx = minX + ((maxX - minX) * i) / 5;
    doc.setDrawColor(222, 230, 236);
    doc.setLineWidth(0.5);
    doc.line(left, gy, left + width, gy);
    doc.setTextColor(...GREY);
    doc.text(tick(maxY - ((maxY - minY) * i) / 5), left - 8, gy + 3, { align: "right" });
    doc.text(tick(tx), px(tx), top + height + 17, { align: "center" });
  }
  doc.setDrawColor(...GREY);
  doc.line(left, top, left, top + height);
  doc.line(left, top + height, left + width, top + height);
  doc.setTextColor(...NAVY);
  doc.setFontSize(9);
  doc.text("Model time (unit unconfirmed)", left + width / 2, top + height + 39, {
    align: "center",
  });
  doc.text("Temperature (unit unconfirmed)", MARGIN + 4, top + height / 2 + 70, { angle: 90 });
  doc.setDrawColor(180, 125, 39);
  doc.setLineWidth(1.1);
  doc.setLineDashPattern([4, 3], 0);
  doc.line(left, py(eq), left + width, py(eq));
  doc.setLineDashPattern([], 0);
  doc.setDrawColor(22, 102, 151);
  doc.setLineWidth(1.5);
  for (let i = 1; i < times.length; i++)
    doc.line(px(times[i - 1]!), py(temps[i - 1]!), px(times[i]!), py(temps[i]!));
  doc.setDrawColor(22, 102, 151);
  doc.line(MARGIN, 610, MARGIN + 24, 610);
  paragraph("Returned temperature", MARGIN + 32, 613, 175, 9);
  doc.setDrawColor(180, 125, 39);
  doc.setLineDashPattern([4, 3], 0);
  doc.line(MARGIN + 240, 610, MARGIN + 264, 610);
  doc.setLineDashPattern([], 0);
  paragraph("Hydrate equilibrium", MARGIN + 272, 613, 220, 9);
  paragraph(
    `Sample count: ${times.length}. Equilibrium value: ${eq}. Minimum returned temperature: ${result.transient.minTemperature}. Values are in the model's unconfirmed units. The chart is transient, not a spatial pipeline temperature profile.`,
    MARGIN,
    654,
    CW,
    10,
  );

  doc.addPage();
  heading("Pipeline visualization", "04");
  image("external", "External view", 154, 214);
  image("cutaway", "Longitudinal cutaway", 449, 214);
  doc.addPage();
  heading("Cross-section and model information", "05");
  image("cross-section", "Transverse cross-section", 154, 260);
  y = paragraph(MODEL_NAME, MARGIN, 478, CW, 13, NAVY);
  y = paragraph(
    `Analysis status: Completed. Source scenario revision: ${a.sourceScenarioRevision}. This report uses the saved outputs associated with the assessment's pinned model version. Export does not execute the model.`,
    MARGIN,
    y + 10,
    CW,
    10,
  );
  y = paragraph("Scientific and visualization limitations", MARGIN, y + 22, CW, 12, NAVY);
  paragraph(
    "Research demonstration outputs have not been validated for operational engineering decisions. Input units, reference bases, operating ranges and model validation remain unresolved. Severity is a raw model output, not probability or confidence. No operational recommendation is made.\n\nThe visualization is an illustrative, display-scaled assembly. Added layers, equipment, materials and seabed are not verified asset construction. The model does not predict hydrate location, size, distribution or blockage position. Current asset properties were not frozen with the analysis.",
    MARGIN,
    y + 8,
    CW,
    10,
  );

  const pages = doc.getNumberOfPages();
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n);
    if (n > 1) {
      doc.setDrawColor(208, 220, 229);
      doc.setLineWidth(0.5);
      doc.line(MARGIN, 45, W - MARGIN, 45);
      paragraph("FAIP  |  Hydrate Risk Analysis Report", MARGIN, 33, CW, 8, NAVY);
    }
    doc.setDrawColor(208, 220, 229);
    doc.setLineWidth(0.5);
    doc.line(MARGIN, H - 43, W - MARGIN, H - 43);
    paragraph(reference, MARGIN, H - 27, CW - 75, 7.5);
    doc.setFontSize(8);
    doc.text(`${n} / ${pages}`, W - MARGIN, H - 27, { align: "right" });
  }
  return new Uint8Array(doc.output("arraybuffer"));
}

export async function downloadCompletedAnalysisPdf(
  input: CompletedAnalysisPdfInput,
): Promise<void> {
  const bytes = await createCompletedAnalysisPdf(input);
  const url = URL.createObjectURL(
    new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = completedAnalysisReportFilename(input);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { internalModelDemoResponseSchema, type InternalModelDemoResponse } from "@faip/contracts";

export async function createInternalModelDemoPdf(
  value: InternalModelDemoResponse,
): Promise<Uint8Array> {
  const result = internalModelDemoResponseSchema.parse(value);
  const [{ jsPDF }, tableModule] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const table = tableModule.default;
  const doc = new jsPDF({ format: "a4", unit: "pt", compress: false });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 42;
  const limitation =
    "INTERNAL DEMONSTRATION ONLY. Scientifically unvalidated. Not certified and not for operational decisions.";

  doc.setTextColor(13, 41, 61);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("FAIP Internal Model Demonstration", margin, 58);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(82, 99, 113);
  doc.text("Fixed verified baseline input fixture", margin, 77);
  doc.text(`Executed: ${new Date(result.executedAt).toISOString()}`, margin, 91);
  doc.text(`Model version: ${result.modelVersion}`, margin, 105);

  doc.setFillColor(255, 245, 222);
  doc.setDrawColor(191, 143, 43);
  doc.roundedRect(margin, 119, width - margin * 2, 42, 4, 4, "FD");
  doc.setFont("helvetica", "bold");
  doc.setTextColor(91, 59, 10);
  doc.setFontSize(10);
  doc.text(doc.splitTextToSize(limitation, width - margin * 2 - 20), margin + 10, 136);

  const tableOptions = {
    theme: "grid" as const,
    margin: { left: margin, right: margin, top: 48, bottom: 42 },
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 5,
      overflow: "linebreak" as const,
      valign: "top" as const,
      lineColor: [216, 225, 231] as [number, number, number],
      textColor: [35, 54, 69] as [number, number, number],
    },
    headStyles: {
      fillColor: [16, 58, 83] as [number, number, number],
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: "bold" as const,
    },
    alternateRowStyles: { fillColor: [244, 248, 249] as [number, number, number] },
    rowPageBreak: "avoid" as const,
  };
  const addHeading = (title: string, y: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(14, 54, 79);
    doc.text(title, margin, y);
    return y + 10;
  };
  const lastY = () =>
    (doc as typeof doc & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170;

  let y = addHeading("Actual model output", 181);
  table(doc, {
    ...tableOptions,
    startY: y,
    head: [["Output", "Returned value"]],
    body: [
      ["Classification", String(result.prediction.classification)],
      ["Risk label", result.prediction.risk_level],
      ["Severity score (unit unresolved; not a percentage)", String(result.prediction.severity)],
      ["Hydrate flag", String(result.prediction.physics.hydrate_flag)],
      ["Maximum subcooling (unit unresolved)", String(result.prediction.physics.max_subcooling)],
      ["Model version", result.modelVersion],
      ["Execution timestamp", result.executedAt],
      ["Baseline input SHA-256", result.inputSha256],
    ],
    columnStyles: { 0: { cellWidth: 235 }, 1: { cellWidth: 275 } },
  });

  y = lastY() + 22;
  if (y > height - 120) {
    doc.addPage();
    y = 70;
  }
  y = addHeading("Exact baseline inputs (units unresolved)", y);
  table(doc, {
    ...tableOptions,
    startY: y,
    head: [["Model input", "Exact value", "Unit status"]],
    body: Object.entries(result.inputs).map(([name, input]) => [name, String(input), "Unresolved"]),
    columnStyles: { 0: { cellWidth: 205 }, 1: { cellWidth: 100 }, 2: { cellWidth: 205 } },
  });

  doc.addPage();
  y = addHeading("Returned transient analysis", 70);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(70, 87, 101);
  doc.setFontSize(9);
  doc.text("Model time and temperature units have not been approved.", margin, y + 6);
  const left = margin + 38;
  const top = y + 30;
  const plotWidth = width - margin * 2 - 52;
  const plotHeight = 260;
  const times = result.prediction.transient.time;
  const temps = result.prediction.transient.temperature_profile;
  const minTime = Math.min(...times),
    maxTime = Math.max(...times);
  const minTemp = Math.min(...temps),
    maxTemp = Math.max(...temps);
  const timeSpan = maxTime - minTime || 1;
  const tempSpan = maxTemp - minTemp || 1;
  doc.setDrawColor(133, 153, 167);
  doc.setLineWidth(0.6);
  doc.line(left, top + plotHeight, left + plotWidth, top + plotHeight);
  doc.line(left, top, left, top + plotHeight);
  doc.setDrawColor(0, 147, 158);
  doc.setLineWidth(1.5);
  for (let index = 1; index < times.length; index += 1) {
    const x1 = left + ((times[index - 1]! - minTime) / timeSpan) * plotWidth;
    const x2 = left + ((times[index]! - minTime) / timeSpan) * plotWidth;
    const y1 = top + plotHeight - ((temps[index - 1]! - minTemp) / tempSpan) * plotHeight;
    const y2 = top + plotHeight - ((temps[index]! - minTemp) / tempSpan) * plotHeight;
    doc.line(x1, y1, x2, y2);
  }
  doc.setFontSize(8);
  doc.setTextColor(75, 89, 100);
  doc.text("Model time (unit unapproved)", left + plotWidth / 2, top + plotHeight + 20, {
    align: "center",
  });
  doc.text("Returned temperature (unit unapproved)", margin, top - 8);
  doc.text(`${minTime}`, left, top + plotHeight + 34);
  doc.text(`${maxTime}`, left + plotWidth, top + plotHeight + 34, { align: "right" });
  doc.text(`min ${minTemp}`, left + plotWidth - 4, top + plotHeight - 3, { align: "right" });
  doc.text(`max ${maxTemp}`, left + plotWidth - 4, top + 9, { align: "right" });

  y = top + plotHeight + 65;
  y = addHeading("Additional returned transient fields", y);
  table(doc, {
    ...tableOptions,
    startY: y,
    head: [["Field", "Value", "Unit status"]],
    body: [
      [
        "Hydrate equilibrium",
        String(result.prediction.transient.hydrate_equilibrium),
        "Unresolved",
      ],
      ["Maximum subcooling", String(result.prediction.transient.max_subcooling), "Unresolved"],
      ["Minimum temperature", String(result.prediction.transient.min_temperature), "Unresolved"],
      ["Transient sample count", String(times.length), "Returned samples"],
    ],
    columnStyles: { 0: { cellWidth: 210 }, 1: { cellWidth: 120 }, 2: { cellWidth: 180 } },
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(30, 66, 91);
    doc.line(margin, height - 34, width - margin, height - 34);
    doc.setFontSize(8);
    doc.setTextColor(92, 111, 127);
    doc.text("Internal demonstration only - not scientifically validated", margin, height - 21);
    doc.text(`Page ${page} of ${pages}`, width - margin, height - 21, { align: "right" });
  }
  return new Uint8Array(doc.output("arraybuffer"));
}

export async function downloadInternalModelDemoPdf(result: InternalModelDemoResponse) {
  const bytes = await createInternalModelDemoPdf(result);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `faip-internal-model-demo-${result.executedAt.slice(0, 10)}.pdf`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

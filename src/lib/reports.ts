import { readFileSync } from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { PublicUser } from "@/lib/auth";
import type { BoqItemDTO } from "@/lib/boq";
import { getProjectBoqSummary, getScopedProjectBoqSummary } from "@/lib/boq";
import { formatArea, formatINR, type EstimateBreakdown } from "@/lib/cost";
import {
  getScopedProjectById,
  getUserProjectById,
  type ProjectSummary,
} from "@/lib/projects";
import { formatBoqQuantity, UNIT_LABELS } from "@/lib/validation/boq";

export interface ProjectReportData {
  project: ProjectSummary;
  items: BoqItemDTO[];
  estimate: EstimateBreakdown;
  generatedAt: Date;
}

export async function loadScopedProjectReportData(
  user: Pick<PublicUser, "id" | "role">,
  projectId: string
): Promise<ProjectReportData | null> {
  const [project, boqSummary] = await Promise.all([
    getScopedProjectById(user, projectId),
    getScopedProjectBoqSummary(user, projectId),
  ]);

  if (!project || !boqSummary) return null;

  return {
    project,
    items: boqSummary.items,
    estimate: boqSummary.estimate,
    generatedAt: new Date(),
  };
}

export async function loadProjectReportData(
  userId: string,
  projectId: string
): Promise<ProjectReportData | null> {
  const [project, boqSummary] = await Promise.all([
    getUserProjectById(userId, projectId),
    getProjectBoqSummary(userId, projectId),
  ]);

  if (!project || !boqSummary) return null;

  return {
    project,
    items: boqSummary.items,
    estimate: boqSummary.estimate,
    generatedAt: new Date(),
  };
}

export function buildReportFilename(
  projectName: string,
  ext: "pdf" | "csv"
): string {
  const slug = projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `plotchoice-${slug || "project"}-estimate.${ext}`;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Neutralize potential spreadsheet formula injection on string inputs.
  const safe =
    typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function csvRow(cells: (string | number | null | undefined)[]): string {
  return cells.map(escapeCsvCell).join(",");
}

export function generateEstimateCsv(data: ProjectReportData): string {
  const { project, items, estimate, generatedAt } = data;
  const generatedStr = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(generatedAt);

  const lines: string[] = [
    csvRow(["Plotchoice Build - Construction Cost Estimate"]),
    csvRow(["Generated Date", generatedStr]),
    "",
    csvRow(["PROJECT DETAILS"]),
    csvRow(["Project Name", project.projectName]),
    csvRow(["Customer Name", project.customerName]),
    csvRow(["Location", project.location]),
    csvRow(["Building Type", project.buildingType]),
    csvRow(["Built-up Area (sq.ft)", project.builtUpArea.toFixed(2)]),
    csvRow(["Number of Floors", project.floors]),
    csvRow(["Notes", project.notes ?? ""]),
    "",
    csvRow(["BILL OF QUANTITIES (BOQ)"]),
    csvRow([
      "#",
      "Category",
      "Description",
      "Specification",
      "Unit",
      "Quantity",
      "Unit Rate (INR)",
      "Amount (INR)",
    ]),
  ];

  if (items.length === 0) {
    lines.push(csvRow(["", "No BOQ items added yet."]));
  } else {
    items.forEach((item, index) => {
      lines.push(
        csvRow([
          index + 1,
          item.category,
          item.description,
          item.specification ?? "",
          UNIT_LABELS[item.unit],
          item.quantity.toFixed(3),
          item.unitRate.toFixed(2),
          item.amount.toFixed(2),
        ])
      );
    });
  }

  lines.push(
    "",
    csvRow(["ESTIMATE BREAKDOWN (INR)"]),
    csvRow(["Component", "Percentage", "Amount (INR)"]),
    csvRow(["BOQ Subtotal", "", estimate.subtotal.toFixed(2)]),
    csvRow([
      "Overhead",
      `${estimate.overheadPercentage}%`,
      estimate.overheadAmount.toFixed(2),
    ]),
    csvRow([
      "Profit",
      `${estimate.profitPercentage}%`,
      estimate.profitAmount.toFixed(2),
    ]),
    csvRow(["Taxable Base", "", estimate.taxableBase.toFixed(2)]),
    csvRow([
      "Tax",
      `${estimate.taxPercentage}%`,
      estimate.taxAmount.toFixed(2),
    ]),
    csvRow(["Grand Total", "", estimate.grandTotal.toFixed(2)])
  );

  // Prefix UTF-8 BOM so Excel parses Unicode characters cleanly.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

// Cache base64 TTF font payloads across requests.
let cachedRegularFont: string | null = null;
let cachedBoldFont: string | null = null;

function loadPdfFonts(): { regular: string; bold: string } {
  if (!cachedRegularFont) {
    cachedRegularFont = readFileSync(
      path.join(process.cwd(), "src/assets/fonts/NotoSans-Regular.ttf")
    ).toString("base64");
  }
  if (!cachedBoldFont) {
    cachedBoldFont = readFileSync(
      path.join(process.cwd(), "src/assets/fonts/NotoSans-Bold.ttf")
    ).toString("base64");
  }
  return { regular: cachedRegularFont, bold: cachedBoldFont };
}

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

export function generateEstimatePdf(data: ProjectReportData): Buffer {
  const { project, items, estimate, generatedAt } = data;
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  }) as JsPdfWithAutoTable;

  const { regular, bold } = loadPdfFonts();
  doc.addFileToVFS("NotoSans-Regular.ttf", regular);
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFileToVFS("NotoSans-Bold.ttf", bold);
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
  doc.setFont("NotoSans", "normal");

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const generatedStr = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(generatedAt);

  // Header banner (slate-950 + amber-600 accent bar)
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, "F");
  doc.setFillColor(217, 119, 6);
  doc.rect(0, 34, pageWidth, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("NotoSans", "bold");
  doc.setFontSize(18);
  doc.text("PLOTCHOICE BUILD", margin, 16);

  doc.setFont("NotoSans", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text("Construction BOQ & Cost Estimate Report", margin, 23);

  doc.setFont("NotoSans", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(251, 191, 36);
  doc.text("CURRENCY: INR (₹)", pageWidth - margin, 16, { align: "right" });

  doc.setFont("NotoSans", "normal");
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated: ${generatedStr}`, pageWidth - margin, 23, {
    align: "right",
  });

  // Project Details Section
  let cursorY = 45;
  doc.setTextColor(15, 23, 42);
  doc.setFont("NotoSans", "bold");
  doc.setFontSize(11);
  doc.text("Project Details", margin, cursorY);

  autoTable(doc, {
    startY: cursorY + 3,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: {
      font: "NotoSans",
      fontSize: 9,
      cellPadding: { top: 2.8, right: 3.5, bottom: 2.8, left: 3.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
    },
    columnStyles: {
      0: { fontStyle: "bold", fillColor: [248, 250, 252], cellWidth: 34 },
      1: { cellWidth: contentWidth / 2 - 34 },
      2: { fontStyle: "bold", fillColor: [248, 250, 252], cellWidth: 34 },
      3: { cellWidth: contentWidth / 2 - 34 },
    },
    body: [
      ["Project Name", project.projectName, "Customer", project.customerName],
      ["Location", project.location, "Building Type", project.buildingType],
      [
        "Built-up Area",
        formatArea(project.builtUpArea),
        "Floors",
        String(project.floors),
      ],
      ...(project.notes
        ? [
            [
              { content: "Notes" },
              { content: project.notes, colSpan: 3 },
            ],
          ]
        : []),
    ],
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 25) + 9;

  // BOQ Table Section
  doc.setTextColor(15, 23, 42);
  doc.setFont("NotoSans", "bold");
  doc.setFontSize(11);
  doc.text(
    `Bill of Quantities (${items.length} ${items.length === 1 ? "item" : "items"})`,
    margin,
    cursorY
  );

  const boqBody =
    items.length === 0
      ? [
          [
            {
              content: "No BOQ items have been added to this project yet.",
              colSpan: 7,
              styles: {
                halign: "center" as const,
                textColor: [100, 116, 139] as [number, number, number],
                fontStyle: "normal" as const,
              },
            },
          ],
        ]
      : items.map((item, idx) => {
          const desc = item.specification
            ? `${item.description}\n${item.specification}`
            : item.description;
          return [
            String(idx + 1),
            item.category,
            desc,
            UNIT_LABELS[item.unit],
            formatBoqQuantity(item.quantity),
            formatINR(item.unitRate),
            formatINR(item.amount),
          ];
        });

  autoTable(doc, {
    startY: cursorY + 3,
    margin: { left: margin, right: margin, bottom: 18 },
    theme: "striped",
    head: [["#", "Category", "Description", "Unit", "Qty", "Rate (₹)", "Amount (₹)"]],
    body: boqBody,
    headStyles: {
      font: "NotoSans",
      fontStyle: "bold",
      fontSize: 8.2,
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      cellPadding: { top: 3, right: 2.5, bottom: 3, left: 2.5 },
    },
    styles: {
      font: "NotoSans",
      fontSize: 8.2,
      cellPadding: { top: 2.8, right: 2.5, bottom: 2.8, left: 2.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: "linebreak",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: "center" },
      1: { cellWidth: 26 },
      2: { cellWidth: "auto" },
      3: { cellWidth: 15, halign: "center" },
      4: { cellWidth: 18, halign: "right" },
      5: { cellWidth: 27, halign: "right" },
      6: { cellWidth: 30, halign: "right", fontStyle: "bold" },
    },
    didParseCell(hookData) {
      if (hookData.section === "head" && hookData.column.index >= 4) {
        hookData.cell.styles.halign = "right";
      }
      if (
        hookData.section === "head" &&
        (hookData.column.index === 0 || hookData.column.index === 3)
      ) {
        hookData.cell.styles.halign = "center";
      }
    },
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 20) + 10;

  // Ensure Estimate Summary fits cleanly without orphaned header
  if (cursorY + 56 > pageHeight - 16) {
    doc.addPage();
    cursorY = 20;
  }

  const summaryWidth = 96;
  const summaryLeft = pageWidth - margin - summaryWidth;

  doc.setTextColor(15, 23, 42);
  doc.setFont("NotoSans", "bold");
  doc.setFontSize(11);
  doc.text("Cost Estimate Summary", summaryLeft, cursorY);

  autoTable(doc, {
    startY: cursorY + 3,
    margin: { left: summaryLeft, right: margin },
    theme: "plain",
    styles: {
      font: "NotoSans",
      fontSize: 9,
      cellPadding: { top: 2.6, right: 3.5, bottom: 2.6, left: 3.5 },
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: summaryWidth - 36 },
      1: { cellWidth: 36, halign: "right" },
    },
    body: [
      [
        {
          content: "BOQ Subtotal",
          styles: {
            fillColor: [248, 250, 252],
            fontStyle: "bold",
          },
        },
        {
          content: formatINR(estimate.subtotal),
          styles: {
            fillColor: [248, 250, 252],
            fontStyle: "bold",
          },
        },
      ],
      [
        `Overhead (${estimate.overheadPercentage}%)`,
        formatINR(estimate.overheadAmount),
      ],
      [
        `Profit (${estimate.profitPercentage}%)`,
        formatINR(estimate.profitAmount),
      ],
      [
        {
          content: "Taxable Base",
          styles: {
            fillColor: [241, 245, 249],
            fontStyle: "bold",
          },
        },
        {
          content: formatINR(estimate.taxableBase),
          styles: {
            fillColor: [241, 245, 249],
            fontStyle: "bold",
          },
        },
      ],
      [`Tax (${estimate.taxPercentage}%)`, formatINR(estimate.taxAmount)],
      [
        {
          content: "Grand Total",
          styles: {
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 10.2,
            cellPadding: { top: 3.6, right: 3.5, bottom: 3.6, left: 3.5 },
          },
        },
        {
          content: formatINR(estimate.grandTotal),
          styles: {
            fillColor: [15, 23, 42],
            textColor: [251, 191, 36],
            fontStyle: "bold",
            fontSize: 10.2,
            cellPadding: { top: 3.6, right: 3.5, bottom: 3.6, left: 3.5 },
          },
        },
      ],
    ],
  });

  // Page footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont("NotoSans", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Plotchoice Build • ${project.projectName}`,
      margin,
      pageHeight - 7.5
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 7.5,
      { align: "right" }
    );
  }

  return Buffer.from(doc.output("arraybuffer"));
}

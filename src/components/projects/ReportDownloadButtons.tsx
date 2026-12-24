"use client";

import { useState } from "react";
import {
  AlertCircle,
  FileDown,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";

interface ReportDownloadButtonsProps {
  projectId: string;
  only?: "both" | "pdf" | "csv";
  fullWidth?: boolean;
  pdfVariant?: "navy" | "amber";
  compact?: boolean;
}

export function ReportDownloadButtons({
  projectId,
  only = "both",
  fullWidth = false,
  pdfVariant = "navy",
  compact = false,
}: ReportDownloadButtonsProps) {
  const [activeFormat, setActiveFormat] = useState<"pdf" | "csv" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDownload(format: "pdf" | "csv") {
    setError(null);
    setActiveFormat(format);

    try {
      const response = await fetch(`/api/projects/${projectId}/report/${format}`);
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(
          data?.error ?? `Unable to download ${format.toUpperCase()} report.`
        );
        return;
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const filename = match?.[1] ?? `plotchoice-estimate.${format}`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setError("Network error while downloading report. Please try again.");
    } finally {
      setActiveFormat(null);
    }
  }

  const widthClass = fullWidth ? "w-full" : "";

  const pdfClass = compact
    ? "inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-70"
    : pdfVariant === "amber"
      ? `inline-flex ${widthClass} items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:ring-offset-2 focus:ring-offset-slate-950 disabled:cursor-not-allowed disabled:opacity-70`
      : `inline-flex ${widthClass} items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70`;

  const csvClass = compact
    ? "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-70"
    : fullWidth
      ? "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
      : "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-xs transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70";

  return (
    <div className={compact ? "inline-flex flex-col items-end gap-1.5" : "space-y-2.5"}>
      <div
        className={
          compact
            ? "inline-flex items-center justify-end gap-1.5"
            : fullWidth
              ? "flex flex-col gap-2"
              : "flex flex-wrap items-center gap-2"
        }
      >
        {(only === "both" || only === "pdf") && (
          <button
            type="button"
            onClick={() => handleDownload("pdf")}
            disabled={activeFormat !== null}
            className={pdfClass}
          >
            {activeFormat === "pdf" ? (
              <Loader2 className={compact ? "h-3.5 w-3.5 animate-spin" : "h-4 w-4 animate-spin"} aria-hidden="true" />
            ) : (
              <FileDown
                className={`${compact ? "h-3.5 w-3.5" : "h-4 w-4"} ${
                  pdfVariant === "amber" && !compact ? "text-slate-950" : "text-amber-400"
                }`}
                aria-hidden="true"
              />
            )}
            {activeFormat === "pdf"
              ? compact
                ? "PDF..."
                : "Generating PDF..."
              : compact
                ? "PDF"
                : fullWidth
                  ? "Download PDF Report"
                  : "Download PDF"}
          </button>
        )}

        {(only === "both" || only === "csv") && (
          <button
            type="button"
            onClick={() => handleDownload("csv")}
            disabled={activeFormat !== null}
            className={csvClass}
          >
            {activeFormat === "csv" ? (
              <Loader2 className={compact ? "h-3.5 w-3.5 animate-spin" : "h-4 w-4 animate-spin"} aria-hidden="true" />
            ) : (
              <FileSpreadsheet
                className={`${compact ? "h-3.5 w-3.5" : "h-4 w-4"} ${
                  fullWidth && !compact ? "text-amber-400" : "text-amber-600"
                }`}
                aria-hidden="true"
              />
            )}
            {activeFormat === "csv"
              ? compact
                ? "CSV..."
                : "Generating CSV..."
              : compact
                ? "CSV"
                : fullWidth
                  ? "Download CSV Report"
                  : "Download CSV"}
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-left text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

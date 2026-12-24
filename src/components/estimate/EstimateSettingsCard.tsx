"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from "lucide-react";
import {
  calculateEstimateBreakdown,
  formatINR,
  type EstimateBreakdown,
} from "@/lib/cost";
import { estimateSettingsSchema } from "@/lib/validation/estimate";
import { dispatchNotificationsUpdated } from "@/lib/events";
import { QuickAdjustNumberInput } from "@/components/ui/QuickAdjustNumberInput";

type FieldName = "overheadPercentage" | "profitPercentage" | "taxPercentage";
type FieldErrors = Partial<Record<FieldName, string>>;

interface EstimateSettingsCardProps {
  projectId: string;
  boqItemCount: number;
  initialEstimate: EstimateBreakdown;
  layout?: "stacked" | "wide";
  readOnly?: boolean;
}

export function EstimateSettingsCard({
  projectId,
  boqItemCount,
  initialEstimate,
  layout = "stacked",
  readOnly = false,
}: EstimateSettingsCardProps) {
  const router = useRouter();
  const [savedSettings, setSavedSettings] = useState({
    overheadPercentage: initialEstimate.overheadPercentage,
    profitPercentage: initialEstimate.profitPercentage,
    taxPercentage: initialEstimate.taxPercentage,
  });
  const [overheadInput, setOverheadInput] = useState(
    String(initialEstimate.overheadPercentage)
  );
  const [profitInput, setProfitInput] = useState(
    String(initialEstimate.profitPercentage)
  );
  const [taxInput, setTaxInput] = useState(
    String(initialEstimate.taxPercentage)
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const liveSettings = useMemo(() => {
    const parseOrFallback = (raw: string, fallback: number) => {
      if (raw.trim() === "") return 0;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0 || num > 100) return fallback;
      return num;
    };

    return {
      overheadPercentage: parseOrFallback(
        overheadInput,
        savedSettings.overheadPercentage
      ),
      profitPercentage: parseOrFallback(
        profitInput,
        savedSettings.profitPercentage
      ),
      taxPercentage: parseOrFallback(taxInput, savedSettings.taxPercentage),
    };
  }, [overheadInput, profitInput, taxInput, savedSettings]);

  const preview = useMemo(
    () => calculateEstimateBreakdown(initialEstimate.subtotal, liveSettings),
    [initialEstimate.subtotal, liveSettings]
  );

  const isDirty =
    overheadInput !== String(savedSettings.overheadPercentage) ||
    profitInput !== String(savedSettings.profitPercentage) ||
    taxInput !== String(savedSettings.taxPercentage);

  function clearFieldError(field: FieldName) {
    setSaveMessage(null);
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function handleResetDefaults() {
    setOverheadInput("5");
    setProfitInput("10");
    setTaxInput("0");
    setFieldErrors({});
    setFormError(null);
    setSaveMessage(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaveMessage(null);
    setFieldErrors({});

    const parsed = estimateSettingsSchema.safeParse({
      overheadPercentage: overheadInput,
      profitPercentage: profitInput,
      taxPercentage: taxInput,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as FieldName | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setFormError("Please enter valid percentages between 0 and 100.");
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/estimate`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        if (data?.fieldErrors) {
          setFieldErrors({
            overheadPercentage: data.fieldErrors.overheadPercentage?.[0],
            profitPercentage: data.fieldErrors.profitPercentage?.[0],
            taxPercentage: data.fieldErrors.taxPercentage?.[0],
          });
        }
        setFormError(data?.error ?? "Unable to save estimate settings.");
        return;
      }

      const next = data?.settings ?? parsed.data;
      setSavedSettings(next);
      setOverheadInput(String(next.overheadPercentage));
      setProfitInput(String(next.profitPercentage));
      setTaxInput(String(next.taxPercentage));
      setSaveMessage("Estimate settings saved.");
      dispatchNotificationsUpdated();
      router.refresh();
    } catch {
      setFormError("Unable to reach the server. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  function inputClass(field: FieldName) {
    return `block w-full rounded-lg border bg-slate-900 py-2.5 pr-8 pl-3 text-right text-sm font-semibold text-white tabular-nums placeholder:text-slate-500 transition focus:outline-none focus:ring-2 ${
      fieldErrors[field]
        ? "border-red-400 focus:border-red-400 focus:ring-red-500/30"
        : "border-slate-700 hover:border-slate-600 focus:border-amber-400 focus:ring-amber-500/25"
    }`;
  }

  const breakdownBlock = (
    <div className="flex h-full flex-col">
      <div className="mb-2.5 flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          Cost Breakdown
        </p>
        <span className="text-[11px] text-slate-500">INR (₹)</span>
      </div>
      <dl className="flex-1 divide-y divide-slate-800/80 overflow-hidden rounded-xl border border-slate-800/90 bg-slate-900/50 text-sm">
        <div className="flex items-center justify-between px-4 py-3">
          <dt className="text-slate-300">BOQ Subtotal</dt>
          <dd className="font-semibold text-white tabular-nums">
            {formatINR(preview.subtotal)}
          </dd>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <dt className="text-slate-400">
            Overhead{" "}
            <span className="text-xs text-slate-500">
              ({preview.overheadPercentage}%)
            </span>
          </dt>
          <dd className="font-medium text-slate-200 tabular-nums">
            {formatINR(preview.overheadAmount)}
          </dd>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <dt className="text-slate-400">
            Profit{" "}
            <span className="text-xs text-slate-500">
              ({preview.profitPercentage}%)
            </span>
          </dt>
          <dd className="font-medium text-slate-200 tabular-nums">
            {formatINR(preview.profitAmount)}
          </dd>
        </div>
        <div className="flex items-center justify-between bg-slate-900 px-4 py-3">
          <dt className="font-medium text-slate-200">Taxable Base</dt>
          <dd className="font-semibold text-white tabular-nums">
            {formatINR(preview.taxableBase)}
          </dd>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <dt className="text-slate-400">
            Tax{" "}
            <span className="text-xs text-slate-500">
              ({preview.taxPercentage}%)
            </span>
          </dt>
          <dd className="font-medium text-slate-200 tabular-nums">
            {formatINR(preview.taxAmount)}
          </dd>
        </div>
      </dl>
    </div>
  );

  const grandTotalBlock = (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300">
          Grand Total
        </p>
        <p className="mt-0.5 text-[11px] text-amber-200/70">
          Subtotal + Overhead + Profit + Tax
        </p>
      </div>
      <p className="shrink-0 text-xl font-bold tracking-tight text-amber-400 tabular-nums sm:text-2xl">
        {formatINR(preview.grandTotal)}
      </p>
    </div>
  );

  const settingsFormBlock = (
    <form onSubmit={handleSave} noValidate className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          Editable Percentages
        </p>
        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-400 transition hover:bg-slate-900 hover:text-amber-300"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Defaults (5 / 10 / 0)
        </button>
      </div>

      <div
        className={
          layout === "stacked"
            ? "grid grid-cols-1 gap-3"
            : "grid grid-cols-1 gap-3 sm:grid-cols-3"
        }
      >
        <QuickAdjustNumberInput
          id={`est-overhead-${projectId}`}
          ariaLabel="overhead percentage"
          label={
            <label
              htmlFor={`est-overhead-${projectId}`}
              className={
                layout === "stacked"
                  ? "mb-1 block text-xs font-medium text-slate-300"
                  : "text-xs font-medium text-slate-300"
              }
            >
              Overhead
            </label>
          }
          theme="dark"
          triggerLayout={layout === "stacked" ? "inline" : "label-right"}
          suffix="%"
          value={overheadInput}
          onChange={(val) => {
            setOverheadInput(val);
            clearFieldError("overheadPercentage");
          }}
          steps={[0.5, 1, 5, 10]}
          decimals={2}
          min={0}
          max={100}
          step="0.01"
          inputMode="decimal"
          invalid={Boolean(fieldErrors.overheadPercentage)}
          inputClassName={inputClass("overheadPercentage")}
        />

        <QuickAdjustNumberInput
          id={`est-profit-${projectId}`}
          ariaLabel="profit percentage"
          label={
            <label
              htmlFor={`est-profit-${projectId}`}
              className={
                layout === "stacked"
                  ? "mb-1 block text-xs font-medium text-slate-300"
                  : "text-xs font-medium text-slate-300"
              }
            >
              Profit
            </label>
          }
          theme="dark"
          triggerLayout={layout === "stacked" ? "inline" : "label-right"}
          suffix="%"
          value={profitInput}
          onChange={(val) => {
            setProfitInput(val);
            clearFieldError("profitPercentage");
          }}
          steps={[0.5, 1, 5, 10]}
          decimals={2}
          min={0}
          max={100}
          step="0.01"
          inputMode="decimal"
          invalid={Boolean(fieldErrors.profitPercentage)}
          inputClassName={inputClass("profitPercentage")}
        />

        <QuickAdjustNumberInput
          id={`est-tax-${projectId}`}
          ariaLabel="tax percentage"
          label={
            <label
              htmlFor={`est-tax-${projectId}`}
              className={
                layout === "stacked"
                  ? "mb-1 block text-xs font-medium text-slate-300"
                  : "text-xs font-medium text-slate-300"
              }
            >
              Tax
            </label>
          }
          theme="dark"
          triggerLayout={layout === "stacked" ? "inline" : "label-right"}
          suffix="%"
          value={taxInput}
          onChange={(val) => {
            setTaxInput(val);
            clearFieldError("taxPercentage");
          }}
          steps={[0.5, 1, 5, 10]}
          decimals={2}
          min={0}
          max={100}
          step="0.01"
          inputMode="decimal"
          invalid={Boolean(fieldErrors.taxPercentage)}
          inputClassName={inputClass("taxPercentage")}
        />
      </div>

      {(fieldErrors.overheadPercentage ||
        fieldErrors.profitPercentage ||
        fieldErrors.taxPercentage) && (
        <div className="space-y-0.5 text-xs text-red-400">
          {fieldErrors.overheadPercentage && (
            <p>{fieldErrors.overheadPercentage}</p>
          )}
          {fieldErrors.profitPercentage && <p>{fieldErrors.profitPercentage}</p>}
          {fieldErrors.taxPercentage && <p>{fieldErrors.taxPercentage}</p>}
        </div>
      )}

      {isDirty && (
        <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-300">
          Live preview active — save settings to persist these percentages.
        </p>
      )}

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300"
        >
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{formError}</span>
        </div>
      )}

      {saveMessage && (
        <div
          role="status"
          className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{saveMessage}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={isSaving}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:ring-offset-2 focus:ring-offset-slate-950 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isSaving ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Save className="h-4 w-4" aria-hidden="true" />
        )}
        {isSaving ? "Saving settings..." : "Save Estimate Settings"}
      </button>
    </form>
  );

  return (
    <section
      aria-label="Cost Estimate Settings and Breakdown"
      className="w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-slate-100 shadow-sm"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/90 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal
            className="h-4 w-4 text-amber-400"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-white">
            Estimate &amp; Cost Breakdown
          </h2>
        </div>
        <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 tabular-nums">
          {boqItemCount} BOQ {boqItemCount === 1 ? "item" : "items"}
        </span>
      </div>

      {layout === "wide" ? (
        <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-7">{breakdownBlock}</div>
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            {grandTotalBlock}
            {!readOnly && settingsFormBlock}
          </div>
        </div>
      ) : (
        <div className="space-y-4 p-5">
          {breakdownBlock}
          {grandTotalBlock}
          {!readOnly && settingsFormBlock}
        </div>
      )}

      {boqItemCount === 0 && (
        <div className="border-t border-slate-800/80 px-5 py-3">
          <p className="text-xs text-slate-400">
            Add BOQ items to calculate project subtotal and grand total.
          </p>
        </div>
      )}
    </section>
  );
}

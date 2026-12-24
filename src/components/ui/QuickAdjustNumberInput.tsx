"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal } from "lucide-react";

export interface QuickAdjustNumberInputProps {
  id: string;
  name?: string;
  value: string;
  onChange: (nextValue: string) => void;
  steps: number[];
  decimals: number;
  min?: number;
  max?: number;
  step?: string | number;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  inputMode?: "decimal" | "numeric";
  ariaLabel?: string;
  ariaDescribedBy?: string;
  /** Visual theme matching light forms or dark estimate cards. */
  theme?: "light" | "dark";
  /** Optional trailing unit symbol (e.g. "%") rendered inside the input box. */
  suffix?: string;
  /**
   * "inline" renders the Adjust button beside the input (default).
   * "label-right" renders a compact header row with the label + Adjust button
   * above a full-width input (prevents cramping narrow 3-column fields).
   */
  triggerLayout?: "inline" | "label-right";
  label?: React.ReactNode;
  inputClassName?: string;
}

function adjustDecimalValue(
  raw: string,
  delta: number,
  decimals: number,
  min?: number,
  max?: number
): string {
  const scale = 10 ** decimals;
  const trimmed = raw.trim();
  const parsed = trimmed === "" ? 0 : Number(trimmed);
  const currentScaled = Number.isFinite(parsed)
    ? Math.round(parsed * scale)
    : 0;
  const deltaScaled = Math.round(delta * scale);
  let nextScaled = currentScaled + deltaScaled;

  if (typeof min === "number") {
    nextScaled = Math.max(nextScaled, Math.round(min * scale));
  }
  if (typeof max === "number") {
    nextScaled = Math.min(nextScaled, Math.round(max * scale));
  }

  const value = nextScaled / scale;
  return Number(value.toFixed(decimals)).toString();
}

function formatStepLabel(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value);
}

export function QuickAdjustNumberInput({
  id,
  name,
  value,
  onChange,
  steps,
  decimals,
  min,
  max,
  step,
  placeholder,
  required,
  disabled = false,
  invalid = false,
  inputMode = "decimal",
  ariaLabel,
  ariaDescribedBy,
  theme = "light",
  suffix,
  triggerLayout = "inline",
  label,
  inputClassName,
}: QuickAdjustNumberInputProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverPos, setPopoverPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const isDark = theme === "dark";

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;

    function updatePosition() {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const popoverWidth = Math.min(264, window.innerWidth - 16);
      const estimatedHeight = 148;

      const spaceBelow = window.innerHeight - rect.bottom;
      const openAbove =
        spaceBelow < estimatedHeight + 12 && rect.top > estimatedHeight + 12;

      const top = openAbove
        ? Math.max(8, rect.top - estimatedHeight - 6)
        : Math.min(window.innerHeight - estimatedHeight - 8, rect.bottom + 6);

      const preferredLeft = rect.right - popoverWidth;
      const left = Math.max(
        8,
        Math.min(preferredLeft, window.innerWidth - popoverWidth - 8)
      );

      setPopoverPos({ top, left, width: popoverWidth });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function handleAdjust(delta: number) {
    const next = adjustDecimalValue(value, delta, decimals, min, max);
    onChange(next);
    setOpen(false);
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      setOpen(false);
    }
  }

  const defaultInputClass = isDark
    ? `block w-full rounded-lg border bg-slate-900 py-2.5 ${
        suffix ? "pr-8" : "pr-3"
      } pl-3 text-right text-sm font-semibold text-white tabular-nums placeholder:text-slate-500 transition focus:outline-none focus:ring-2 ${
        invalid
          ? "border-red-400 focus:border-red-400 focus:ring-red-500/30"
          : "border-slate-700 hover:border-slate-600 focus:border-amber-400 focus:ring-amber-500/25"
      }`
    : `block w-full rounded-lg border bg-white py-2.5 ${
        suffix ? "pr-8" : "pr-3.5"
      } pl-3.5 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 transition focus:outline-none focus:ring-2 ${
        invalid
          ? "border-red-400 focus:border-red-500 focus:ring-red-100"
          : "border-slate-300 focus:border-amber-500 focus:ring-amber-100"
      }`;

  const triggerButton = (
    <button
      ref={triggerRef}
      type="button"
      disabled={disabled}
      onClick={() => setOpen((prev) => !prev)}
      onKeyDown={handleTriggerKeyDown}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`Quick adjust ${ariaLabel ?? name ?? id}`}
      className={
        triggerLayout === "label-right"
          ? isDark
            ? `inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition focus:outline-none focus:ring-2 focus:ring-amber-400/40 disabled:cursor-not-allowed disabled:opacity-50 ${
                open
                  ? "border-amber-400 bg-amber-500/20 text-amber-300"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/60 hover:text-amber-300"
              }`
            : `inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition focus:outline-none focus:ring-2 focus:ring-amber-400/40 disabled:cursor-not-allowed disabled:opacity-50 ${
                open
                  ? "border-amber-400 bg-amber-50 text-amber-800"
                  : "border-slate-300 bg-slate-50 text-slate-700 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-800"
              }`
          : isDark
            ? `inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-amber-400/40 disabled:cursor-not-allowed disabled:opacity-50 ${
                open
                  ? "border-amber-400 bg-amber-500/20 text-amber-300"
                  : "border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60 hover:text-amber-300"
              }`
            : `inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-amber-400/40 disabled:cursor-not-allowed disabled:opacity-50 ${
                open
                  ? "border-amber-400 bg-amber-50 text-amber-800"
                  : "border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-900 hover:bg-slate-900 hover:text-amber-400"
              }`
      }
    >
      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Adjust</span>
    </button>
  );

  const inputElement = (
    <div className="relative min-w-0 flex-1">
      <input
        id={id}
        name={name}
        type="number"
        inputMode={inputMode}
        min={min}
        max={max}
        step={step}
        required={required}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={invalid}
        aria-describedby={ariaDescribedBy}
        className={inputClassName ?? defaultInputClass}
      />
      {suffix && (
        <span
          className={`pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs font-medium ${
            isDark ? "text-slate-400" : "text-slate-500"
          }`}
        >
          {suffix}
        </span>
      )}
    </div>
  );

  const popover =
    open && popoverPos && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Quick adjustments for ${ariaLabel ?? name ?? id}`}
            style={{
              position: "fixed",
              top: popoverPos.top,
              left: popoverPos.left,
              width: popoverPos.width,
              zIndex: 100,
            }}
            className={`rounded-xl border p-3 shadow-xl ring-1 ${
              isDark
                ? "border-slate-700 bg-slate-950 text-slate-100 ring-white/5"
                : "border-slate-200 bg-white text-slate-900 ring-slate-900/5"
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p
                className={`text-[10px] font-semibold uppercase tracking-[0.12em] ${
                  isDark ? "text-amber-300" : "text-slate-500"
                }`}
              >
                Quick Adjust
              </p>
              <span
                className={`text-[10px] tabular-nums ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {typeof min === "number" && typeof max === "number"
                  ? `${min}–${max}`
                  : typeof min === "number"
                    ? `Min ${min}`
                    : ""}
              </span>
            </div>

            <div className="space-y-2">
              <div>
                <p
                  className={`mb-1 text-[10px] font-medium ${
                    isDark ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  Increase
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {steps.map((s) => (
                    <button
                      key={`inc-${s}`}
                      type="button"
                      onClick={() => handleAdjust(s)}
                      className={`rounded-lg border px-1.5 py-1.5 text-xs font-semibold tabular-nums transition focus:outline-none focus:ring-2 focus:ring-amber-400/50 ${
                        isDark
                          ? "border-slate-700 bg-slate-900 text-amber-300 hover:border-amber-400 hover:bg-amber-500/20"
                          : "border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-400 hover:bg-amber-100"
                      }`}
                    >
                      +{formatStepLabel(s)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p
                  className={`mb-1 text-[10px] font-medium ${
                    isDark ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  Decrease
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {steps.map((s) => (
                    <button
                      key={`dec-${s}`}
                      type="button"
                      onClick={() => handleAdjust(-s)}
                      className={`rounded-lg border px-1.5 py-1.5 text-xs font-semibold tabular-nums transition focus:outline-none focus:ring-2 focus:ring-amber-400/50 ${
                        isDark
                          ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500 hover:bg-slate-800"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-slate-100"
                      }`}
                    >
                      &minus;{formatStepLabel(s)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  if (triggerLayout === "label-right") {
    return (
      <div>
        <div className="mb-1 flex items-center justify-between gap-1.5">
          {label}
          {triggerButton}
        </div>
        {inputElement}
        {popover}
      </div>
    );
  }

  return (
    <div>
      {label}
      <div className="flex items-stretch gap-2">
        {inputElement}
        {triggerButton}
      </div>
      {popover}
    </div>
  );
}

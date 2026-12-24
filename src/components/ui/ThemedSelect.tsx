"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface ThemedSelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface ThemedSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: ThemedSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  invalid?: boolean;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function ThemedSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Select an option",
  ariaLabel,
  invalid = false,
  disabled = false,
  size = "md",
  className = "",
}: ThemedSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function openMenu() {
    if (disabled) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }

  function handleSelect(optionValue: string) {
    onChange(optionValue);
    setOpen(false);
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setActiveIndex((prev) =>
          prev < options.length - 1 ? prev + 1 : 0
        );
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setActiveIndex((prev) =>
          prev > 0 ? prev - 1 : Math.max(options.length - 1, 0)
        );
      }
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(Math.max(options.length - 1, 0));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else if (activeIndex >= 0 && options[activeIndex]) {
        handleSelect(options[activeIndex].value);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  const sizeClass =
    size === "sm" ? "px-3 py-2 text-xs sm:text-sm" : "px-3.5 py-2.5 text-sm";

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        id={id}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id ?? "themed-select"}-listbox` : undefined}
        aria-invalid={invalid}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white text-left transition focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass} ${
          invalid
            ? "border-red-400 focus:border-red-500 focus:ring-red-100"
            : open
              ? "border-amber-500 ring-2 ring-amber-500/20"
              : "border-slate-300 hover:border-slate-400 focus:border-amber-500 focus:ring-amber-500/20"
        }`}
      >
        <span
          className={`truncate ${
            selectedOption ? "font-medium text-slate-900" : "text-slate-400"
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? "rotate-180 text-amber-600" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          id={`${id ?? "themed-select"}-listbox`}
          role="listbox"
          aria-label={ariaLabel ?? placeholder}
          className="absolute right-0 left-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-slate-700/90 bg-slate-950 p-1.5 text-sm shadow-2xl ring-1 ring-slate-900/25"
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-xs text-slate-400">
              No options available
            </li>
          ) : (
            options.map((option, index) => {
              const isSelected = option.value === value;
              const isFocused = index === activeIndex;
              return (
                <li
                  key={`${option.value}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => handleSelect(option.value)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm transition-colors ${
                    isSelected
                      ? "bg-amber-500/20 font-semibold text-amber-300"
                      : isFocused
                        ? "bg-slate-800 text-amber-200"
                        : "text-slate-200 hover:bg-slate-800 hover:text-amber-200"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate">{option.label}</p>
                    {option.hint && (
                      <p className="truncate text-[11px] font-normal text-slate-400">
                        {option.hint}
                      </p>
                    )}
                  </div>
                  {isSelected && (
                    <Check
                      className="h-4 w-4 shrink-0 text-amber-400"
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

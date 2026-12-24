import { z } from "zod";
import { Unit } from "@/generated/prisma/enums";
import { UNIT_OPTIONS } from "@/lib/validation/boq";

export const MATERIAL_CATEGORIES = [
  "Cement & Concrete",
  "Aggregates & Sand",
  "Steel & Reinforcement",
  "Masonry",
  "Flooring",
  "Plumbing",
  "Electrical",
  "Painting",
  "Timber & Doors",
  "Other",
] as const;

const UNIT_VALUES = UNIT_OPTIONS.map((o) => o.value) as [Unit, ...Unit[]];
const MAX_RATE = 999_999_999_999.99; // DECIMAL(14,2)

function hasAtMostTwoDecimals(value: number): boolean {
  const raw = value.toString();
  if (!/^\d+(\.\d+)?$/.test(raw)) return false;
  const [, frac = ""] = raw.split(".");
  return frac.length <= 2;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const materialIdSchema = z.string().uuid("Invalid material ID.");

export const materialSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Material name must be at least 2 characters.")
    .max(120, "Material name must be 120 characters or fewer."),
  category: z
    .string()
    .trim()
    .min(2, "Category must be at least 2 characters.")
    .max(80, "Category must be 80 characters or fewer.")
    .default("Other"),
  unit: z.enum(UNIT_VALUES, {
    message: "Please select a valid unit.",
  }),
  location: z
    .string()
    .trim()
    .min(2, "Location must be at least 2 characters.")
    .max(120, "Location must be 120 characters or fewer.")
    .default("Standard"),
  rate: z.coerce
    .number({ message: "Rate must be a valid number." })
    .finite("Rate must be a valid number.")
    .min(0, "Rate cannot be negative.")
    .max(MAX_RATE, "Rate exceeds the allowed maximum.")
    .refine(hasAtMostTwoDecimals, "Rate can have at most 2 decimal places."),
  effectiveDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional(),
  isActive: z.boolean().optional().default(true),
});

export type MaterialInput = z.input<typeof materialSchema>;
export type MaterialParsed = z.output<typeof materialSchema>;

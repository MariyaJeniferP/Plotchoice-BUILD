import { z } from "zod";

function hasAtMostTwoDecimals(value: number): boolean {
  const raw = value.toString();
  if (!/^\d+(\.\d+)?$/.test(raw)) return false;
  const [, frac = ""] = raw.split(".");
  return frac.length <= 2;
}

const percentageSchema = (label: string) =>
  z.coerce
    .number({ message: `${label} must be a valid number.` })
    .finite(`${label} must be a valid number.`)
    .min(0, `${label} cannot be negative.`)
    .max(100, `${label} cannot exceed 100%.`)
    .refine(
      hasAtMostTwoDecimals,
      `${label} can have at most 2 decimal places.`
    );

export const estimateSettingsSchema = z.object({
  overheadPercentage: percentageSchema("Overhead percentage"),
  profitPercentage: percentageSchema("Profit percentage"),
  taxPercentage: percentageSchema("Tax percentage"),
});

export type EstimateSettingsInput = z.input<typeof estimateSettingsSchema>;
export type EstimateSettingsParsed = z.output<typeof estimateSettingsSchema>;

export const estimateReviewNoteSchema = z.object({
  reviewNote: z
    .string()
    .trim()
    .max(1000, "Review note must be 1000 characters or fewer.")
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
});

export type EstimateReviewNoteParsed = z.output<typeof estimateReviewNoteSchema>;

export const estimateRejectSchema = z.object({
  reviewNote: z
    .string({ message: "Please provide a rejection reason." })
    .trim()
    .min(3, "Rejection reason must be at least 3 characters.")
    .max(1000, "Rejection reason must be 1000 characters or fewer."),
});

export type EstimateRejectParsed = z.output<typeof estimateRejectSchema>;

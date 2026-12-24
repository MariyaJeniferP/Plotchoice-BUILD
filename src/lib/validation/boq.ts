import { z } from "zod";
import { Unit } from "@/generated/prisma/enums";

export const UNIT_OPTIONS: { value: Unit; label: string }[] = [
  { value: Unit.NOS, label: "Nos" },
  { value: Unit.SQ_FT, label: "Sq.ft" },
  { value: Unit.SQ_M, label: "Sq.m" },
  { value: Unit.CUM, label: "Cum" },
  { value: Unit.KG, label: "Kg" },
  { value: Unit.TONNE, label: "Tonne" },
  { value: Unit.BAG, label: "Bag" },
  { value: Unit.DAY, label: "Day" },
  { value: Unit.LS, label: "L.S." },
];

export const UNIT_LABELS: Record<Unit, string> = UNIT_OPTIONS.reduce(
  (acc, opt) => {
    acc[opt.value] = opt.label;
    return acc;
  },
  {} as Record<Unit, string>
);

export const BOQ_CATEGORIES = [
  "Site Work",
  "Excavation",
  "Foundation",
  "Concrete / RCC",
  "Steel / Reinforcement",
  "Masonry",
  "Plastering",
  "Flooring",
  "Doors & Windows",
  "Plumbing",
  "Electrical",
  "Waterproofing",
  "Painting",
  "Roofing",
  "Other",
] as const;

const UNIT_VALUES = UNIT_OPTIONS.map((o) => o.value) as [Unit, ...Unit[]];
const MAX_QUANTITY = 99_999_999_999.999; // DECIMAL(14,3)
const MAX_MONEY = 999_999_999_999.99; // DECIMAL(14,2)
const MAX_AMOUNT_CENTS = BigInt("99999999999999"); // 999,999,999,999.99 * 100

/**
 * Parses a non-negative decimal string or number into a scaled BigInt.
 * Returns null if invalid, negative, or exceeds maxDecimals.
 */
function parseScaledDecimal(
  input: number | string,
  scale: number
): bigint | null {
  const raw = typeof input === "number" ? input.toString() : input.trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  const [intPart, fracPart = ""] = raw.split(".");
  if (fracPart.length > scale) return null;
  const paddedFrac = fracPart.padEnd(scale, "0");
  return BigInt(intPart + paddedFrac);
}

/**
 * Exact BigInt calculation equivalent to PostgreSQL: ROUND(quantity * unit_rate, 2)
 * Uses half-away-from-zero rounding to match Postgres NUMERIC semantics exactly.
 */
export function calculateExactBoqAmount(
  quantity: number,
  unitRate: number
): { cents: bigint; value: number; fixed: string } | null {
  const qScaled = parseScaledDecimal(quantity, 3);
  const rScaled = parseScaledDecimal(unitRate, 2);
  if (qScaled === null || rScaled === null) return null;

  // Product has scale 3 + 2 = 5. Round half-away-from-zero to scale 2 (divide by 1000).
  const productScale5 = qScaled * rScaled;
  const divisor = BigInt(1000);
  const roundedCents = (productScale5 + BigInt(500)) / divisor;

  if (roundedCents > MAX_AMOUNT_CENTS) return null;

  const whole = roundedCents / BigInt(100);
  const frac = (roundedCents % BigInt(100)).toString().padStart(2, "0");
  const fixed = `${whole.toString()}.${frac}`;
  return {
    cents: roundedCents,
    value: Number(fixed),
    fixed,
  };
}

export function formatBoqQuantity(quantity: number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 3,
  }).format(quantity);
}

export const boqItemIdSchema = z.string().uuid("Invalid BOQ item ID.");

export const boqItemSchema = z
  .object({
    materialId: z
      .string()
      .uuid("Invalid material ID.")
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
    category: z
      .string()
      .trim()
      .min(2, "Category must be at least 2 characters.")
      .max(80, "Category must be 80 characters or fewer."),
    description: z
      .string()
      .trim()
      .min(2, "Description must be at least 2 characters.")
      .max(250, "Description must be 250 characters or fewer."),
    specification: z
      .string()
      .trim()
      .max(1000, "Specification must be 1000 characters or fewer.")
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
    unit: z.enum(UNIT_VALUES, {
      message: "Please select a valid unit.",
    }),
    quantity: z.coerce
      .number({ message: "Quantity must be a valid number." })
      .finite("Quantity must be a valid number.")
      .min(0, "Quantity cannot be negative.")
      .max(MAX_QUANTITY, "Quantity exceeds the allowed maximum.")
      .refine(
        (val) => parseScaledDecimal(val, 3) !== null,
        "Quantity can have at most 3 decimal places."
      ),
    unitRate: z.coerce
      .number({ message: "Unit rate must be a valid number." })
      .finite("Unit rate must be a valid number.")
      .min(0, "Unit rate cannot be negative.")
      .max(MAX_MONEY, "Unit rate exceeds the allowed maximum.")
      .refine(
        (val) => parseScaledDecimal(val, 2) !== null,
        "Unit rate can have at most 2 decimal places."
      ),
  })
  .refine(
    (data) => calculateExactBoqAmount(data.quantity, data.unitRate) !== null,
    {
      message: "Calculated amount exceeds the allowed maximum.",
      path: ["quantity"],
    }
  );

export type BoqItemInput = z.input<typeof boqItemSchema>;
export type BoqItemParsed = z.output<typeof boqItemSchema>;

export interface EstimateBreakdown {
  subtotal: number;
  overheadPercentage: number;
  overheadAmount: number;
  profitPercentage: number;
  profitAmount: number;
  taxableBase: number;
  taxPercentage: number;
  taxAmount: number;
  grandTotal: number;
}

const TEN_THOUSAND = BigInt(10000);
const FIVE_THOUSAND = BigInt(5000);
const HUNDRED = BigInt(100);

function toScaledBigInt(value: number, scale: number): bigint {
  if (!Number.isFinite(value) || value < 0) return BigInt(0);
  const fixed = value.toFixed(scale);
  const [intPart, fracPart = ""] = fixed.split(".");
  return BigInt(intPart + fracPart.padEnd(scale, "0"));
}

function fromCentsBigInt(cents: bigint): number {
  const whole = cents / HUNDRED;
  const frac = (cents % HUNDRED).toString().padStart(2, "0");
  return Number(`${whole.toString()}.${frac}`);
}

/**
 * Computes ROUND(baseCents * percentBp / 10000) using exact half-away-from-zero
 * BigInt arithmetic, matching PostgreSQL NUMERIC rounding.
 */
function applyPercentCents(baseCents: bigint, percentBp: bigint): bigint {
  return (baseCents * percentBp + FIVE_THOUSAND) / TEN_THOUSAND;
}

export function roundCurrency(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const absScaled = toScaledBigInt(Math.abs(value), 2);
  return sign * fromCentsBigInt(absScaled);
}

/**
 * Exact construction estimate formula:
 * - Overhead     = Subtotal × Overhead %
 * - Profit       = (Subtotal + Overhead) × Profit %
 * - Taxable Base = Subtotal + Overhead + Profit
 * - Tax          = Taxable Base × Tax %
 * - Grand Total  = Taxable Base + Tax
 */
export function calculateEstimateBreakdown(
  subtotalInput: number,
  settings?: {
    overheadPercentage: number;
    profitPercentage: number;
    taxPercentage: number;
  } | null
): EstimateBreakdown {
  const subtotalCents = toScaledBigInt(Math.max(0, subtotalInput), 2);

  const overheadPercentage = settings?.overheadPercentage ?? 5;
  const profitPercentage = settings?.profitPercentage ?? 10;
  const taxPercentage = settings?.taxPercentage ?? 0;

  const overheadBp = toScaledBigInt(overheadPercentage, 2);
  const profitBp = toScaledBigInt(profitPercentage, 2);
  const taxBp = toScaledBigInt(taxPercentage, 2);

  const overheadCents = applyPercentCents(subtotalCents, overheadBp);
  const profitCents = applyPercentCents(
    subtotalCents + overheadCents,
    profitBp
  );
  const taxableBaseCents = subtotalCents + overheadCents + profitCents;
  const taxCents = applyPercentCents(taxableBaseCents, taxBp);
  const grandTotalCents = taxableBaseCents + taxCents;

  return {
    subtotal: fromCentsBigInt(subtotalCents),
    overheadPercentage: fromCentsBigInt(overheadBp),
    overheadAmount: fromCentsBigInt(overheadCents),
    profitPercentage: fromCentsBigInt(profitBp),
    profitAmount: fromCentsBigInt(profitCents),
    taxableBase: fromCentsBigInt(taxableBaseCents),
    taxPercentage: fromCentsBigInt(taxBp),
    taxAmount: fromCentsBigInt(taxCents),
    grandTotal: fromCentsBigInt(grandTotalCents),
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatArea(sqFt: number): string {
  return `${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(sqFt)} sq.ft`;
}

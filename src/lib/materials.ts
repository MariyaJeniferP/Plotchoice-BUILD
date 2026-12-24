import type { Unit } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

export interface MaterialRateDTO {
  id: string;
  location: string;
  rate: number;
  effectiveDate: string;
  updatedAt: string;
}

export interface MaterialDTO {
  id: string;
  name: string;
  category: string;
  unit: Unit;
  isActive: boolean;
  latestRate: number | null;
  latestLocation: string | null;
  latestEffectiveDate: string | null;
  rateCount: number;
  rates: MaterialRateDTO[];
  createdAt: string;
  updatedAt: string;
}

const materialSelect = {
  id: true,
  name: true,
  category: true,
  unit: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  rates: {
    select: {
      id: true,
      location: true,
      rate: true,
      effectiveDate: true,
      updatedAt: true,
    },
    orderBy: [{ effectiveDate: "desc" as const }, { updatedAt: "desc" as const }],
  },
};

type MaterialRecord = {
  id: string;
  name: string;
  category: string;
  unit: Unit;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  rates: {
    id: string;
    location: string;
    rate: { toNumber(): number } | number | string;
    effectiveDate: Date;
    updatedAt: Date;
  }[];
};

function toNumber(value: { toNumber(): number } | number | string): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return value.toNumber();
}

export function serializeMaterial(record: MaterialRecord): MaterialDTO {
  const rates: MaterialRateDTO[] = record.rates.map((r) => ({
    id: r.id,
    location: r.location,
    rate: toNumber(r.rate),
    effectiveDate: r.effectiveDate.toISOString().slice(0, 10),
    updatedAt: r.updatedAt.toISOString(),
  }));

  const latest = rates[0] ?? null;

  return {
    id: record.id,
    name: record.name,
    category: record.category,
    unit: record.unit,
    isActive: record.isActive,
    latestRate: latest ? latest.rate : null,
    latestLocation: latest ? latest.location : null,
    latestEffectiveDate: latest ? latest.effectiveDate : null,
    rateCount: rates.length,
    rates,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function listMaterials(options?: {
  activeOnly?: boolean;
}): Promise<MaterialDTO[]> {
  const records = await prisma.material.findMany({
    where: options?.activeOnly ? { isActive: true } : undefined,
    select: materialSelect,
    orderBy: [{ name: "asc" }, { unit: "asc" }],
  });

  return records.map(serializeMaterial);
}

export async function getMaterialById(id: string): Promise<MaterialDTO | null> {
  const record = await prisma.material.findUnique({
    where: { id },
    select: materialSelect,
  });

  if (!record) return null;
  return serializeMaterial(record);
}

export { materialSelect };

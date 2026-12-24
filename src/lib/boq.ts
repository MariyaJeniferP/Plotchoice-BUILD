import type { Unit } from "@/generated/prisma/enums";
import type { PublicUser } from "@/lib/auth";
import {
  calculateEstimateBreakdown,
  roundCurrency,
  type EstimateBreakdown,
} from "@/lib/cost";
import { prisma } from "@/lib/prisma";
import { buildProjectScopeWhere } from "@/lib/rbac";

export interface BoqItemDTO {
  id: string;
  projectId: string;
  materialId: string | null;
  category: string;
  description: string;
  specification: string | null;
  unit: Unit;
  quantity: number;
  unitRate: number;
  amount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectBoqSummary {
  items: BoqItemDTO[];
  subtotal: number;
  estimate: EstimateBreakdown;
}

const boqItemSelect = {
  id: true,
  projectId: true,
  materialId: true,
  category: true,
  description: true,
  specification: true,
  unit: true,
  quantity: true,
  unitRate: true,
  amount: true,
  createdAt: true,
  updatedAt: true,
} as const;

type BoqItemRecord = {
  id: string;
  projectId: string;
  materialId: string | null;
  category: string;
  description: string;
  specification: string | null;
  unit: Unit;
  quantity: { toNumber(): number } | number | string;
  unitRate: { toNumber(): number } | number | string;
  amount: { toNumber(): number } | number | string;
  createdAt: Date;
  updatedAt: Date;
};

function toNumber(value: { toNumber(): number } | number | string): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return value.toNumber();
}

export function serializeBoqItem(record: BoqItemRecord): BoqItemDTO {
  return {
    id: record.id,
    projectId: record.projectId,
    materialId: record.materialId,
    category: record.category,
    description: record.description,
    specification: record.specification,
    unit: record.unit,
    quantity: toNumber(record.quantity),
    unitRate: toNumber(record.unitRate),
    amount: toNumber(record.amount),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function getScopedProjectBoqSummary(
  user: Pick<PublicUser, "id" | "role">,
  projectId: string
): Promise<ProjectBoqSummary | null> {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      ...buildProjectScopeWhere(user),
    },
    select: {
      id: true,
      estimateSettings: {
        select: {
          overheadPercentage: true,
          profitPercentage: true,
          taxPercentage: true,
        },
      },
      boqItems: {
        select: boqItemSelect,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });

  if (!project) return null;

  const items = project.boqItems.map(serializeBoqItem);
  const subtotal = roundCurrency(
    items.reduce((sum, item) => sum + item.amount, 0)
  );
  const settings = project.estimateSettings
    ? {
        overheadPercentage: toNumber(project.estimateSettings.overheadPercentage),
        profitPercentage: toNumber(project.estimateSettings.profitPercentage),
        taxPercentage: toNumber(project.estimateSettings.taxPercentage),
      }
    : null;

  return {
    items,
    subtotal,
    estimate: calculateEstimateBreakdown(subtotal, settings),
  };
}

export async function getProjectBoqSummary(
  userId: string,
  projectId: string
): Promise<ProjectBoqSummary | null> {
  return getScopedProjectBoqSummary({ id: userId, role: "ESTIMATOR" }, projectId);
}

export { boqItemSelect };

import type { EstimateStatus } from "@/generated/prisma/enums";
import type { PublicUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildProjectScopeWhere } from "@/lib/rbac";
import {
  calculateEstimateBreakdown,
  roundCurrency,
  type EstimateBreakdown,
} from "@/lib/cost";

export interface EstimateApprovalInfo {
  status: EstimateStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedById: string | null;
  reviewNote: string | null;
}

export interface ProjectSummary {
  id: string;
  userId?: string;
  ownerName?: string;
  ownerEmail?: string;
  viewerId?: string | null;
  viewerName?: string | null;
  viewerEmail?: string | null;
  projectName: string;
  customerName: string;
  location: string;
  buildingType: string;
  builtUpArea: number;
  floors: number;
  notes: string | null;
  boqItemCount: number;
  estimate: EstimateBreakdown;
  estimateApproval?: EstimateApprovalInfo;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardChartProject {
  id: string;
  projectName: string;
  customerName: string;
  buildingType: string;
  builtUpArea: number;
  grandTotal: number;
}

export interface DashboardSummary {
  projectCount: number;
  totalEstimatedCost: number;
  totalBuiltUpArea: number;
  recentProjects: ProjectSummary[];
  chartProjects: DashboardChartProject[];
}

const projectSelect = {
  id: true,
  userId: true,
  viewerId: true,
  projectName: true,
  customerName: true,
  location: true,
  buildingType: true,
  builtUpArea: true,
  floors: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      name: true,
      email: true,
    },
  },
  viewer: {
    select: {
      name: true,
      email: true,
    },
  },
  boqItems: {
    select: { amount: true },
  },
  estimateSettings: {
    select: {
      overheadPercentage: true,
      profitPercentage: true,
      taxPercentage: true,
      status: true,
      submittedAt: true,
      reviewedAt: true,
      reviewedById: true,
      reviewNote: true,
    },
  },
} as const;

type ProjectRecord = {
  id: string;
  userId?: string;
  viewerId?: string | null;
  user?: { name: string; email: string } | null;
  viewer?: { name: string; email: string } | null;
  projectName: string;
  customerName: string;
  location: string;
  buildingType: string;
  builtUpArea: { toNumber(): number } | number | string;
  floors: number;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  boqItems: { amount: { toNumber(): number } | number | string }[];
  estimateSettings: {
    overheadPercentage: { toNumber(): number } | number | string;
    profitPercentage: { toNumber(): number } | number | string;
    taxPercentage: { toNumber(): number } | number | string;
    status?: EstimateStatus;
    submittedAt?: Date | null;
    reviewedAt?: Date | null;
    reviewedById?: string | null;
    reviewNote?: string | null;
  } | null;
};

function toNumber(value: { toNumber(): number } | number | string): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return value.toNumber();
}

export function serializeProject(record: ProjectRecord): ProjectSummary {
  const subtotal = record.boqItems.reduce(
    (sum, item) => sum + toNumber(item.amount),
    0
  );

  const settings = record.estimateSettings
    ? {
        overheadPercentage: toNumber(record.estimateSettings.overheadPercentage),
        profitPercentage: toNumber(record.estimateSettings.profitPercentage),
        taxPercentage: toNumber(record.estimateSettings.taxPercentage),
      }
    : null;

  return {
    id: record.id,
    ...(record.userId ? { userId: record.userId } : {}),
    ...(record.user
      ? { ownerName: record.user.name, ownerEmail: record.user.email }
      : {}),
    ...(record.viewerId !== undefined ? { viewerId: record.viewerId } : {}),
    ...(record.viewer !== undefined
      ? {
          viewerName: record.viewer?.name ?? null,
          viewerEmail: record.viewer?.email ?? null,
        }
      : {}),
    projectName: record.projectName,
    customerName: record.customerName,
    location: record.location,
    buildingType: record.buildingType,
    builtUpArea: toNumber(record.builtUpArea),
    floors: record.floors,
    notes: record.notes,
    boqItemCount: record.boqItems.length,
    estimate: calculateEstimateBreakdown(subtotal, settings),
    estimateApproval: {
      status: record.estimateSettings?.status ?? "DRAFT",
      submittedAt: record.estimateSettings?.submittedAt
        ? record.estimateSettings.submittedAt.toISOString()
        : null,
      reviewedAt: record.estimateSettings?.reviewedAt
        ? record.estimateSettings.reviewedAt.toISOString()
        : null,
      reviewedById: record.estimateSettings?.reviewedById ?? null,
      reviewNote: record.estimateSettings?.reviewNote ?? null,
    },
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function listScopedProjects(
  user: Pick<PublicUser, "id" | "role">
): Promise<ProjectSummary[]> {
  const records = await prisma.project.findMany({
    where: buildProjectScopeWhere(user),
    select: projectSelect,
    orderBy: { createdAt: "desc" },
  });

  return records.map(serializeProject);
}

export async function getScopedProjectById(
  user: Pick<PublicUser, "id" | "role">,
  projectId: string
): Promise<ProjectSummary | null> {
  const record = await prisma.project.findFirst({
    where: {
      id: projectId,
      ...buildProjectScopeWhere(user),
    },
    select: projectSelect,
  });

  if (!record) return null;
  return serializeProject(record);
}

export async function listUserProjects(
  userId: string
): Promise<ProjectSummary[]> {
  const records = await prisma.project.findMany({
    where: { userId },
    select: projectSelect,
    orderBy: { createdAt: "desc" },
  });

  return records.map(serializeProject);
}

export async function getUserProjectById(
  userId: string,
  projectId: string
): Promise<ProjectSummary | null> {
  const record = await prisma.project.findFirst({
    where: {
      id: projectId,
      userId,
    },
    select: projectSelect,
  });

  if (!record) return null;
  return serializeProject(record);
}

export async function getScopedDashboardSummary(
  user: Pick<PublicUser, "id" | "role">
): Promise<DashboardSummary> {
  const projects = await listScopedProjects(user);
  const totalEstimatedCost = roundCurrency(
    projects.reduce((sum, p) => sum + p.estimate.grandTotal, 0)
  );
  const totalBuiltUpArea = roundCurrency(
    projects.reduce((sum, p) => sum + p.builtUpArea, 0)
  );

  const chartProjects: DashboardChartProject[] = [...projects]
    .sort((a, b) => b.estimate.grandTotal - a.estimate.grandTotal)
    .map((p) => ({
      id: p.id,
      projectName: p.projectName,
      customerName: p.customerName,
      buildingType: p.buildingType,
      builtUpArea: p.builtUpArea,
      grandTotal: p.estimate.grandTotal,
    }));

  return {
    projectCount: projects.length,
    totalEstimatedCost,
    totalBuiltUpArea,
    recentProjects: projects.slice(0, 5),
    chartProjects,
  };
}

export async function getDashboardSummary(
  userId: string
): Promise<DashboardSummary> {
  return getScopedDashboardSummary({ id: userId, role: "ESTIMATOR" });
}

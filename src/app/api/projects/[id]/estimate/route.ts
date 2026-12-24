import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { PublicUser } from "@/lib/auth";
import { calculateEstimateBreakdown, formatINR } from "@/lib/cost";
import { recordActivity } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import {
  buildProjectOwnershipWhere,
  requirePermission,
  requireUser,
} from "@/lib/rbac";
import { estimateSettingsSchema } from "@/lib/validation/estimate";
import { projectIdSchema } from "@/lib/validation/project";

type RouteContext = { params: Promise<{ id: string }> };

function toNumber(value: { toNumber(): number } | number | string): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return value.toNumber();
}

async function getScopedProjectEstimate(
  user: Pick<PublicUser, "id" | "role">,
  projectId: string
) {
  const project = await prisma.project.findFirst({
    where: buildProjectOwnershipWhere(user, projectId),
    select: {
      id: true,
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
          updatedAt: true,
        },
      },
    },
  });

  if (!project) return null;

  const subtotal = project.boqItems.reduce(
    (sum, item) => sum + toNumber(item.amount),
    0
  );

  const settings = {
    overheadPercentage: project.estimateSettings
      ? toNumber(project.estimateSettings.overheadPercentage)
      : 5,
    profitPercentage: project.estimateSettings
      ? toNumber(project.estimateSettings.profitPercentage)
      : 10,
    taxPercentage: project.estimateSettings
      ? toNumber(project.estimateSettings.taxPercentage)
      : 0,
  };

  return {
    settings,
    estimate: calculateEstimateBreakdown(subtotal, settings),
    boqItemCount: project.boqItems.length,
    approval: {
      status: project.estimateSettings?.status ?? "DRAFT",
      submittedAt: project.estimateSettings?.submittedAt
        ? project.estimateSettings.submittedAt.toISOString()
        : null,
      reviewedAt: project.estimateSettings?.reviewedAt
        ? project.estimateSettings.reviewedAt.toISOString()
        : null,
      reviewedById: project.estimateSettings?.reviewedById ?? null,
      reviewNote: project.estimateSettings?.reviewNote ?? null,
    },
  };
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { user, response } = await requireUser();
  if (response) return response;

  const { id } = await context.params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }

  try {
    const result = await getScopedProjectEstimate(user, parsedId.data);
    if (!result) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Get estimate settings error:", error);
    return NextResponse.json(
      { error: "Unable to load estimate settings right now." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("estimate:write");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = estimateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return NextResponse.json(
      {
        error: "Please fix the highlighted percentage values.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const { overheadPercentage, profitPercentage, taxPercentage } = parsed.data;

  try {
    const owned = await prisma.project.findFirst({
      where: buildProjectOwnershipWhere(user, parsedId.data),
      select: {
        id: true,
        projectName: true,
        estimateSettings: { select: { status: true } },
      },
    });

    if (!owned) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const currentStatus = owned.estimateSettings?.status ?? "DRAFT";
    if (currentStatus === "SUBMITTED" || currentStatus === "APPROVED") {
      return NextResponse.json(
        {
          error:
            currentStatus === "SUBMITTED"
              ? "Estimate is submitted for approval and locked for editing."
              : "Estimate is approved and finalized. Changes are locked.",
        },
        { status: 409 }
      );
    }

    const shouldResetApproval = currentStatus === "REJECTED";

    await prisma.estimateSettings.upsert({
      where: { projectId: owned.id },
      update: {
        overheadPercentage: overheadPercentage.toFixed(2),
        profitPercentage: profitPercentage.toFixed(2),
        taxPercentage: taxPercentage.toFixed(2),
        ...(shouldResetApproval
          ? {
              status: "DRAFT",
              submittedAt: null,
              reviewedAt: null,
              reviewedById: null,
              reviewNote: null,
            }
          : {}),
      },
      create: {
        projectId: owned.id,
        overheadPercentage: overheadPercentage.toFixed(2),
        profitPercentage: profitPercentage.toFixed(2),
        taxPercentage: taxPercentage.toFixed(2),
        status: "DRAFT",
      },
    });

    const result = await getScopedProjectEstimate(user, owned.id);

    await recordActivity({
      userId: user.id,
      projectId: owned.id,
      type: "ESTIMATE_UPDATED",
      title: "Estimate settings updated",
      description: `${owned.projectName}: OH ${overheadPercentage}% · Profit ${profitPercentage}% · Tax ${taxPercentage}%${
        result ? ` (Total ${formatINR(result.estimate.grandTotal)})` : ""
      }`,
      href: `/estimates`,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Update estimate settings error:", error);
    return NextResponse.json(
      { error: "Unable to save estimate settings right now." },
      { status: 500 }
    );
  }
}

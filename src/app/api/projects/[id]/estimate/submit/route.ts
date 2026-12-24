import { NextResponse, type NextRequest } from "next/server";
import { Role } from "@/generated/prisma/enums";
import { formatINR } from "@/lib/cost";
import { recordActivity } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { buildProjectOwnershipWhere, requirePermission } from "@/lib/rbac";
import { projectIdSchema } from "@/lib/validation/project";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("estimate:submit");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }

  try {
    const project = await prisma.project.findFirst({
      where: buildProjectOwnershipWhere(user, parsedId.data),
      select: {
        id: true,
        projectName: true,
        boqItems: {
          select: { amount: true },
        },
        estimateSettings: {
          select: { status: true },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const currentStatus = project.estimateSettings?.status ?? "DRAFT";
    if (currentStatus === "SUBMITTED") {
      return NextResponse.json(
        { error: "Estimate is already submitted for approval." },
        { status: 409 }
      );
    }
    if (currentStatus === "APPROVED") {
      return NextResponse.json(
        { error: "Estimate is already approved." },
        { status: 409 }
      );
    }

    if (project.boqItems.length === 0) {
      return NextResponse.json(
        { error: "Add at least one BOQ item before submitting for approval." },
        { status: 400 }
      );
    }

    const subtotal = project.boqItems.reduce(
      (sum, item) => sum + Number(item.amount),
      0
    );
    if (subtotal <= 0) {
      return NextResponse.json(
        { error: "Estimate subtotal must be greater than ₹0 before submission." },
        { status: 400 }
      );
    }

    const now = new Date();
    const updated = await prisma.estimateSettings.upsert({
      where: { projectId: project.id },
      update: {
        status: "SUBMITTED",
        submittedAt: now,
        reviewedAt: null,
        reviewedById: null,
        reviewNote: null,
      },
      create: {
        projectId: project.id,
        overheadPercentage: "5.00",
        profitPercentage: "10.00",
        taxPercentage: "0.00",
        status: "SUBMITTED",
        submittedAt: now,
      },
      select: {
        status: true,
        submittedAt: true,
        reviewedAt: true,
        reviewedById: true,
        reviewNote: true,
      },
    });

    const admins = await prisma.user.findMany({
      where: { role: Role.ADMIN },
      select: { id: true },
    });

    const recipientIds = new Set<string>([user.id, ...admins.map((a) => a.id)]);
    await Promise.all(
      Array.from(recipientIds).map((recipientId) =>
        recordActivity({
          userId: recipientId,
          projectId: project.id,
          type: "ESTIMATE_UPDATED",
          title: "Estimate submitted for approval",
          description: `${project.projectName} (${formatINR(subtotal)} BOQ subtotal) submitted by ${user.name}`,
          href: recipientId === user.id ? `/projects/${project.id}` : "/dashboard#pending-approvals",
        })
      )
    );

    return NextResponse.json(
      {
        approval: {
          status: updated.status,
          submittedAt: updated.submittedAt
            ? updated.submittedAt.toISOString()
            : null,
          reviewedAt: null,
          reviewedById: null,
          reviewNote: null,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Submit estimate error:", error);
    return NextResponse.json(
      { error: "Unable to submit estimate for approval right now." },
      { status: 500 }
    );
  }
}

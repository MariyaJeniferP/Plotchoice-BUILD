import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { formatINR } from "@/lib/cost";
import { recordActivity } from "@/lib/notifications";
import {
  boqItemSelect,
  getScopedProjectBoqSummary,
  serializeBoqItem,
} from "@/lib/boq";
import { prisma } from "@/lib/prisma";
import {
  buildProjectOwnershipWhere,
  buildProjectScopeWhere,
  requirePermission,
} from "@/lib/rbac";
import {
  boqItemIdSchema,
  boqItemSchema,
  calculateExactBoqAmount,
  UNIT_LABELS,
} from "@/lib/validation/boq";
import { projectIdSchema } from "@/lib/validation/project";

type RouteContext = { params: Promise<{ id: string; itemId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("boq:write");
  if (response) return response;

  const { id, itemId } = await context.params;
  const parsedProjectId = projectIdSchema.safeParse(id);
  if (!parsedProjectId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }
  const parsedItemId = boqItemIdSchema.safeParse(itemId);
  if (!parsedItemId.success) {
    return NextResponse.json({ error: "Invalid BOQ item ID." }, { status: 400 });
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

  const parsed = boqItemSchema.safeParse(body);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return NextResponse.json(
      {
        error: "Please fix the highlighted fields and try again.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const {
    materialId,
    category,
    description,
    specification,
    unit,
    quantity,
    unitRate,
  } = parsed.data;

  // Always recalculate amount on the server (ignore any client-supplied amount).
  const exactAmount = calculateExactBoqAmount(quantity, unitRate);
  if (!exactAmount) {
    return NextResponse.json(
      {
        error: "Calculated amount exceeds the allowed maximum.",
        fieldErrors: {
          quantity: ["Calculated amount exceeds the allowed maximum."],
        },
      },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.boqItem.findFirst({
      where: {
        id: parsedItemId.data,
        projectId: parsedProjectId.data,
        project: buildProjectScopeWhere(user),
      },
      select: {
        id: true,
        projectId: true,
        project: {
          select: {
            projectName: true,
            estimateSettings: { select: { status: true } },
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "BOQ item not found." },
        { status: 404 }
      );
    }

    const editStatus = existing.project.estimateSettings?.status ?? "DRAFT";
    if (editStatus === "SUBMITTED" || editStatus === "APPROVED") {
      return NextResponse.json(
        {
          error:
            editStatus === "SUBMITTED"
              ? "Estimate is submitted for approval and locked for editing."
              : "Estimate is approved and finalized. Changes are locked.",
        },
        { status: 409 }
      );
    }

    if (materialId) {
      const material = await prisma.material.findUnique({
        where: { id: materialId },
        select: { id: true },
      });
      if (!material) {
        return NextResponse.json(
          {
            error: "Selected material was not found.",
            fieldErrors: { materialId: ["Selected material was not found."] },
          },
          { status: 400 }
        );
      }
    }

    // Store unitRate and amount as independent snapshots on BoqItem.
    const updated = await prisma.boqItem.update({
      where: { id: existing.id },
      data: {
        materialId: materialId ?? null,
        category,
        description,
        specification,
        unit,
        quantity: quantity.toFixed(3),
        unitRate: unitRate.toFixed(2),
        amount: exactAmount.fixed,
      },
      select: boqItemSelect,
    });

    if (editStatus === "REJECTED") {
      await prisma.estimateSettings.update({
        where: { projectId: existing.projectId },
        data: {
          status: "DRAFT",
          submittedAt: null,
          reviewedAt: null,
          reviewedById: null,
          reviewNote: null,
        },
      });
    }

    const summary = await getScopedProjectBoqSummary(user, existing.projectId);

    await recordActivity({
      userId: user.id,
      projectId: existing.projectId,
      type: "BOQ_UPDATED",
      title: "BOQ item updated",
      description: `${updated.description} (${UNIT_LABELS[updated.unit]}, ${formatINR(exactAmount.value)}) in ${existing.project.projectName}`,
      href: `/projects/${existing.projectId}`,
    });

    return NextResponse.json(
      {
        item: serializeBoqItem(updated),
        subtotal: summary?.subtotal ?? 0,
        estimate: summary?.estimate ?? null,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update BOQ item error:", error);
    return NextResponse.json(
      { error: "Unable to update the BOQ item right now. Please try again." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("boq:write");
  if (response) return response;

  const { id, itemId } = await context.params;
  const parsedProjectId = projectIdSchema.safeParse(id);
  if (!parsedProjectId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }
  const parsedItemId = boqItemIdSchema.safeParse(itemId);
  if (!parsedItemId.success) {
    return NextResponse.json({ error: "Invalid BOQ item ID." }, { status: 400 });
  }

  try {
    const project = await prisma.project.findFirst({
      where: buildProjectOwnershipWhere(user, parsedProjectId.data),
      select: {
        id: true,
        projectName: true,
        estimateSettings: { select: { status: true } },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const deleteStatus = project.estimateSettings?.status ?? "DRAFT";
    if (deleteStatus === "SUBMITTED" || deleteStatus === "APPROVED") {
      return NextResponse.json(
        {
          error:
            deleteStatus === "SUBMITTED"
              ? "Estimate is submitted for approval and locked for editing."
              : "Estimate is approved and finalized. Changes are locked.",
        },
        { status: 409 }
      );
    }

    const itemToDelete = await prisma.boqItem.findFirst({
      where: {
        id: parsedItemId.data,
        projectId: project.id,
      },
      select: {
        id: true,
        description: true,
        unit: true,
        amount: true,
      },
    });

    if (!itemToDelete) {
      return NextResponse.json(
        { error: "BOQ item not found." },
        { status: 404 }
      );
    }

    const deleted = await prisma.boqItem.deleteMany({
      where: {
        id: itemToDelete.id,
        projectId: project.id,
      },
    });

    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "BOQ item not found." },
        { status: 404 }
      );
    }

    if (deleteStatus === "REJECTED") {
      await prisma.estimateSettings.update({
        where: { projectId: project.id },
        data: {
          status: "DRAFT",
          submittedAt: null,
          reviewedAt: null,
          reviewedById: null,
          reviewNote: null,
        },
      });
    }

    const summary = await getScopedProjectBoqSummary(user, project.id);

    await recordActivity({
      userId: user.id,
      projectId: project.id,
      type: "BOQ_DELETED",
      title: "BOQ item deleted",
      description: `${itemToDelete.description} (${UNIT_LABELS[itemToDelete.unit]}, ${formatINR(Number(itemToDelete.amount))}) removed from ${project.projectName}`,
      href: `/projects/${project.id}`,
    });

    return NextResponse.json(
      {
        success: true,
        subtotal: summary?.subtotal ?? 0,
        estimate: summary?.estimate ?? null,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Delete BOQ item error:", error);
    return NextResponse.json(
      { error: "Unable to delete the BOQ item right now. Please try again." },
      { status: 500 }
    );
  }
}

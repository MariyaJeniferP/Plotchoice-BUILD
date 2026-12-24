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
  requirePermission,
  requireUser,
} from "@/lib/rbac";
import {
  boqItemSchema,
  calculateExactBoqAmount,
  UNIT_LABELS,
} from "@/lib/validation/boq";
import { projectIdSchema } from "@/lib/validation/project";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { user, response } = await requireUser();
  if (response) return response;

  const { id } = await context.params;
  const parsedProjectId = projectIdSchema.safeParse(id);
  if (!parsedProjectId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }

  try {
    const summary = await getScopedProjectBoqSummary(user, parsedProjectId.data);
    if (!summary) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    console.error("List BOQ items error:", error);
    return NextResponse.json(
      { error: "Unable to load BOQ items right now." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("boq:write");
  if (response) return response;

  const { id } = await context.params;
  const parsedProjectId = projectIdSchema.safeParse(id);
  if (!parsedProjectId.success) {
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

  // Always compute amount on the server (ignore any client-supplied amount).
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

    const estStatus = project.estimateSettings?.status ?? "DRAFT";
    if (estStatus === "SUBMITTED" || estStatus === "APPROVED") {
      return NextResponse.json(
        {
          error:
            estStatus === "SUBMITTED"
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
    const created = await prisma.boqItem.create({
      data: {
        projectId: project.id,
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

    // Any edit after rejection requires resubmission and fresh approval.
    if (estStatus === "REJECTED") {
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
      type: "BOQ_ADDED",
      title: "BOQ item added",
      description: `${created.description} (${UNIT_LABELS[created.unit]}, ${formatINR(exactAmount.value)}) in ${project.projectName}`,
      href: `/projects/${project.id}`,
    });

    return NextResponse.json(
      {
        item: serializeBoqItem(created),
        subtotal: summary?.subtotal ?? exactAmount.value,
        estimate: summary?.estimate ?? null,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create BOQ item error:", error);
    return NextResponse.json(
      { error: "Unable to add the BOQ item right now. Please try again." },
      { status: 500 }
    );
  }
}

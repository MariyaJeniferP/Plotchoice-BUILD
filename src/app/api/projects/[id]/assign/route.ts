import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AccountStatus, Role } from "@/generated/prisma/enums";
import { recordActivity } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { assignProjectSchema, projectIdSchema } from "@/lib/validation/project";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { user: actor, response } = await requirePermission("user:manage");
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

  const parsed = assignProjectSchema.safeParse(body);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return NextResponse.json(
      {
        error: "Please select a valid Estimator.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const { estimatorId } = parsed.data;

  try {
    const targetEstimator = await prisma.user.findUnique({
      where: { id: estimatorId },
      select: { id: true, name: true, email: true, role: true, status: true },
    });

    if (!targetEstimator) {
      return NextResponse.json(
        { error: "Selected user was not found." },
        { status: 404 }
      );
    }

    if (
      targetEstimator.role !== Role.ESTIMATOR ||
      targetEstimator.status !== AccountStatus.ACTIVE
    ) {
      return NextResponse.json(
        {
          error:
            "Projects can only be assigned to active users with the ESTIMATOR role.",
        },
        { status: 400 }
      );
    }

    const existing = await prisma.project.findUnique({
      where: { id: parsedProjectId.data },
      select: {
        id: true,
        projectName: true,
        userId: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    if (existing.userId === targetEstimator.id) {
      return NextResponse.json(
        {
          project: {
            id: existing.id,
            userId: targetEstimator.id,
            ownerName: targetEstimator.name,
            ownerEmail: targetEstimator.email,
          },
        },
        { status: 200 }
      );
    }

    // Reassign ownership in place; preserves all BOQ items, estimate settings, and approval history.
    const updated = await prisma.project.update({
      where: { id: existing.id },
      data: { userId: targetEstimator.id },
      select: {
        id: true,
        projectName: true,
        userId: true,
        user: { select: { name: true, email: true } },
      },
    });

    await Promise.all([
      recordActivity({
        userId: actor.id,
        projectId: updated.id,
        type: "PROJECT_UPDATED",
        title: "Project reassigned",
        description: `${updated.projectName} reassigned from ${existing.user.name} to ${targetEstimator.name} by ${actor.name}`,
        href: `/projects/${updated.id}`,
      }),
      recordActivity({
        userId: targetEstimator.id,
        projectId: updated.id,
        type: "PROJECT_UPDATED",
        title: "Project assigned",
        description: `${updated.projectName} was assigned to you by ${actor.name}`,
        href: `/projects/${updated.id}`,
      }),
    ]);

    return NextResponse.json(
      {
        project: {
          id: updated.id,
          userId: updated.userId,
          ownerName: updated.user.name,
          ownerEmail: updated.user.email,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Assign project error:", error);
    return NextResponse.json(
      { error: "Unable to reassign the project right now." },
      { status: 500 }
    );
  }
}

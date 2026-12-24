import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AccountStatus, Role } from "@/generated/prisma/enums";
import { recordActivity } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { getScopedProjectById, serializeProject } from "@/lib/projects";
import {
  buildProjectOwnershipWhere,
  isAdmin,
  requirePermission,
  requireUser,
} from "@/lib/rbac";
import {
  assignViewerSchema,
  projectIdSchema,
  projectSchema,
} from "@/lib/validation/project";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { user, response } = await requireUser();
  if (response) return response;

  const { id } = await context.params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }

  try {
    const project = await getScopedProjectById(user, parsedId.data);
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json(
      { project },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  } catch (error) {
    console.error("Get project error:", error);
    return NextResponse.json(
      { error: "Unable to load project right now." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("project:update");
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

  const parsed = projectSchema.safeParse(body);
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
    projectName,
    customerName,
    location,
    buildingType,
    builtUpArea,
    floors,
    notes,
  } = parsed.data;

  // Only ADMIN may assign or clear viewerId during project update; userId (Estimator) is unchanged.
  let hasViewerUpdate = false;
  let nextViewerId: string | null = null;
  if (
    isAdmin(user) &&
    body &&
    typeof body === "object" &&
    "assignedViewerId" in body
  ) {
    const parsedViewer = assignViewerSchema.safeParse({
      viewerId: (body as { assignedViewerId?: unknown }).assignedViewerId ?? null,
    });
    if (!parsedViewer.success) {
      return NextResponse.json(
        {
          error: "Please select a valid Client (Viewer).",
          fieldErrors: {
            assignedViewerId: ["Please select a valid Client (Viewer)."],
          },
        },
        { status: 400 }
      );
    }

    if (parsedViewer.data.viewerId !== null) {
      const foundViewer = await prisma.user.findUnique({
        where: { id: parsedViewer.data.viewerId },
        select: { id: true, role: true, status: true },
      });
      if (
        !foundViewer ||
        foundViewer.role !== Role.VIEWER ||
        foundViewer.status !== AccountStatus.ACTIVE
      ) {
        return NextResponse.json(
          {
            error: "Selected client must exist and have the VIEWER role.",
            fieldErrors: {
              assignedViewerId: [
                "Selected client must exist and have the VIEWER role.",
              ],
            },
          },
          { status: 400 }
        );
      }
    }

    hasViewerUpdate = true;
    nextViewerId = parsedViewer.data.viewerId;
  }

  try {
    const existing = await prisma.project.findFirst({
      where: buildProjectOwnershipWhere(user, parsedId.data),
      select: { id: true, userId: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const updated = await prisma.project.update({
      where: { id: existing.id },
      data: {
        projectName,
        customerName,
        location,
        buildingType,
        builtUpArea,
        floors,
        notes,
        ...(hasViewerUpdate ? { viewerId: nextViewerId } : {}),
      },
      select: {
        id: true,
        userId: true,
        viewerId: true,
        user: { select: { name: true, email: true } },
        viewer: { select: { name: true, email: true } },
        projectName: true,
        customerName: true,
        location: true,
        buildingType: true,
        builtUpArea: true,
        floors: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
        boqItems: { select: { amount: true } },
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
      },
    });

    await recordActivity({
      userId: user.id,
      projectId: updated.id,
      type: "PROJECT_UPDATED",
      title: "Project updated",
      description: `${updated.projectName} (${updated.location})`,
      href: `/projects/${updated.id}`,
    });

    return NextResponse.json(
      { project: serializeProject(updated) },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update project error:", error);
    return NextResponse.json(
      { error: "Unable to update the project right now. Please try again." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("project:delete");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }

  try {
    const deleted = await prisma.project.deleteMany({
      where: buildProjectOwnershipWhere(user, parsedId.data),
    });

    if (deleted.count === 0) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Delete project error:", error);
    return NextResponse.json(
      { error: "Unable to delete the project right now. Please try again." },
      { status: 500 }
    );
  }
}

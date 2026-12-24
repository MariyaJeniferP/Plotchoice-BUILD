import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AccountStatus, Role } from "@/generated/prisma/enums";
import { recordActivity } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { assignViewerSchema, projectIdSchema } from "@/lib/validation/project";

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

  const parsed = assignViewerSchema.safeParse(body);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return NextResponse.json(
      {
        error: "Please select a valid Client (Viewer).",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const { viewerId } = parsed.data;

  try {
    let targetViewer: { id: string; name: string; email: string } | null = null;
    if (viewerId !== null) {
      const found = await prisma.user.findUnique({
        where: { id: viewerId },
        select: { id: true, name: true, email: true, role: true, status: true },
      });

      if (!found) {
        return NextResponse.json(
          { error: "Selected client user was not found." },
          { status: 404 }
        );
      }

      if (
        found.role !== Role.VIEWER ||
        found.status !== AccountStatus.ACTIVE
      ) {
        return NextResponse.json(
          { error: "Clients must be active users with the VIEWER role." },
          { status: 400 }
        );
      }

      targetViewer = { id: found.id, name: found.name, email: found.email };
    }

    const existing = await prisma.project.findUnique({
      where: { id: parsedProjectId.data },
      select: {
        id: true,
        projectName: true,
        viewerId: true,
        estimateSettings: { select: { status: true } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    if (existing.viewerId === (targetViewer?.id ?? null)) {
      return NextResponse.json(
        {
          project: {
            id: existing.id,
            viewerId: targetViewer?.id ?? null,
            viewerName: targetViewer?.name ?? null,
            viewerEmail: targetViewer?.email ?? null,
          },
        },
        { status: 200 }
      );
    }

    // Update only viewerId; preserves userId (Estimator), BOQ items, estimate settings, and approval history.
    const updated = await prisma.project.update({
      where: { id: existing.id },
      data: { viewerId: targetViewer?.id ?? null },
      select: {
        id: true,
        projectName: true,
        viewerId: true,
        viewer: { select: { name: true, email: true } },
      },
    });

    await recordActivity({
      userId: actor.id,
      projectId: updated.id,
      type: "PROJECT_UPDATED",
      title: targetViewer ? "Client (Viewer) assigned" : "Client (Viewer) removed",
      description: targetViewer
        ? `${updated.projectName} client assigned to ${targetViewer.name} by ${actor.name}`
        : `Client unassigned from ${updated.projectName} by ${actor.name}`,
      href: `/projects/${updated.id}`,
    });

    // Only notify the Viewer once the estimate is approved (unapproved projects stay hidden from Viewers).
    if (
      targetViewer &&
      existing.estimateSettings?.status === "APPROVED"
    ) {
      await recordActivity({
        userId: targetViewer.id,
        projectId: updated.id,
        type: "PROJECT_UPDATED",
        title: "Approved project shared with you",
        description: `${updated.projectName} estimate is approved and ready to view.`,
        href: `/projects/${updated.id}`,
      });
    }

    return NextResponse.json(
      {
        project: {
          id: updated.id,
          viewerId: updated.viewerId,
          viewerName: updated.viewer?.name ?? null,
          viewerEmail: updated.viewer?.email ?? null,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Assign viewer error:", error);
    return NextResponse.json(
      { error: "Unable to update client assignment right now." },
      { status: 500 }
    );
  }
}

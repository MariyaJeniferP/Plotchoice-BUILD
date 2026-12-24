import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordActivity } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { estimateReviewNoteSchema } from "@/lib/validation/estimate";
import { projectIdSchema } from "@/lib/validation/project";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("estimate:approve");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }

  let rawBody: unknown = {};
  const text = await request.text();
  if (text.trim().length > 0) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }
  }

  const parsedNote = estimateReviewNoteSchema.safeParse(rawBody);
  if (!parsedNote.success) {
    const { fieldErrors } = z.flattenError(parsedNote.error);
    return NextResponse.json(
      { error: "Invalid review note.", fieldErrors },
      { status: 400 }
    );
  }

  try {
    const project = await prisma.project.findUnique({
      where: { id: parsedId.data },
      select: {
        id: true,
        userId: true,
        viewerId: true,
        projectName: true,
        estimateSettings: { select: { status: true } },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const currentStatus = project.estimateSettings?.status ?? "DRAFT";
    if (currentStatus !== "SUBMITTED") {
      return NextResponse.json(
        { error: "Only submitted estimates can be approved." },
        { status: 409 }
      );
    }

    const now = new Date();
    const updated = await prisma.estimateSettings.update({
      where: { projectId: project.id },
      data: {
        status: "APPROVED",
        reviewedAt: now,
        reviewedById: user.id,
        reviewNote: parsedNote.data.reviewNote,
      },
      select: {
        status: true,
        submittedAt: true,
        reviewedAt: true,
        reviewedById: true,
        reviewNote: true,
      },
    });

    await recordActivity({
      userId: project.userId,
      projectId: project.id,
      type: "ESTIMATE_UPDATED",
      title: "Estimate approved",
      description: `${project.projectName} was approved by ${user.name}${
        parsedNote.data.reviewNote ? ` — ${parsedNote.data.reviewNote}` : ""
      }`,
      href: `/projects/${project.id}`,
    });

    if (project.viewerId && project.viewerId !== project.userId) {
      await recordActivity({
        userId: project.viewerId,
        projectId: project.id,
        type: "ESTIMATE_UPDATED",
        title: "Approved estimate available",
        description: `${project.projectName} has been approved and is ready to view or download.`,
        href: `/projects/${project.id}`,
      });
    }

    return NextResponse.json(
      {
        approval: {
          status: updated.status,
          submittedAt: updated.submittedAt
            ? updated.submittedAt.toISOString()
            : null,
          reviewedAt: updated.reviewedAt
            ? updated.reviewedAt.toISOString()
            : null,
          reviewedById: updated.reviewedById,
          reviewNote: updated.reviewNote,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Approve estimate error:", error);
    return NextResponse.json(
      { error: "Unable to approve estimate right now." },
      { status: 500 }
    );
  }
}

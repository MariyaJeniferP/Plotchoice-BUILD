import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AccountStatus, Role } from "@/generated/prisma/enums";
import { recordActivity } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { listScopedProjects, serializeProject } from "@/lib/projects";
import { isAdmin, requirePermission, requireUser } from "@/lib/rbac";
import { projectSchema } from "@/lib/validation/project";

const assignedEstimatorIdSchema = z.string().uuid("Invalid Estimator ID.");

export async function GET() {
  const { user, response } = await requireUser();
  if (response) return response;

  try {
    const projects = await listScopedProjects(user);
    return NextResponse.json(
      { projects },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  } catch (error) {
    console.error("List projects error:", error);
    return NextResponse.json(
      { error: "Unable to load projects right now." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { user, response } = await requirePermission("project:create");
  if (response) return response;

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

  // Only ADMIN may assign a new project to an ESTIMATOR; others always own their own project.
  let ownerUserId = user.id;
  let assignedEstimatorName: string | null = null;
  const rawAssigned =
    body && typeof body === "object" && "assignedEstimatorId" in body
      ? (body as { assignedEstimatorId?: unknown }).assignedEstimatorId
      : undefined;

  if (
    isAdmin(user) &&
    typeof rawAssigned === "string" &&
    rawAssigned.trim().length > 0
  ) {
    const parsedOwner = assignedEstimatorIdSchema.safeParse(rawAssigned.trim());
    if (!parsedOwner.success) {
      return NextResponse.json(
        {
          error: "Please select a valid Estimator.",
          fieldErrors: {
            assignedEstimatorId: ["Please select a valid Estimator."],
          },
        },
        { status: 400 }
      );
    }

    const estimator = await prisma.user.findUnique({
      where: { id: parsedOwner.data },
      select: { id: true, name: true, role: true, status: true },
    });
    if (
      !estimator ||
      estimator.role !== Role.ESTIMATOR ||
      estimator.status !== AccountStatus.ACTIVE
    ) {
      return NextResponse.json(
        {
          error: "Selected user must exist and have the ESTIMATOR role.",
          fieldErrors: {
            assignedEstimatorId: [
              "Selected user must exist and have the ESTIMATOR role.",
            ],
          },
        },
        { status: 400 }
      );
    }
    ownerUserId = estimator.id;
    assignedEstimatorName = estimator.name;
  }

  // Only ADMIN may assign a new project to a VIEWER client.
  let viewerId: string | null = null;
  const rawViewer =
    body && typeof body === "object" && "assignedViewerId" in body
      ? (body as { assignedViewerId?: unknown }).assignedViewerId
      : undefined;

  if (
    isAdmin(user) &&
    typeof rawViewer === "string" &&
    rawViewer.trim().length > 0
  ) {
    const parsedViewer = assignedEstimatorIdSchema.safeParse(rawViewer.trim());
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

    const viewerUser = await prisma.user.findUnique({
      where: { id: parsedViewer.data },
      select: { id: true, role: true, status: true },
    });
    if (
      !viewerUser ||
      viewerUser.role !== Role.VIEWER ||
      viewerUser.status !== AccountStatus.ACTIVE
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
    viewerId = viewerUser.id;
  }

  try {
    const created = await prisma.project.create({
      data: {
        userId: ownerUserId,
        viewerId,
        projectName,
        customerName,
        location,
        buildingType,
        builtUpArea,
        floors,
        notes,
        estimateSettings: {
          create: {
            overheadPercentage: 5,
            profitPercentage: 10,
            taxPercentage: 0,
            status: "DRAFT",
          },
        },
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
      projectId: created.id,
      type: "PROJECT_CREATED",
      title: "Project created",
      description: assignedEstimatorName
        ? `${created.projectName} for ${created.customerName} (assigned to ${assignedEstimatorName})`
        : `${created.projectName} for ${created.customerName}`,
      href: `/projects/${created.id}`,
    });

    if (ownerUserId !== user.id) {
      await recordActivity({
        userId: ownerUserId,
        projectId: created.id,
        type: "PROJECT_CREATED",
        title: "Project assigned",
        description: `${created.projectName} was assigned to you by ${user.name}`,
        href: `/projects/${created.id}`,
      });
    }

    return NextResponse.json(
      { project: serializeProject(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create project error:", error);
    return NextResponse.json(
      { error: "Unable to create the project right now. Please try again." },
      { status: 500 }
    );
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import {
  getMaterialById,
  materialSelect,
  serializeMaterial,
} from "@/lib/materials";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import {
  getTodayDateString,
  materialIdSchema,
  materialSchema,
} from "@/lib/validation/material";

type RouteContext = { params: Promise<{ id: string }> };

function toUtcDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { response } = await requirePermission("material:read");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = materialIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid material ID." }, { status: 400 });
  }

  try {
    const material = await getMaterialById(parsedId.data);
    if (!material) {
      return NextResponse.json(
        { error: "Material not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ material }, { status: 200 });
  } catch (error) {
    console.error("Get material error:", error);
    return NextResponse.json(
      { error: "Unable to load material right now." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { response } = await requirePermission("material:write");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = materialIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid material ID." }, { status: 400 });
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

  const parsed = materialSchema.safeParse(body);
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

  const { name, category, unit, location, rate, effectiveDate, isActive } =
    parsed.data;
  const dateObj = toUtcDate(effectiveDate ?? getTodayDateString());

  try {
    const existing = await prisma.material.findUnique({
      where: { id: parsedId.data },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Material not found." },
        { status: 404 }
      );
    }

    // Update material metadata and upsert the rate record for (location, effectiveDate).
    // Existing BOQ items keep their own snapshotted unitRate and amount columns untouched.
    const updated = await prisma.$transaction(async (tx) => {
      await tx.material.update({
        where: { id: existing.id },
        data: {
          name,
          category,
          unit,
          isActive,
        },
      });

      await tx.materialRate.upsert({
        where: {
          materialId_location_effectiveDate: {
            materialId: existing.id,
            location,
            effectiveDate: dateObj,
          },
        },
        update: {
          rate: rate.toFixed(2),
        },
        create: {
          materialId: existing.id,
          location,
          rate: rate.toFixed(2),
          effectiveDate: dateObj,
        },
      });

      return tx.material.findUniqueOrThrow({
        where: { id: existing.id },
        select: materialSelect,
      });
    });

    return NextResponse.json(
      { material: serializeMaterial(updated) },
      { status: 200 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error: "A material with this name and unit already exists.",
          fieldErrors: {
            name: ["A material with this name and unit already exists."],
          },
        },
        { status: 409 }
      );
    }

    console.error("Update material error:", error);
    return NextResponse.json(
      { error: "Unable to update the material right now. Please try again." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { response } = await requirePermission("material:write");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = materialIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid material ID." }, { status: 400 });
  }

  try {
    const deleted = await prisma.material.deleteMany({
      where: { id: parsedId.data },
    });

    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Material not found." },
        { status: 404 }
      );
    }

    // BoqItem.materialId uses ON DELETE SET NULL, preserving existing BOQ snapshots.
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Delete material error:", error);
    return NextResponse.json(
      { error: "Unable to delete the material right now. Please try again." },
      { status: 500 }
    );
  }
}

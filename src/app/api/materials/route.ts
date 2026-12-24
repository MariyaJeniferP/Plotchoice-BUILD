import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { listMaterials, materialSelect, serializeMaterial } from "@/lib/materials";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import {
  getTodayDateString,
  materialSchema,
} from "@/lib/validation/material";

function toUtcDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export async function GET(request: NextRequest) {
  const { response } = await requirePermission("material:read");
  if (response) return response;

  const activeOnly = request.nextUrl.searchParams.get("activeOnly") === "true";

  try {
    const materials = await listMaterials({ activeOnly });
    return NextResponse.json({ materials }, { status: 200 });
  } catch (error) {
    console.error("List materials error:", error);
    return NextResponse.json(
      { error: "Unable to load materials right now." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { response } = await requirePermission("material:write");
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
    const created = await prisma.material.create({
      data: {
        name,
        category,
        unit,
        isActive,
        rates: {
          create: {
            location,
            rate: rate.toFixed(2),
            effectiveDate: dateObj,
          },
        },
      },
      select: materialSelect,
    });

    return NextResponse.json(
      { material: serializeMaterial(created) },
      { status: 201 }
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

    console.error("Create material error:", error);
    return NextResponse.json(
      { error: "Unable to create the material right now. Please try again." },
      { status: 500 }
    );
  }
}

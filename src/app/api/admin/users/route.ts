import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { AccountStatus } from "@/generated/prisma/enums";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { createAdminUserSchema } from "@/lib/validation/admin-user";

const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
} as const;

export async function GET() {
  const { response } = await requirePermission("user:manage");
  if (response) return response;

  try {
    const users = await prisma.user.findMany({
      select: safeUserSelect,
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({ users }, { status: 200 });
  } catch (error) {
    console.error("Admin list users error:", error);
    return NextResponse.json(
      { error: "Unable to load users right now." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { response } = await requirePermission("user:manage");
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

  const parsed = createAdminUserSchema.safeParse(body);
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

  const { name, email, password, role } = parsed.data;

  try {
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: "An account with this email already exists.",
          fieldErrors: {
            email: ["An account with this email already exists."],
          },
        },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role,
        status: AccountStatus.ACTIVE,
      },
      select: safeUserSelect,
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error: "An account with this email already exists.",
          fieldErrors: {
            email: ["An account with this email already exists."],
          },
        },
        { status: 409 }
      );
    }

    console.error("Admin create user error:", error);
    return NextResponse.json(
      { error: "Unable to create user right now. Please try again." },
      { status: 500 }
    );
  }
}

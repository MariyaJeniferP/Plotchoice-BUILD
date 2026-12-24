import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AccountStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import {
  adminUserIdSchema,
  approveUserSchema,
} from "@/lib/validation/admin-user";

const ADMIN_MUTATION_LOCK_KEY = 724819201;

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { response } = await requirePermission("user:manage");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = adminUserIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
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

  const parsed = approveUserSchema.safeParse(body);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return NextResponse.json(
      {
        error:
          "Pending registrations can only be approved as ESTIMATOR or VIEWER.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const targetId = parsedId.data;
  const assignedRole = parsed.data.role;

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADMIN_MUTATION_LOCK_KEY})`;

      const target = await tx.user.findUnique({
        where: { id: targetId },
        select: { id: true, status: true },
      });

      if (!target) {
        return { kind: "not_found" as const };
      }

      if (target.status !== AccountStatus.PENDING) {
        return {
          kind: "conflict" as const,
          error: "Only pending registrations can be approved.",
        };
      }

      const updated = await tx.user.update({
        where: { id: targetId },
        data: {
          role: assignedRole,
          status: AccountStatus.ACTIVE,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });

      return { kind: "ok" as const, user: updated };
    });

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    if (result.kind === "conflict") {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    return NextResponse.json({ user: result.user }, { status: 200 });
  } catch (error) {
    console.error("Admin approve user error:", error);
    return NextResponse.json(
      { error: "Unable to approve registration right now." },
      { status: 500 }
    );
  }
}

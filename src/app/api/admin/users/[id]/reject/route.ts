import { NextResponse, type NextRequest } from "next/server";
import { AccountStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { adminUserIdSchema } from "@/lib/validation/admin-user";

const ADMIN_MUTATION_LOCK_KEY = 724819201;

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: RouteContext) {
  const { response } = await requirePermission("user:manage");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = adminUserIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  const targetId = parsedId.data;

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
          error: "Only pending registrations can be rejected.",
        };
      }

      const updated = await tx.user.update({
        where: { id: targetId },
        data: {
          role: null,
          status: AccountStatus.REJECTED,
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
    console.error("Admin reject user error:", error);
    return NextResponse.json(
      { error: "Unable to reject registration right now." },
      { status: 500 }
    );
  }
}

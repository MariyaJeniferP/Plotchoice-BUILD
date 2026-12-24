import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AccountStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requirePermission, wouldRemoveLastAdmin } from "@/lib/rbac";
import {
  adminUserIdSchema,
  updateUserRoleSchema,
} from "@/lib/validation/admin-user";

// Fixed transaction-scoped advisory lock key to serialize Admin demotions/deletions.
const ADMIN_MUTATION_LOCK_KEY = 724819201;

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { user: actor, response } = await requirePermission("user:manage");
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

  const parsed = updateUserRoleSchema.safeParse(body);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return NextResponse.json(
      {
        error: "Please provide a valid role (ADMIN, ESTIMATOR, or VIEWER).",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const targetId = parsedId.data;
  const nextRole = parsed.data.role;

  if (targetId === actor.id) {
    return NextResponse.json(
      { error: "You cannot change your own role." },
      { status: 409 }
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADMIN_MUTATION_LOCK_KEY})`;

      const target = await tx.user.findUnique({
        where: { id: targetId },
        select: { id: true, role: true, status: true },
      });

      if (!target) {
        return { kind: "not_found" as const };
      }

      if (target.status !== AccountStatus.ACTIVE) {
        return {
          kind: "conflict" as const,
          error:
            "Only active users can have their role updated here. Use Approve or Reject for pending registrations.",
        };
      }

      const guard = await wouldRemoveLastAdmin(
        targetId,
        { type: "change_role", nextRole },
        tx
      );
      if (guard.blocked) {
        return {
          kind: "conflict" as const,
          error: guard.reason ?? "Cannot demote the last Admin account.",
        };
      }

      const updated = await tx.user.update({
        where: { id: targetId },
        data: { role: nextRole },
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
    console.error("Admin update user role error:", error);
    return NextResponse.json(
      { error: "Unable to update user role right now." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { user: actor, response } = await requirePermission("user:manage");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = adminUserIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  const targetId = parsedId.data;

  if (targetId === actor.id) {
    return NextResponse.json(
      { error: "You cannot delete your own account from user management." },
      { status: 409 }
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADMIN_MUTATION_LOCK_KEY})`;

      const target = await tx.user.findUnique({
        where: { id: targetId },
        select: { id: true, role: true },
      });

      if (!target) {
        return { kind: "not_found" as const };
      }

      const guard = await wouldRemoveLastAdmin(
        targetId,
        { type: "delete" },
        tx
      );
      if (guard.blocked) {
        return {
          kind: "conflict" as const,
          error: guard.reason ?? "Cannot delete the last Admin account.",
        };
      }

      await tx.user.delete({
        where: { id: targetId },
      });

      return { kind: "ok" as const };
    });

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    if (result.kind === "conflict") {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    return NextResponse.json(
      { success: true, deletedUserId: targetId },
      { status: 200 }
    );
  } catch (error) {
    console.error("Admin delete user error:", error);
    return NextResponse.json(
      { error: "Unable to delete user right now." },
      { status: 500 }
    );
  }
}

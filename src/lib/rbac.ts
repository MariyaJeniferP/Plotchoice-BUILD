import { NextResponse } from "next/server";
import { EstimateStatus, Role } from "@/generated/prisma/enums";
import { getCurrentUser, type PublicUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export { Role };

export const ROLE_LABELS: Record<Role, string> = {
  [Role.ADMIN]: "Admin",
  [Role.ESTIMATOR]: "Estimator",
  [Role.VIEWER]: "Viewer",
};

export type Permission =
  | "project:create"
  | "project:read_all"
  | "project:update"
  | "project:delete"
  | "boq:write"
  | "estimate:write"
  | "estimate:submit"
  | "estimate:approve"
  | "material:read"
  | "material:write"
  | "report:download"
  | "user:manage";

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  [Role.ADMIN]: new Set<Permission>([
    "project:create",
    "project:read_all",
    "project:update",
    "project:delete",
    "boq:write",
    "estimate:write",
    "estimate:approve",
    "material:read",
    "material:write",
    "report:download",
    "user:manage",
  ]),
  [Role.ESTIMATOR]: new Set<Permission>([
    "project:create",
    "project:update",
    "project:delete",
    "boq:write",
    "estimate:write",
    "estimate:submit",
    "material:read",
    "report:download",
  ]),
  [Role.VIEWER]: new Set<Permission>([
    "material:read",
    "report:download",
  ]),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function isAdmin(user: Pick<PublicUser, "role">): boolean {
  return user.role === Role.ADMIN;
}

/**
 * Returns the Prisma `where` filter for scoping project queries by user role:
 * - ADMIN: all projects (no owner filter).
 * - ESTIMATOR: projects assigned through `userId`.
 * - VIEWER: only projects assigned through `viewerId` with APPROVED estimates.
 */
export function buildProjectScopeWhere(user: Pick<PublicUser, "id" | "role">) {
  if (user.role === Role.ADMIN) {
    return {};
  }
  if (user.role === Role.VIEWER) {
    return {
      viewerId: user.id,
      estimateSettings: {
        is: { status: EstimateStatus.APPROVED },
      },
    };
  }
  return { userId: user.id };
}

export async function requireUser(): Promise<
  | { user: PublicUser; response: null }
  | { user: null; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { user, response: null };
}

export async function requirePermission(permission: Permission): Promise<
  | { user: PublicUser; response: null }
  | { user: null; response: NextResponse }
> {
  const auth = await requireUser();
  if (auth.response) return auth;

  if (!hasPermission(auth.user.role, permission)) {
    return {
      user: null,
      response: NextResponse.json(
        { error: "Forbidden: you do not have permission to perform this action." },
        { status: 403 }
      ),
    };
  }

  return { user: auth.user, response: null };
}

/**
 * Checks whether a project owner/status matches the user's RBAC access scope.
 */
export function buildProjectOwnershipWhere(
  user: Pick<PublicUser, "id" | "role">,
  projectId: string
) {
  return {
    id: projectId,
    ...buildProjectScopeWhere(user),
  };
}

/**
 * Guards against demoting or deleting the last remaining ADMIN account.
 * Must be called inside a Prisma transaction client or with the root client.
 */
export async function wouldRemoveLastAdmin(
  targetUserId: string,
  action: { type: "delete" } | { type: "change_role"; nextRole: Role },
  db: Pick<typeof prisma, "user"> = prisma
): Promise<{ blocked: boolean; reason?: string }> {
  const target = await db.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, role: true },
  });

  if (!target || target.role !== Role.ADMIN) {
    return { blocked: false };
  }

  if (action.type === "change_role" && action.nextRole === Role.ADMIN) {
    return { blocked: false };
  }

  const adminCount = await db.user.count({
    where: { role: Role.ADMIN },
  });

  if (adminCount <= 1) {
    return {
      blocked: true,
      reason:
        action.type === "delete"
          ? "Cannot delete the last Admin account."
          : "Cannot demote the last Admin account.",
    };
  }

  return { blocked: false };
}

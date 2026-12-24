import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { AccountStatus, type Role } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session-token";

export {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
};

const BCRYPT_SALT_ROUNDS = 12;

// Pre-hashed dummy value for constant-time comparison when a user email is not found.
const DUMMY_PASSWORD_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEeO4m3M1T9zL4Z9x8lK6F9m2R5wT1qN3uK";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: AccountStatus;
  createdAt: Date;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function verifyDummyPassword(password: string): Promise<void> {
  await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
}

function shouldUseSecureCookie(request?: NextRequest): boolean {
  if (request) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (forwardedProto) {
      return forwardedProto.split(",")[0].trim() === "https";
    }
    try {
      const url = new URL(request.url);
      if (url.protocol === "https:") return true;
      const isLocalhost =
        url.hostname === "localhost" || url.hostname === "127.0.0.1";
      return process.env.NODE_ENV === "production" && !isLocalhost;
    } catch {
      // Fall through to NODE_ENV check
    }
  }
  return process.env.NODE_ENV === "production";
}

export function getSessionCookieOptions(
  request?: NextRequest,
  maxAge?: number
) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: shouldUseSecureCookie(request),
    path: "/",
    // Omit maxAge on login so the cookie is a browser session cookie (cleared when
    // the browser closes). Pass maxAge = 0 explicitly when clearing on logout.
    ...(typeof maxAge === "number" ? { maxAge } : {}),
  };
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  const session = await getSession();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
    },
  });

  // Enforce account status server-side: PENDING, REJECTED, or unassigned-role users
  // must never access protected pages or APIs even if a session cookie exists.
  if (!user || user.status !== AccountStatus.ACTIVE || !user.role) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
  };
}

import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE_NAME = "plotchoice_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours max JWT lifetime

const JWT_ISSUER = "plotchoice-build";
const JWT_AUDIENCE = "plotchoice-app";

const globalForBoot = globalThis as unknown as {
  __plotchoiceServerBootId?: string;
};

/**
 * Generates a unique ID per server process boot (shared via process.env across
 * proxy, API routes, and Server Components). Restarting the terminal/server
 * invalidates all previously issued session cookies so users must sign in again.
 */
function getServerBootId(): string {
  if (process.env.PLOTCHOICE_SERVER_BOOT_ID) {
    return process.env.PLOTCHOICE_SERVER_BOOT_ID;
  }
  if (!globalForBoot.__plotchoiceServerBootId) {
    globalForBoot.__plotchoiceServerBootId = globalThis.crypto.randomUUID();
  }
  process.env.PLOTCHOICE_SERVER_BOOT_ID = globalForBoot.__plotchoiceServerBootId;
  return globalForBoot.__plotchoiceServerBootId;
}

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "JWT_SECRET environment variable must be set and at least 32 characters long."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    sid: getServerBootId(),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.sid !== "string"
    ) {
      return null;
    }

    if (payload.sid !== getServerBootId()) {
      return null;
    }

    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

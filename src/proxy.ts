import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session-token";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/projects",
  "/materials",
  "/estimates",
  "/reports",
  "/admin",
];

function clearStaleSessionCookie(response: NextResponse, request: NextRequest) {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttps = forwardedProto
    ? forwardedProto.split(",")[0].trim() === "https"
    : request.nextUrl.protocol === "https:";
  const isLocalhost =
    request.nextUrl.hostname === "localhost" ||
    request.nextUrl.hostname === "127.0.0.1";

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps || (process.env.NODE_ENV === "production" && !isLocalhost),
    path: "/",
    maxAge: 0,
  });
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (pathname === "/") {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      const response = NextResponse.redirect(loginUrl);
      if (token) {
        clearStaleSessionCookie(response, request);
      }
      return response;
    }
    return NextResponse.next();
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isProtected && !session) {
    const loginUrl = new URL("/login", request.url);
    const response = NextResponse.redirect(loginUrl);
    if (token) {
      clearStaleSessionCookie(response, request);
    }
    return response;
  }

  // Clear invalid/stale cookies when visiting /login or /signup so the browser stops resending them.
  if ((pathname === "/login" || pathname === "/signup") && token && !session) {
    const response = NextResponse.next();
    clearStaleSessionCookie(response, request);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/signup",
    "/dashboard/:path*",
    "/projects/:path*",
    "/materials/:path*",
    "/estimates/:path*",
    "/reports/:path*",
    "/admin/:path*",
  ],
};

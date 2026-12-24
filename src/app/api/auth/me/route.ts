import { NextResponse, type NextRequest } from "next/server";
import {
  getCurrentUser,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    const response = NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store, private" } }
    );
    if (request.cookies.get(SESSION_COOKIE_NAME)?.value) {
      response.cookies.set({
        ...getSessionCookieOptions(request, 0),
        value: "",
      });
    }
    return response;
  }
  return NextResponse.json(
    { user },
    { status: 200, headers: { "Cache-Control": "no-store, private" } }
  );
}

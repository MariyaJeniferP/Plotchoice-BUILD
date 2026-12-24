import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookieOptions } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ success: true }, { status: 200 });
  response.cookies.set({
    ...getSessionCookieOptions(request, 0),
    value: "",
  });
  return response;
}

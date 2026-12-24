import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getUserNotifications,
  markAllNotificationsRead,
} from "@/lib/notifications";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(limitParam) ? Math.floor(limitParam) : 20;

  try {
    const data = await getUserNotifications(user.id, limit);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("Load notifications error:", error);
    return NextResponse.json(
      { error: "Unable to load notifications." },
      { status: 500 }
    );
  }
}

export async function PATCH() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await markAllNotificationsRead(user.id);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("Mark all notifications read error:", error);
    return NextResponse.json(
      { error: "Unable to mark notifications as read." },
      { status: 500 }
    );
  }
}

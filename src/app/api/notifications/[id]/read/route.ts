import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { markNotificationRead } from "@/lib/notifications";

const notificationIdSchema = z.string().uuid("Invalid notification ID.");

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(_request: NextRequest, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const parsedId = notificationIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid notification ID." },
      { status: 400 }
    );
  }

  try {
    const result = await markNotificationRead(user.id, parsedId.data);
    if (!result.found) {
      return NextResponse.json(
        { error: "Notification not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, unreadCount: result.unreadCount },
      { status: 200 }
    );
  } catch (error) {
    console.error("Mark notification read error:", error);
    return NextResponse.json(
      { error: "Unable to update notification status." },
      { status: 500 }
    );
  }
}

import type { ActivityType } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

export type NotificationType =
  | "project_created"
  | "project_updated"
  | "boq_added"
  | "boq_updated"
  | "boq_deleted"
  | "estimate_updated";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  description: string;
  href: string;
  isRead: boolean;
  readAt: string | null;
  timestamp: string;
}

const DB_TYPE_TO_UI: Record<ActivityType, NotificationType> = {
  PROJECT_CREATED: "project_created",
  PROJECT_UPDATED: "project_updated",
  BOQ_ADDED: "boq_added",
  BOQ_UPDATED: "boq_updated",
  BOQ_DELETED: "boq_deleted",
  ESTIMATE_UPDATED: "estimate_updated",
};

const notificationSelect = {
  id: true,
  type: true,
  title: true,
  description: true,
  href: true,
  isRead: true,
  readAt: true,
  createdAt: true,
} as const;

type NotificationRecord = {
  id: string;
  type: ActivityType;
  title: string;
  description: string;
  href: string;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
};

function serializeNotification(record: NotificationRecord): AppNotification {
  return {
    id: record.id,
    type: DB_TYPE_TO_UI[record.type],
    title: record.title,
    description: record.description,
    href: record.href,
    isRead: record.isRead,
    readAt: record.readAt ? record.readAt.toISOString() : null,
    timestamp: record.createdAt.toISOString(),
  };
}

export async function recordActivity(input: {
  userId: string;
  projectId?: string | null;
  type: ActivityType;
  title: string;
  description: string;
  href: string;
}): Promise<void> {
  try {
    await prisma.activityNotification.create({
      data: {
        userId: input.userId,
        projectId: input.projectId ?? null,
        type: input.type,
        title: input.title,
        description: input.description,
        href: input.href,
        isRead: false,
      },
    });
  } catch (error) {
    console.error("Failed to record activity notification:", error);
  }
}

export async function getUserNotifications(
  userId: string,
  limit = 20
): Promise<{ notifications: AppNotification[]; unreadCount: number }> {
  const [records, unreadCount] = await Promise.all([
    prisma.activityNotification.findMany({
      where: { userId },
      select: notificationSelect,
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 50),
    }),
    prisma.activityNotification.count({
      where: { userId, isRead: false },
    }),
  ]);

  return {
    notifications: records.map(serializeNotification),
    unreadCount,
  };
}

export async function getRecentNotifications(
  userId: string,
  limit = 6
): Promise<AppNotification[]> {
  const { notifications } = await getUserNotifications(userId, limit);
  return notifications;
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
): Promise<{ found: boolean; unreadCount: number }> {
  const result = await prisma.activityNotification.updateMany({
    where: {
      id: notificationId,
      userId,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  const unreadCount = await prisma.activityNotification.count({
    where: { userId, isRead: false },
  });

  return { found: result.count > 0, unreadCount };
}

export async function markAllNotificationsRead(
  userId: string
): Promise<{ unreadCount: number }> {
  await prisma.activityNotification.updateMany({
    where: {
      userId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  return { unreadCount: 0 };
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Calculator,
  ClipboardList,
  FolderPen,
  FolderPlus,
  Trash2,
} from "lucide-react";
import {
  dispatchNotificationsUpdated,
  NOTIFICATIONS_UPDATED_EVENT,
} from "@/lib/events";
import type { AppNotification, NotificationType } from "@/lib/notifications";

interface RecentActivityCardProps {
  initialItems: AppNotification[];
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

function ActivityIcon({ type }: { type: NotificationType }) {
  if (type === "project_created") {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/70">
        <FolderPlus className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  if (type === "project_updated") {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200">
        <FolderPen className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  if (type === "boq_deleted") {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 ring-1 ring-inset ring-red-200/70">
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  if (type === "estimate_updated") {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-amber-400">
        <Calculator className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/70">
      <ClipboardList className="h-4 w-4" aria-hidden="true" />
    </div>
  );
}

export function RecentActivityCard({ initialItems }: RecentActivityCardProps) {
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>(initialItems);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        const res = await fetch("/api/notifications?limit=6", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;
        if (Array.isArray(data.notifications)) {
          setItems(data.notifications);
        }
      } catch {
        // Silent background refresh
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, refresh);
    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 15000);

    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, refresh);
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
    };
  }, []);

  async function handleItemClick(item: AppNotification) {
    if (!item.isRead) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      try {
        const res = await fetch(`/api/notifications/${item.id}/read`, {
          method: "PATCH",
          keepalive: true,
        });
        if (res.ok) {
          dispatchNotificationsUpdated();
        }
      } catch {
        // Next poll will sync
      }
    }

    router.push(item.href);
  }

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-xs xl:col-span-4">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-[15px] font-semibold text-slate-900">
            Recent Activity
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Project, BOQ &amp; estimate updates
          </p>
        </div>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
          <Activity className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <Activity className="h-7 w-7 text-slate-300" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-semibold text-slate-800">
            No activity yet
          </p>
          <p className="mt-1 max-w-xs text-xs text-slate-500">
            Real project creation, updates, BOQ edits, deletions, and estimate
            changes will appear here automatically.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => handleItemClick(item)}
                className={`flex w-full items-start gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50/90 ${
                  !item.isRead ? "bg-amber-50/35" : "bg-white"
                }`}
              >
                <ActivityIcon type={item.type} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`truncate text-xs ${
                        !item.isRead
                          ? "font-bold text-slate-950"
                          : "font-semibold text-slate-700"
                      }`}
                    >
                      {item.title}
                    </p>
                    <span
                      suppressHydrationWarning
                      className="shrink-0 text-[10px] font-medium text-slate-400"
                    >
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
                {!item.isRead && (
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500"
                    aria-label="Unread"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

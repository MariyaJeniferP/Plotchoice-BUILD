"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Calculator,
  CheckCheck,
  ChevronDown,
  ClipboardList,
  FolderPen,
  FolderPlus,
  Loader2,
  LogOut,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import {
  dispatchNotificationsUpdated,
  NOTIFICATIONS_UPDATED_EVENT,
} from "@/lib/events";
import type { AppNotification, NotificationType } from "@/lib/notifications";

interface HeaderActionsProps {
  user?: {
    name: string;
    email: string;
    role?: Role;
  } | null;
}

const ROLE_BADGE_MAP: Record<Role, { label: string; className: string }> = {
  ADMIN: {
    label: "Admin",
    className: "border-amber-300 bg-amber-50 text-amber-800",
  },
  ESTIMATOR: {
    label: "Estimator",
    className: "border-slate-300 bg-slate-100 text-slate-700",
  },
  VIEWER: {
    label: "Viewer",
    className: "border-sky-200 bg-sky-50 text-sky-700",
  },
};

function getInitials(name?: string): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatRelativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diffSec = Math.max(0, Math.floor((now - then) / 1000));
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

function NotificationIcon({ type }: { type: NotificationType }) {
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

export function HeaderActions({ user }: HeaderActionsProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);

  const [openMenu, setOpenMenu] = useState<"notifications" | "profile" | null>(
    null
  );
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const fetchNotifications = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/notifications?limit=20", {
        cache: "no-store",
      });
      if (!res.ok) {
        if (showSpinner) setLoadError("Unable to load notifications.");
        return;
      }
      const data = await res.json();
      setNotifications(
        Array.isArray(data.notifications) ? data.notifications : []
      );
      setUnreadCount(
        typeof data.unreadCount === "number" ? data.unreadCount : 0
      );
      setHasLoaded(true);
    } catch {
      if (showSpinner) setLoadError("Unable to load notifications.");
    } finally {
      if (showSpinner) setIsLoading(false);
    }
  }, []);

  // Load on mount, subscribe to cross-component update events, focus, and light polling.
  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadQuietly = async () => {
      try {
        const res = await fetch("/api/notifications?limit=20", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;
        setNotifications(
          Array.isArray(data.notifications) ? data.notifications : []
        );
        setUnreadCount(
          typeof data.unreadCount === "number" ? data.unreadCount : 0
        );
        setHasLoaded(true);
      } catch {
        // Silent background refresh
      }
    };

    loadQuietly();

    const handleUpdated = () => {
      loadQuietly();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") loadQuietly();
    };

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleUpdated);
    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") loadQuietly();
    }, 15000);

    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleUpdated);
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
    };
  }, [user]);

  // Close dropdown on outside pointerdown or Escape key.
  useEffect(() => {
    if (!openMenu) return;
    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpenMenu(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenMenu(null);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  async function handleMarkAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      const res = await fetch("/api/notifications", { method: "PATCH" });
      if (res.ok) {
        dispatchNotificationsUpdated();
      } else {
        await fetchNotifications(false);
      }
    } catch {
      await fetchNotifications(false);
    }
  }

  async function handleNotificationClick(item: AppNotification) {
    setOpenMenu(null);

    if (!item.isRead) {
      // Optimistically update UI immediately.
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      try {
        const res = await fetch(`/api/notifications/${item.id}/read`, {
          method: "PATCH",
          keepalive: true,
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (typeof data?.unreadCount === "number") {
            setUnreadCount(data.unreadCount);
          }
          dispatchNotificationsUpdated();
        }
      } catch {
        // Refresh state from server on next sync
      }
    }

    router.push(item.href);
  }

  function handleToggleNotifications() {
    const next = openMenu === "notifications" ? null : "notifications";
    setOpenMenu(next);
    if (next === "notifications") {
      fetchNotifications(!hasLoaded);
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setOpenMenu(null);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Full reload clears per-session Next.js client cache on sign-out.
      window.location.assign("/login");
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div ref={containerRef} className="relative flex items-center gap-2 sm:gap-2.5">
      {/* Notifications Bell */}
      <div className="relative">
        <button
          type="button"
          onClick={handleToggleNotifications}
          aria-haspopup="menu"
          aria-expanded={openMenu === "notifications"}
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : "Notifications"
          }
          className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
            openMenu === "notifications"
              ? "border-amber-300 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
          {hasLoaded && unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-none text-slate-950 ring-2 ring-white tabular-nums">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {openMenu === "notifications" && (
          <div
            role="menu"
            aria-label="Notifications"
            className="fixed top-[60px] right-3 left-3 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl ring-1 ring-slate-900/5 sm:absolute sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-[348px]"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-950 px-4 py-3 text-white">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">Activity</span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300 tabular-nums">
                    {unreadCount} new
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 transition hover:text-amber-300"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark all read
                </button>
              )}
            </div>

            <div className="max-h-[min(20rem,calc(100vh-7rem))] divide-y divide-slate-100 overflow-y-auto">
              {isLoading && !hasLoaded ? (
                <div className="flex items-center justify-center gap-2 px-4 py-10 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading activity...
                </div>
              ) : loadError ? (
                <p className="px-4 py-8 text-center text-xs text-red-600">
                  {loadError}
                </p>
              ) : notifications.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Bell
                    className="mx-auto h-6 w-6 text-slate-300"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-xs font-semibold text-slate-700">
                    No recent activity yet
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Project creation, BOQ updates, and estimate changes appear
                    here automatically.
                  </p>
                </div>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => handleNotificationClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                      !item.isRead ? "bg-amber-50/45" : "bg-white"
                    }`}
                  >
                    <NotificationIcon type={item.type} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-xs ${
                            !item.isRead
                              ? "font-bold text-slate-950"
                              : "font-medium text-slate-700"
                          }`}
                        >
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[10px] text-slate-400">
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
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* User Profile Dropdown */}
      <div className="relative">
        <button
          type="button"
          onClick={() =>
            setOpenMenu(openMenu === "profile" ? null : "profile")
          }
          aria-haspopup="menu"
          aria-expanded={openMenu === "profile"}
          aria-label="User menu"
          className={`inline-flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
            openMenu === "profile"
              ? "border-amber-300 bg-amber-50"
              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-950 text-[11px] font-bold text-amber-400">
            {user ? (
              getInitials(user.name)
            ) : (
              <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
          {user && (
            <span className="hidden max-w-[140px] truncate text-sm font-medium text-slate-800 sm:inline">
              {user.name}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition ${
              openMenu === "profile" ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {openMenu === "profile" && (
          <div
            role="menu"
            aria-label="User profile menu"
            className="fixed top-[60px] right-3 z-50 w-64 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl ring-1 ring-slate-900/5 sm:absolute sm:top-full sm:right-0 sm:mt-2"
          >
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-xs font-bold text-amber-400">
                  {user ? (
                    getInitials(user.name)
                  ) : (
                    <UserIcon className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {user?.name ?? "Account"}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {user?.email ?? ""}
                  </p>
                  {user?.role && ROLE_BADGE_MAP[user.role] && (
                    <span
                      className={`mt-1.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        ROLE_BADGE_MAP[user.role].className
                      }`}
                    >
                      {ROLE_BADGE_MAP[user.role].label}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="p-2">
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-200 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isLoggingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                )}
                {isLoggingOut ? "Signing out..." : "Logout"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

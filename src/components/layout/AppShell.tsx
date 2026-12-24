"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calculator,
  FileDown,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Package,
  Users,
  X,
} from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import { BrandMark } from "@/components/auth/BrandMark";
import { HeaderActions } from "@/components/layout/HeaderActions";

interface AppShellProps {
  user?: {
    name: string;
    email: string;
    role?: Role;
  } | null;
  children: ReactNode;
}

const WORKSPACE_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/materials", label: "Materials", icon: Package },
];

const COSTING_ITEMS = [
  { href: "/estimates", label: "Estimates", icon: Calculator },
  { href: "/reports", label: "Reports", icon: FileDown },
];

const ADMIN_ITEMS = [
  { href: "/admin/users", label: "User Management", icon: Users },
];

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isViewer = user?.role === "VIEWER";
  const isAdminUser = user?.role === "ADMIN";
  const visibleCostingItems = isViewer
    ? COSTING_ITEMS.filter((item) => item.href !== "/estimates")
    : COSTING_ITEMS;

  function isActive(href: string) {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderNavGroup(
    label: string,
    items: typeof WORKSPACE_ITEMS,
    onNavigate?: () => void
  ) {
    return (
      <div>
        <p className="mb-3 px-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          {label}
        </p>
        <div className="space-y-2.5">
          {items.map(({ href, label: itemLabel, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                prefetch={false}
                onClick={onNavigate}
                className={`flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-500/35"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 ${
                    active ? "text-amber-400" : "text-slate-400"
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{itemLabel}</span>
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="relative hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-slate-950 text-slate-100 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
        <div className="relative z-10 flex h-16 shrink-0 items-center border-b border-slate-800/80 px-5">
          <Link href="/dashboard" prefetch={false} className="focus:outline-none">
            <BrandMark theme="dark" />
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="relative z-10 flex-1 overflow-y-auto px-3.5 py-6"
        >
          {renderNavGroup("Workspace", WORKSPACE_ITEMS)}

          <div className="mt-7 border-t border-slate-800/80 pt-6">
            {renderNavGroup("Costing & Reports", visibleCostingItems)}
          </div>

          {isAdminUser && (
            <div className="mt-7 border-t border-slate-800/80 pt-6">
              {renderNavGroup("Administration", ADMIN_ITEMS)}
            </div>
          )}
        </nav>

        <div className="relative z-10 shrink-0 border-t border-slate-800/80 p-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Cost Currency
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              Indian Rupee <span className="text-amber-400">(₹ INR)</span>
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[84vw] flex-col bg-slate-950 text-slate-100 shadow-2xl">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-800 px-4">
              <Link
                href="/dashboard"
                prefetch={false}
                onClick={() => setMobileOpen(false)}
                className="focus:outline-none"
              >
                <BrandMark theme="dark" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav
              aria-label="Mobile navigation"
              className="flex-1 overflow-y-auto px-3.5 py-6"
            >
              {renderNavGroup("Workspace", WORKSPACE_ITEMS, () =>
                setMobileOpen(false)
              )}

              <div className="mt-7 border-t border-slate-800/80 pt-6">
                {renderNavGroup("Costing & Reports", visibleCostingItems, () =>
                  setMobileOpen(false)
                )}
              </div>

              {isAdminUser && (
                <div className="mt-7 border-t border-slate-800/80 pt-6">
                  {renderNavGroup("Administration", ADMIN_ITEMS, () =>
                    setMobileOpen(false)
                  )}
                </div>
              )}
            </nav>
            <div className="shrink-0 border-t border-slate-800/80 p-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Cost Currency
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  Indian Rupee <span className="text-amber-400">(₹ INR)</span>
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white">
          <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:h-16 lg:px-8">
            <div className="flex items-center gap-3 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 transition hover:bg-slate-50"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <Link href="/dashboard" prefetch={false} className="focus:outline-none">
                <BrandMark theme="light" size="sm" />
              </Link>
            </div>

            <div className="hidden lg:block" />

            <HeaderActions user={user} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

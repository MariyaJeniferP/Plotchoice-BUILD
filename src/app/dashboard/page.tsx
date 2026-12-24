import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Building2,
  Eye,
  FileDown,
  FolderKanban,
  FolderPlus,
  IndianRupee,
  MapPin,
  Ruler,
} from "lucide-react";
import { DashboardCharts } from "@/components/dashboard/DashboardCharts";
import { PendingApprovalsSection } from "@/components/dashboard/PendingApprovalsSection";
import { RecentActivityCard } from "@/components/dashboard/RecentActivityCard";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentUser } from "@/lib/auth";
import { formatArea, formatINR } from "@/lib/cost";
import { getRecentNotifications } from "@/lib/notifications";
import { getScopedDashboardSummary, listScopedProjects } from "@/lib/projects";
import { hasPermission, isAdmin } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "Dashboard | Plotchoice Build",
  description:
    "Overview of your construction projects, estimated costs, analytics, and recent activity.",
};

function PageSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 p-5 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white xl:col-span-5" />
          <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white xl:col-span-7" />
        </div>
      </div>
    </div>
  );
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

async function DashboardContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const canCreateProject = hasPermission(user.role, "project:create");
  const adminUser = isAdmin(user);

  const [summary, recentActivity, allProjectsForAdmin] = await Promise.all([
    getScopedDashboardSummary(user),
    getRecentNotifications(user.id, 6),
    adminUser ? listScopedProjects(user) : Promise.resolve([]),
  ]);

  const pendingApprovals = adminUser
    ? allProjectsForAdmin.filter(
        (p) => p.estimateApproval?.status === "SUBMITTED"
      )
    : [];

  const latestActivityLabel =
    recentActivity.length > 0
      ? `Latest ${formatRelativeTime(recentActivity[0].timestamp)}`
      : "No recent updates";

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <div className="space-y-5">
        {/* 1. Welcome Hero Strip */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-6 py-5 text-white shadow-sm sm:px-7 sm:py-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)",
              backgroundSize: "32px 32px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 h-60 w-60 rounded-full bg-amber-500/20 blur-3xl"
          />

          <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                Plotchoice Build &bull; Executive Overview
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-[26px]">
                Welcome back, {user.name}
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                Monitor project estimates, BOQ activity, and portfolio cost
                distribution in INR (₹).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/reports"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
              >
                <FileDown className="h-4 w-4 text-amber-400" aria-hidden="true" />
                View Reports
              </Link>
              {canCreateProject && (
                <Link
                  href="/projects/new"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:ring-offset-2 focus:ring-offset-slate-950"
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  Create Project
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* 2. Summary KPI Cards (4 consistent cards) */}
        <section
          aria-label="Project statistics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                Total Projects
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <FolderKanban className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {summary.projectCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Active projects in your workspace
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                Total Estimated Cost
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/70">
                <IndianRupee className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 truncate text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {formatINR(summary.totalEstimatedCost)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Incl. overhead, profit &amp; tax
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                Total Built-up Area
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/70">
                <Ruler className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {formatArea(summary.totalBuiltUpArea)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Combined area across all projects
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                Recent Activity
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
                <Activity className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {recentActivity.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">{latestActivityLabel}</p>
          </div>
        </section>

        {/* 3. Admin Pending Approvals Queue */}
        {adminUser && (
          <PendingApprovalsSection initialProjects={pendingApprovals} />
        )}

        {/* 4. Analytics Section (Pie Chart + Bar Graph) */}
        <DashboardCharts
          projects={summary.chartProjects}
          totalEstimatedCost={summary.totalEstimatedCost}
        />

        {/* 4 & 5. Bottom Grid: Recent Projects + Recent Activity */}
        <section
          aria-label="Recent projects and activity"
          className="grid grid-cols-1 gap-5 xl:grid-cols-12"
        >
          {/* Recent Projects Table */}
          <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-xs xl:col-span-8">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold text-slate-900">
                  Recent Projects
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Latest building estimates in your workspace
                </p>
              </div>
              {summary.projectCount > 0 && (
                <Link
                  href="/projects"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>

            {summary.recentProjects.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  No projects created yet
                </h3>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  {canCreateProject
                    ? "Start by creating your first project with customer, location, and built-up area details."
                    : "Approved projects assigned to your account will appear here."}
                </p>
                {canCreateProject && (
                  <Link
                    href="/projects/new"
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    Create Project
                  </Link>
                )}
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                    <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Project Name</th>
                        <th className="px-4 py-3">Location</th>
                        <th className="px-4 py-3">Building Type</th>
                        <th className="px-4 py-3 text-right">Estimated Cost</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summary.recentProjects.map((project) => (
                        <tr
                          key={project.id}
                          className="transition hover:bg-slate-50/80"
                        >
                          <td className="px-5 py-3.5">
                            <Link
                              href={`/projects/${project.id}`}
                              className="font-semibold text-slate-900 hover:text-amber-700"
                            >
                              {project.projectName}
                            </Link>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {project.customerName} &middot;{" "}
                              {formatArea(project.builtUpArea)}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin
                                className="h-3.5 w-3.5 shrink-0 text-slate-400"
                                aria-hidden="true"
                              />
                              {project.location}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {project.buildingType}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatINR(project.estimate.grandTotal)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <Link
                              href={`/projects/${project.id}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {summary.recentProjects.map((project) => (
                    <div key={project.id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/projects/${project.id}`}
                            className="font-semibold text-slate-900 hover:text-amber-700"
                          >
                            {project.projectName}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {project.customerName}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-bold text-slate-900 tabular-nums">
                          {formatINR(project.estimate.grandTotal)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {project.location}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {project.buildingType}
                        </span>
                      </div>
                      <div className="pt-1">
                        <Link
                          href={`/projects/${project.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          View project
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Recent Activity Feed (live-synced with header notifications) */}
          <RecentActivityCard initialItems={recentActivity} />
        </section>
      </div>
    </AppShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

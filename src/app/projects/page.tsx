import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FolderPlus } from "lucide-react";
import { AccountStatus, Role } from "@/generated/prisma/enums";
import { AppShell } from "@/components/layout/AppShell";
import { ProjectsTable } from "@/components/projects/ProjectsTable";
import { getCurrentUser } from "@/lib/auth";
import { formatArea, formatINR, roundCurrency } from "@/lib/cost";
import { prisma } from "@/lib/prisma";
import { listScopedProjects } from "@/lib/projects";
import { hasPermission, isAdmin } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "Projects | Plotchoice Build",
  description: "View, search, create, and manage your building projects.",
};

function ProjectsSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 p-5 sm:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

async function ProjectsContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const canCreate = hasPermission(user.role, "project:create");
  const canEdit = hasPermission(user.role, "project:update");
  const canDelete = hasPermission(user.role, "project:delete");
  const adminUser = isAdmin(user);

  const [projects, estimators] = await Promise.all([
    listScopedProjects(user),
    adminUser
      ? prisma.user.findMany({
          where: { role: Role.ESTIMATOR, status: AccountStatus.ACTIVE },
          select: { id: true, name: true, email: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);
  const totalCost = roundCurrency(
    projects.reduce((sum, p) => sum + p.estimate.grandTotal, 0)
  );
  const totalArea = roundCurrency(
    projects.reduce((sum, p) => sum + p.builtUpArea, 0)
  );

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <div className="space-y-5">
        {/* Dark Navy Header Banner */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-6 py-5 text-white shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl"
          />
          <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                Portfolio
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                Projects
              </h1>
              <p className="mt-0.5 text-sm text-slate-300">
                Create, search, open, edit, or delete your building projects.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {projects.length > 0 && (
                <div className="hidden items-center gap-2.5 sm:flex">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Total Area
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-white tabular-nums">
                      {formatArea(totalArea)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Portfolio Value
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-amber-400 tabular-nums">
                      {formatINR(totalCost)}
                    </p>
                  </div>
                </div>
              )}

              {canCreate && (
                <Link
                  href="/projects/new"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:ring-offset-2 focus:ring-offset-slate-950"
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  Create Project
                </Link>
              )}
            </div>
          </div>
        </section>

        <ProjectsTable
          key={user.id}
          projects={projects}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          isAdmin={adminUser}
          estimators={estimators}
        />
      </div>
    </AppShell>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <ProjectsContent />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { AccountStatus, Role } from "@/generated/prisma/enums";
import { AppShell } from "@/components/layout/AppShell";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, isAdmin } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "New Project | Plotchoice Build",
  description: "Create a new construction project.",
};

async function NewProjectContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (!hasPermission(user.role, "project:create")) {
    return (
      <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
        <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-slate-900">
            Access Denied
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Your account has read-only permissions and cannot create projects.
          </p>
          <Link
            href="/projects"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Back to Projects
          </Link>
        </div>
      </AppShell>
    );
  }

  const adminUser = isAdmin(user);
  const [estimators, viewers] = adminUser
    ? await Promise.all([
        prisma.user.findMany({
          where: { role: Role.ESTIMATOR, status: AccountStatus.ACTIVE },
          select: { id: true, name: true, email: true },
          orderBy: { name: "asc" },
        }),
        prisma.user.findMany({
          where: { role: Role.VIEWER, status: AccountStatus.ACTIVE },
          select: { id: true, name: true, email: true },
          orderBy: { name: "asc" },
        }),
      ])
    : [[], []];

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to projects
          </Link>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Create new project
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Enter building and customer details. Default estimate settings (5%
            overhead, 10% profit, 0% tax) will be created automatically.
          </p>
        </div>

        <ProjectForm
          mode="create"
          cancelHref="/projects"
          isAdmin={adminUser}
          estimators={estimators}
          viewers={viewers}
        />
      </div>
    </AppShell>
  );
}

export default function NewProjectPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <NewProjectContent />
    </Suspense>
  );
}

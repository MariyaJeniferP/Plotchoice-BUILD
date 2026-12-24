import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { AccountStatus, Role } from "@/generated/prisma/enums";
import { AppShell } from "@/components/layout/AppShell";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getScopedProjectById } from "@/lib/projects";
import { hasPermission, isAdmin } from "@/lib/rbac";
import { projectIdSchema } from "@/lib/validation/project";

export const metadata: Metadata = {
  title: "Edit Project | Plotchoice Build",
  description: "Update project details and specifications.",
};

async function EditProjectContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (!hasPermission(user.role, "project:update")) {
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
            Your account has read-only permissions and cannot edit projects.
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

  const { id } = await params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const adminUser = isAdmin(user);
  const [project, viewers] = await Promise.all([
    getScopedProjectById(user, parsedId.data),
    adminUser
      ? prisma.user.findMany({
          where: { role: Role.VIEWER, status: AccountStatus.ACTIVE },
          select: { id: true, name: true, email: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);
  if (!project) {
    notFound();
  }

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <Link
            href={`/projects/${project.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to project
          </Link>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Edit project
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Update details for{" "}
            <span className="font-medium text-slate-900">
              {project.projectName}
            </span>
            .
          </p>
        </div>

        <ProjectForm
          mode="edit"
          projectId={project.id}
          cancelHref={`/projects/${project.id}`}
          isAdmin={adminUser}
          viewers={viewers}
          initialValues={{
            projectName: project.projectName,
            customerName: project.customerName,
            location: project.location,
            buildingType: project.buildingType,
            builtUpArea: project.builtUpArea,
            floors: project.floors,
            notes: project.notes,
            viewerId: project.viewerId ?? null,
          }}
        />
      </div>
    </AppShell>
  );
}

export default function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <EditProjectContent params={params} />
    </Suspense>
  );
}

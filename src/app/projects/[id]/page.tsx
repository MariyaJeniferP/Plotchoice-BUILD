import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Calendar,
  FileText,
  Layers,
  MapPin,
  Pencil,
  Ruler,
  User,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BoqEditor } from "@/components/boq/BoqEditor";
import {
  EstimateApprovalCard,
  EstimateStatusBadge,
} from "@/components/estimate/EstimateApprovalCard";
import { EstimateSettingsCard } from "@/components/estimate/EstimateSettingsCard";
import { DeleteProjectButton } from "@/components/projects/DeleteProjectButton";
import { ReportDownloadButtons } from "@/components/projects/ReportDownloadButtons";
import { getCurrentUser } from "@/lib/auth";
import { getScopedProjectBoqSummary } from "@/lib/boq";
import { formatArea } from "@/lib/cost";
import { listMaterials } from "@/lib/materials";
import { getScopedProjectById } from "@/lib/projects";
import { hasPermission } from "@/lib/rbac";
import { projectIdSchema } from "@/lib/validation/project";

export const metadata: Metadata = {
  title: "Project Details | Plotchoice Build",
  description: "View project details and estimated construction cost.",
};

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const canEditProject = hasPermission(user.role, "project:update");
  const canDeleteProject = hasPermission(user.role, "project:delete");
  const canWriteBoq = hasPermission(user.role, "boq:write");
  const canWriteEstimate = hasPermission(user.role, "estimate:write");
  const canSubmitEstimate = hasPermission(user.role, "estimate:submit");
  const canApproveEstimate = hasPermission(user.role, "estimate:approve");

  const [project, boqSummary, materials] = await Promise.all([
    getScopedProjectById(user, parsedId.data),
    getScopedProjectBoqSummary(user, parsedId.data),
    listMaterials({ activeOnly: true }),
  ]);
  if (!project || !boqSummary) {
    notFound();
  }

  const approvalStatus = project.estimateApproval?.status ?? "DRAFT";
  const isEstimateLocked =
    approvalStatus === "SUBMITTED" || approvalStatus === "APPROVED";

  const dateFmt = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const { estimate } = project;

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to projects
            </Link>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                {project.projectName}
              </h1>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                {project.buildingType}
              </span>
              {project.estimateApproval && (
                <EstimateStatusBadge status={project.estimateApproval.status} />
              )}
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {project.location}
            </p>
          </div>

          {(canEditProject || canDeleteProject) && (
            <div className="flex items-center gap-2.5">
              {canEditProject && (
                <Link
                  href={`/projects/${project.id}/edit`}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:border-slate-400 hover:bg-slate-50"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit
                </Link>
              )}
              {canDeleteProject && (
                <DeleteProjectButton
                  projectId={project.id}
                  projectName={project.projectName}
                  redirectTo="/projects"
                />
              )}
            </div>
          )}
        </div>

        {project.estimateApproval && (
          <EstimateApprovalCard
            projectId={project.id}
            initialApproval={project.estimateApproval}
            canSubmit={canSubmitEstimate}
            canApprove={canApproveEstimate}
          />
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Project info */}
          <div className="space-y-6 lg:col-span-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">
                Project Information
              </h2>
              <dl className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    Customer Name
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-slate-900">
                    {project.customerName}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Building Type
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-slate-900">
                    {project.buildingType}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
                    Built-up Area
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {formatArea(project.builtUpArea)}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    Number of Floors
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {project.floors}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 sm:col-span-2">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    Notes
                  </dt>
                  <dd className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {project.notes ?? "No notes added for this project."}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Created {dateFmt.format(new Date(project.createdAt))}
                </span>
                <span>
                  Last updated {dateFmt.format(new Date(project.updatedAt))}
                </span>
              </div>
            </section>

            <section
              id="reports-section"
              aria-label="Download estimate report"
              className="scroll-mt-24 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Export Estimate Report
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Download project details, BOQ items, and the exact cost
                  breakdown in INR (₹).
                </p>
              </div>
              <ReportDownloadButtons projectId={project.id} />
            </section>
          </div>

          {/* Estimate summary card */}
          <aside id="estimate-section" className="scroll-mt-24 space-y-6">
            <EstimateSettingsCard
              projectId={project.id}
              boqItemCount={project.boqItemCount}
              initialEstimate={estimate}
              readOnly={!canWriteEstimate || isEstimateLocked}
            />
          </aside>
        </div>

        <BoqEditor
          projectId={project.id}
          initialItems={boqSummary.items}
          initialSubtotal={boqSummary.subtotal}
          materials={materials}
          canEdit={canWriteBoq && !isEstimateLocked}
        />
      </div>
    </AppShell>
  );
}

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <ProjectDetailContent params={params} />
    </Suspense>
  );
}

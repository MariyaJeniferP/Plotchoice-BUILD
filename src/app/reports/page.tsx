import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileDown, FolderPlus, MapPin, Ruler } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EstimateStatusBadge } from "@/components/estimate/EstimateApprovalCard";
import { ReportDownloadButtons } from "@/components/projects/ReportDownloadButtons";
import { getCurrentUser } from "@/lib/auth";
import { formatArea, formatINR } from "@/lib/cost";
import { listScopedProjects } from "@/lib/projects";
import { hasPermission } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "Reports | Plotchoice Build",
  description:
    "Download PDF and CSV construction estimate reports for your projects.",
};

function ReportsSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 p-5 sm:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <div className="h-14 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

async function ReportsContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const canCreate = hasPermission(user.role, "project:create");
  const projects = await listScopedProjects(user);

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <div className="space-y-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700">
            Exports
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Reports
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Download PDF proposals and CSV spreadsheets matching live project
            estimates in INR (₹).
          </p>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <FileDown className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              No projects yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">
              {canCreate
                ? "Create your first project to generate and download PDF and CSV estimate reports."
                : "Approved project reports assigned to your account will appear here."}
            </p>
            {canCreate && (
              <Link
                href="/projects/new"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2"
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                Create your first project
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-950 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    <tr>
                      <th className="px-5 py-3.5">Project Name</th>
                      <th className="px-4 py-3.5">Customer</th>
                      <th className="px-4 py-3.5">Location</th>
                      <th className="px-4 py-3.5">Building Type</th>
                      <th className="px-4 py-3.5 text-right">Area</th>
                      <th className="px-4 py-3.5 text-right">Estimated Cost</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {projects.map((project) => (
                      <tr
                        key={project.id}
                        className="transition hover:bg-amber-50/35"
                      >
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/projects/${project.id}`}
                              className="font-semibold text-slate-900 transition hover:text-amber-700"
                            >
                              {project.projectName}
                            </Link>
                            {project.estimateApproval && (
                              <EstimateStatusBadge
                                status={project.estimateApproval.status}
                              />
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {project.customerName}
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin
                              className="h-3.5 w-3.5 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                            {project.location}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {project.buildingType}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {formatArea(project.builtUpArea)}
                        </td>
                        <td className="px-4 py-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatINR(project.estimate.grandTotal)}
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <ReportDownloadButtons
                            projectId={project.id}
                            compact
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Responsive List */}
            <div className="grid grid-cols-1 gap-4 md:hidden">
              {projects.map((project) => (
                <article
                  key={project.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/projects/${project.id}`}
                        className="text-base font-semibold text-slate-900 hover:text-amber-700"
                      >
                        {project.projectName}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {project.customerName}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                      {project.buildingType}
                    </span>
                  </div>

                  <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin
                      className="h-3.5 w-3.5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    {project.location}
                  </p>

                  <dl className="mt-3.5 grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/90 p-3 text-xs">
                    <div>
                      <dt className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-500">
                        <Ruler className="h-3 w-3" aria-hidden="true" />
                        Area
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                        {formatArea(project.builtUpArea)}
                      </dd>
                    </div>
                    <div className="text-right">
                      <dt className="text-[10px] uppercase tracking-wider text-slate-500">
                        Estimated Cost
                      </dt>
                      <dd className="mt-0.5 font-bold text-slate-900 tabular-nums">
                        {formatINR(project.estimate.grandTotal)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3.5 flex items-center justify-end border-t border-slate-100 pt-3">
                    <ReportDownloadButtons projectId={project.id} compact />
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <ReportsContent />
    </Suspense>
  );
}

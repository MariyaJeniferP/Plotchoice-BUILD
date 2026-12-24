import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Calculator,
  ClipboardList,
  FileDown,
  FolderPlus,
  IndianRupee,
  Layers,
  MapPin,
  Ruler,
  ShieldAlert,
  User,
} from "lucide-react";
import { EstimateApprovalCard } from "@/components/estimate/EstimateApprovalCard";
import { EstimateSettingsCard } from "@/components/estimate/EstimateSettingsCard";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentUser } from "@/lib/auth";
import { formatArea, formatINR, roundCurrency } from "@/lib/cost";
import { listScopedProjects } from "@/lib/projects";
import { hasPermission } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "Estimates | Plotchoice Build",
  description:
    "Review and adjust overhead, profit, tax, and grand total estimate calculations for your projects.",
};

function EstimatesSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 p-5 sm:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

async function EstimatesContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const canWriteEstimate = hasPermission(user.role, "estimate:write");
  const canSubmitEstimate = hasPermission(user.role, "estimate:submit");
  const canApproveEstimate = hasPermission(user.role, "estimate:approve");

  if (!canWriteEstimate) {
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
            Viewers have read-only access to approved projects and reports.
          </p>
          <Link
            href="/reports"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Go to Reports
          </Link>
        </div>
      </AppShell>
    );
  }

  const projects = await listScopedProjects(user);
  const totalSubtotal = roundCurrency(
    projects.reduce((sum, p) => sum + p.estimate.subtotal, 0)
  );
  const totalGrandTotal = roundCurrency(
    projects.reduce((sum, p) => sum + p.estimate.grandTotal, 0)
  );

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <div className="space-y-5">
        {/* Page header banner */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-6 py-5 text-white shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl"
          />
          <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                Cost Calculations
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                Estimates
              </h1>
              <p className="mt-0.5 text-sm text-slate-300">
                Review BOQ subtotals, adjust overhead, profit, and tax
                percentages, and calculate exact grand totals in INR (₹).
              </p>
            </div>

            {projects.length > 0 && (
              <div className="flex flex-wrap gap-2.5">
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Total Subtotal
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
                    {formatINR(totalSubtotal)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    <IndianRupee className="h-3 w-3" aria-hidden="true" />
                    Grand Total
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-amber-400 tabular-nums">
                    {formatINR(totalGrandTotal)}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Compact formula reference strip */}
        <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/90 bg-white px-4 py-3 text-xs shadow-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-700">
              1
            </span>
            <span className="text-slate-600">
              <strong className="text-slate-900">Overhead</strong> = Sub &times;
              OH%
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-700">
              2
            </span>
            <span className="text-slate-600">
              <strong className="text-slate-900">Profit</strong> = (Sub + OH)
              &times; Profit%
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-700">
              3
            </span>
            <span className="text-slate-600">
              <strong className="text-slate-900">Taxable Base</strong> = Sub +
              OH + Profit
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-amber-100 text-[10px] font-bold text-amber-800">
              4
            </span>
            <span className="text-slate-600">
              <strong className="text-amber-700">Grand Total</strong> = Base +
              Tax
            </span>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Calculator className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              No estimates available yet
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
              Create your first project and add BOQ items to configure overhead,
              profit, tax, and grand total calculations here.
            </p>
            <Link
              href="/projects/new"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              <FolderPlus className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Create Project
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {projects.map((project) => (
              <article
                key={project.id}
                className="w-full space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
              >
                {/* Full-width Project Details Header */}
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
                        {project.projectName}
                      </h2>
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        {project.buildingType}
                      </span>
                    </div>
                    <p className="flex items-center gap-1.5 text-sm text-slate-600">
                      <MapPin
                        className="h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      {project.location}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href="/reports"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
                    >
                      <FileDown className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                      Reports
                    </Link>
                    <Link
                      href={`/projects/${project.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      Edit BOQ &amp; Details
                      <ArrowRight
                        className="h-3.5 w-3.5 text-amber-400"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>

                {/* Full-width Project Metadata Strip */}
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5">
                    <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <User className="h-3 w-3" aria-hidden="true" />
                      Customer
                    </dt>
                    <dd className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {project.customerName}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5">
                    <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <Ruler className="h-3 w-3" aria-hidden="true" />
                      Built-up Area
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                      {formatArea(project.builtUpArea)}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5">
                    <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <Layers className="h-3 w-3" aria-hidden="true" />
                      Floors
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                      {project.floors}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5">
                    <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <ClipboardList className="h-3 w-3" aria-hidden="true" />
                      BOQ Items
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                      {project.boqItemCount}
                    </dd>
                  </div>
                </dl>

                {project.notes && (
                  <p className="rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">Notes:</span>{" "}
                    {project.notes}
                  </p>
                )}

                {project.estimateApproval && (
                  <EstimateApprovalCard
                    projectId={project.id}
                    initialApproval={project.estimateApproval}
                    canSubmit={canSubmitEstimate}
                    canApprove={canApproveEstimate}
                    compact
                  />
                )}

                {/* Full-width Balanced Estimate Breakdown & Settings */}
                <EstimateSettingsCard
                  projectId={project.id}
                  boqItemCount={project.boqItemCount}
                  initialEstimate={project.estimate}
                  layout="wide"
                  readOnly={
                    project.estimateApproval?.status === "SUBMITTED" ||
                    project.estimateApproval?.status === "APPROVED"
                  }
                />
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function EstimatesPage() {
  return (
    <Suspense fallback={<EstimatesSkeleton />}>
      <EstimatesContent />
    </Suspense>
  );
}

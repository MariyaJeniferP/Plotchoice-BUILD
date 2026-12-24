import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { MaterialsManager } from "@/components/materials/MaterialsManager";
import { getCurrentUser } from "@/lib/auth";
import { listMaterials } from "@/lib/materials";
import { hasPermission } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "Material Rates | Plotchoice Build",
  description: "Manage construction material catalogue and unit rates.",
};

function MaterialsSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 p-5 sm:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

async function MaterialsContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const canManage = hasPermission(user.role, "material:write");
  const materials = await listMaterials();
  const activeCount = materials.filter((m) => m.isActive).length;

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <div className="space-y-5">
        {/* Dark Navy Header Banner */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-6 py-5 text-white shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl"
          />
          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                Rate Library
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                Material Rates Catalogue
              </h1>
              <p className="mt-0.5 max-w-2xl text-sm text-slate-300">
                Manage standard construction rates by location and date. BOQ
                selections save a snapshot so future rate updates never alter
                existing estimates.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Total
                </p>
                <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
                  {materials.length}
                </p>
              </div>
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  Active
                </p>
                <p className="mt-0.5 text-sm font-bold text-amber-400 tabular-nums">
                  {activeCount}
                </p>
              </div>
            </div>
          </div>
        </section>

        <MaterialsManager initialMaterials={materials} canManage={canManage} />
      </div>
    </AppShell>
  );
}

export default function MaterialsPage() {
  return (
    <Suspense fallback={<MaterialsSkeleton />}>
      <MaterialsContent />
    </Suspense>
  );
}

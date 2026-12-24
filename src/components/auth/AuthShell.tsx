import type { ReactNode } from "react";
import { Calculator, FileSpreadsheet, Layers } from "lucide-react";
import { BrandMark } from "@/components/auth/BrandMark";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: Layers,
    title: "Structured BOQ Management",
    description:
      "Organize work items by category, specification, unit, quantity, and locked unit rates.",
  },
  {
    icon: Calculator,
    title: "Accurate Cost Formulas",
    description:
      "Automatically calculate subtotal, overhead, profit, tax, and final grand total.",
  },
  {
    icon: FileSpreadsheet,
    title: "Client-Ready Reports",
    description:
      "Export consistent project estimates as formatted PDF and CSV documents.",
  },
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-slate-50 lg:h-dvh lg:grid-cols-12 lg:overflow-hidden">
      {/* Left architectural brand panel */}
      <aside className="relative hidden h-full flex-col justify-between overflow-hidden bg-slate-950 p-7 text-slate-100 lg:col-span-6 lg:flex xl:col-span-5 xl:px-10 xl:py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-amber-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl"
        />

        <div className="relative z-10 shrink-0">
          <BrandMark theme="dark" />
        </div>

        <div className="relative z-10 my-4 space-y-5 xl:my-5 xl:space-y-6">
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-0.5 text-[11px] font-medium text-amber-300">
              Construction Estimation Workspace
            </span>
            <h2 className="text-2xl font-semibold leading-snug tracking-tight text-white xl:text-[32px] xl:leading-tight">
              Precision BOQ estimates from site plan to final sign-off.
            </h2>
            <p className="max-w-md text-[13px] leading-relaxed text-slate-400">
              Built for contractors, engineers, and builders to track project
              quantities, manage material rates, and deliver dependable cost
              breakdowns.
            </p>
          </div>

          <ul className="space-y-3">
            {HIGHLIGHTS.map(({ icon: Icon, title: itemTitle, description }) => (
              <li key={itemTitle} className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90 text-amber-400">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[13px] font-medium leading-tight text-white">
                    {itemTitle}
                  </p>
                  <p className="mt-0.5 text-xs leading-snug text-slate-400">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 shrink-0 rounded-xl border border-slate-800/90 bg-slate-900/75 p-3.5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <span>Estimate Calculation Flow</span>
            <span className="text-amber-400">INR (₹)</span>
          </div>
          <div className="mt-2.5 grid grid-cols-4 gap-2 text-center">
            {[
              { label: "Subtotal", value: "BOQ Sum" },
              { label: "Overhead", value: "Default 5%" },
              { label: "Profit", value: "Default 10%" },
              { label: "Tax", value: "Default 0%" },
            ].map((step) => (
              <div
                key={step.label}
                className="rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5"
              >
                <p className="text-[11px] font-medium text-white">
                  {step.label}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400">{step.value}</p>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Right form panel */}
      <main className="flex flex-col items-center justify-center px-5 py-6 sm:px-8 lg:col-span-6 lg:h-dvh lg:overflow-hidden lg:py-4 xl:col-span-7">
        <div className="w-full max-w-md">
          <div className="mb-6 flex justify-center lg:hidden">
            <BrandMark theme="light" />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
            <header className="mb-5">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {title}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
            </header>

            {children}
          </div>

          <footer className="mt-4 text-center text-sm text-slate-600">
            {footer}
          </footer>
        </div>
      </main>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, PieChart as PieChartIcon } from "lucide-react";
import { formatArea, formatINR } from "@/lib/cost";
import type { DashboardChartProject } from "@/lib/projects";

interface DashboardChartsProps {
  projects: DashboardChartProject[];
  totalEstimatedCost: number;
}

const SLICE_COLORS = [
  "#F59E0B", // amber-500
  "#0F172A", // slate-900
  "#D97706", // amber-600
  "#334155", // slate-700
  "#0284C7", // sky-600
  "#475569", // slate-600
  "#10B981", // emerald-500
  "#B45309", // amber-700
  "#64748B", // slate-500
  "#1E293B", // slate-800
];

function formatCompactINR(amount: number): string {
  if (amount === 0) return "₹0";
  if (amount >= 10_000_000) {
    return `₹${(amount / 10_000_000).toFixed(amount % 10_000_000 === 0 ? 0 : 1)}Cr`;
  }
  if (amount >= 100_000) {
    return `₹${(amount / 100_000).toFixed(amount % 100_000 === 0 ? 0 : 1)}L`;
  }
  if (amount >= 1_000) {
    return `₹${(amount / 1_000).toFixed(amount % 1_000 === 0 ? 0 : 1)}K`;
  }
  return `₹${amount.toFixed(0)}`;
}

function truncateLabel(text: string, max = 18): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function computeNiceCeiling(maxVal: number): number {
  if (maxVal <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  let step: number;
  if (normalized <= 1) step = 1;
  else if (normalized <= 2) step = 2;
  else if (normalized <= 2.5) step = 2.5;
  else if (normalized <= 5) step = 5;
  else step = 10;
  return step * magnitude;
}

function describePieSlice(
  cx: number,
  cy: number,
  r: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const start = toRad(startAngleDeg);
  const end = toRad(endAngleDeg);
  const x1 = cx + r * Math.cos(start);
  const y1 = cy + r * Math.sin(start);
  const x2 = cx + r * Math.cos(end);
  const y2 = cy + r * Math.sin(end);
  const largeArc = endAngleDeg - startAngleDeg > 180 ? 1 : 0;

  return `M ${cx} ${cy} L ${x1.toFixed(3)} ${y1.toFixed(3)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`;
}

export function DashboardCharts({
  projects,
  totalEstimatedCost,
}: DashboardChartsProps) {
  const router = useRouter();
  const [hoveredPieId, setHoveredPieId] = useState<string | null>(null);
  const [hoveredBarId, setHoveredBarId] = useState<string | null>(null);

  const positiveProjects = useMemo(
    () => projects.filter((p) => p.grandTotal > 0),
    [projects]
  );

  const pieSlices = useMemo(() => {
    if (positiveProjects.length === 0 || totalEstimatedCost <= 0) return [];
    let currentAngle = 0;
    return positiveProjects.map((project, index) => {
      const share = (project.grandTotal / totalEstimatedCost) * 100;
      const sweep = (project.grandTotal / totalEstimatedCost) * 360;
      const startAngle = currentAngle;
      const endAngle =
        index === positiveProjects.length - 1 ? 360 : currentAngle + sweep;
      currentAngle = endAngle;
      return {
        ...project,
        color: SLICE_COLORS[index % SLICE_COLORS.length],
        share,
        startAngle,
        endAngle,
      };
    });
  }, [positiveProjects, totalEstimatedCost]);

  const maxCost = useMemo(
    () => projects.reduce((max, p) => Math.max(max, p.grandTotal), 0),
    [projects]
  );

  const niceMax = useMemo(() => computeNiceCeiling(maxCost), [maxCost]);
  const yTicks = useMemo(
    () => [0, 0.25, 0.5, 0.75, 1].map((ratio) => niceMax * ratio),
    [niceMax]
  );

  const hoveredPie = useMemo(
    () => pieSlices.find((s) => s.id === hoveredPieId) ?? null,
    [pieSlices, hoveredPieId]
  );

  const hoveredBar = useMemo(
    () => projects.find((p) => p.id === hoveredBarId) ?? null,
    [projects, hoveredBarId]
  );

  const hasCostData = positiveProjects.length > 0 && totalEstimatedCost > 0;

  // Bar SVG geometry — generous height & clean spacing
  const chartHeight = 300;
  const padTop = 30;
  const padBottom = 56;
  const padLeft = 62;
  const padRight = 22;
  const plotHeight = chartHeight - padTop - padBottom;
  const barSlotWidth = Math.max(
    92,
    Math.min(180, 560 / Math.max(projects.length, 1))
  );
  const chartWidth = Math.max(
    520,
    padLeft + padRight + projects.length * barSlotWidth
  );
  const plotWidth = chartWidth - padLeft - padRight;
  const barWidth = Math.min(78, Math.max(36, barSlotWidth * 0.5));

  return (
    <section
      aria-label="Project cost analytics"
      className="grid grid-cols-1 gap-5 xl:grid-cols-12"
    >
      {/* 1. Pie Chart Card */}
      <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs xl:col-span-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">
              Cost Distribution
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Share of total estimated cost by project
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 tabular-nums">
            <PieChartIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {formatCompactINR(totalEstimatedCost)}
          </span>
        </div>

        {!hasCostData ? (
          <div className="mt-4 flex min-h-[290px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200">
              <PieChartIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">
              {projects.length === 0
                ? "No project data yet"
                : "No estimated costs yet"}
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
              {projects.length === 0
                ? "Create a project and add BOQ items to see cost distribution."
                : "Add BOQ items to your projects to populate the pie chart."}
            </p>
          </div>
        ) : (
          <div className="mt-4 flex flex-1 flex-col items-center justify-between gap-4">
            <div className="relative flex w-full max-w-[270px] items-center justify-center py-1">
              <svg
                viewBox="0 0 260 260"
                className="h-auto w-full overflow-visible"
                role="img"
                aria-label="Pie chart showing project-wise estimated cost distribution"
              >
                {pieSlices.length === 1 ? (
                  <g
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredPieId(pieSlices[0].id)}
                    onMouseLeave={() => setHoveredPieId(null)}
                    onClick={() => router.push(`/projects/${pieSlices[0].id}`)}
                  >
                    <circle
                      cx="130"
                      cy="130"
                      r="116"
                      fill={pieSlices[0].color}
                      stroke="#ffffff"
                      strokeWidth="3"
                      className="transition-transform duration-200"
                      style={{
                        transformOrigin: "130px 130px",
                        transform:
                          hoveredPieId === pieSlices[0].id
                            ? "scale(1.03)"
                            : "scale(1)",
                      }}
                    >
                      <title>
                        {`${pieSlices[0].projectName}: ${formatINR(pieSlices[0].grandTotal)} (100.0%)`}
                      </title>
                    </circle>
                    <text
                      x="130"
                      y="124"
                      textAnchor="middle"
                      className="pointer-events-none fill-slate-950 text-[24px] font-bold tabular-nums"
                    >
                      100%
                    </text>
                    <text
                      x="130"
                      y="147"
                      textAnchor="middle"
                      className="pointer-events-none fill-slate-900 text-[12px] font-semibold tabular-nums"
                    >
                      {formatINR(pieSlices[0].grandTotal)}
                    </text>
                  </g>
                ) : (
                  pieSlices.map((slice) => {
                    const isHovered = hoveredPieId === slice.id;
                    const isDimmed = hoveredPieId !== null && !isHovered;
                    return (
                      <path
                        key={slice.id}
                        d={describePieSlice(
                          130,
                          130,
                          116,
                          slice.startAngle,
                          slice.endAngle
                        )}
                        fill={slice.color}
                        stroke="#ffffff"
                        strokeWidth="2.5"
                        className="cursor-pointer transition-all duration-200"
                        style={{
                          transformOrigin: "130px 130px",
                          transform: isHovered ? "scale(1.04)" : "scale(1)",
                          opacity: isDimmed ? 0.5 : 1,
                        }}
                        onMouseEnter={() => setHoveredPieId(slice.id)}
                        onMouseLeave={() => setHoveredPieId(null)}
                        onClick={() => router.push(`/projects/${slice.id}`)}
                      >
                        <title>
                          {`${slice.projectName}: ${formatINR(slice.grandTotal)} (${slice.share.toFixed(1)}%)`}
                        </title>
                      </path>
                    );
                  })
                )}
              </svg>

              {hoveredPie && (
                <div className="pointer-events-none absolute top-1 left-1/2 z-20 w-max max-w-[230px] -translate-x-1/2 -translate-y-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white shadow-xl">
                  <p className="truncate font-semibold text-amber-400">
                    {hoveredPie.projectName}
                  </p>
                  <p className="mt-0.5 font-bold tabular-nums">
                    {formatINR(hoveredPie.grandTotal)}
                  </p>
                  <p className="text-[11px] text-slate-300 tabular-nums">
                    {hoveredPie.share.toFixed(1)}% of total
                  </p>
                </div>
              )}
            </div>

            <div className="grid max-h-[172px] w-full grid-cols-1 gap-1.5 overflow-y-auto pr-0.5">
              {pieSlices.map((slice) => {
                const isHovered = hoveredPieId === slice.id;
                return (
                  <Link
                    key={slice.id}
                    href={`/projects/${slice.id}`}
                    onMouseEnter={() => setHoveredPieId(slice.id)}
                    onMouseLeave={() => setHoveredPieId(null)}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition ${
                      isHovered
                        ? "border-amber-300 bg-amber-50/80"
                        : "border-slate-100 bg-slate-50/70 hover:border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: slice.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-semibold text-slate-900">
                        {slice.projectName}
                      </span>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <span className="font-bold text-slate-900">
                        {formatINR(slice.grandTotal)}
                      </span>
                      <span className="ml-2 inline-block w-10 text-right text-[11px] text-slate-500">
                        {slice.share.toFixed(1)}%
                      </span>
                    </div>
                  </Link>
                );
              })}

              {projects.length > positiveProjects.length && (
                <p className="px-1 pt-0.5 text-[11px] text-slate-500">
                  {projects.length - positiveProjects.length}{" "}
                  {projects.length - positiveProjects.length === 1
                    ? "project has"
                    : "projects have"}{" "}
                  ₹0.00 estimate and{" "}
                  {projects.length - positiveProjects.length === 1
                    ? "is"
                    : "are"}{" "}
                  excluded from the pie chart.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Bar Graph Card */}
      <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs xl:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">
              Estimated Cost Comparison
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Grand total estimates across all projects in INR (₹)
            </p>
          </div>
          <div className="flex items-center gap-3">
            {hasCostData && (
              <div className="hidden items-center gap-3 text-[11px] font-medium text-slate-600 sm:flex">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs bg-amber-500"
                    aria-hidden="true"
                  />
                  Highest
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs bg-slate-900"
                    aria-hidden="true"
                  />
                  Others
                </span>
              </div>
            )}
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-amber-400">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
        </div>

        {!hasCostData ? (
          <div className="mt-4 flex min-h-[290px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">
              {projects.length === 0
                ? "No projects to compare"
                : "No estimated costs to compare"}
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
              {projects.length === 0
                ? "Create your first project and add BOQ items to compare project costs."
                : "Add BOQ items to see a side-by-side INR bar comparison."}
            </p>
          </div>
        ) : (
          <div className="mt-4 flex flex-1 flex-col justify-between">
            <div className="mb-2 flex items-center gap-4 text-[11px] font-medium text-slate-600 sm:hidden">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-xs bg-amber-500"
                  aria-hidden="true"
                />
                Highest estimate
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-xs bg-slate-900"
                  aria-hidden="true"
                />
                Other projects
              </span>
            </div>

            <div className="relative overflow-x-auto pb-1">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="h-auto w-full min-w-[360px]"
                role="img"
                aria-label="Bar graph comparing estimated costs across projects"
              >
                {yTicks.map((tick) => {
                  const y = padTop + plotHeight - (tick / niceMax) * plotHeight;
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        x2={padLeft + plotWidth}
                        y1={y}
                        y2={y}
                        stroke={tick === 0 ? "#CBD5E1" : "#E2E8F0"}
                        strokeDasharray={tick === 0 ? undefined : "4 4"}
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 10}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-500 text-[11px] font-medium tabular-nums"
                      >
                        {formatCompactINR(tick)}
                      </text>
                    </g>
                  );
                })}

                {projects.map((project, idx) => {
                  const slotCenter =
                    padLeft + idx * barSlotWidth + barSlotWidth / 2;
                  const barX = slotCenter - barWidth / 2;
                  const barHeight = Math.max(
                    project.grandTotal > 0 ? 5 : 0,
                    (project.grandTotal / niceMax) * plotHeight
                  );
                  const barY = padTop + plotHeight - barHeight;
                  const isHighest =
                    project.grandTotal === maxCost && project.grandTotal > 0;
                  const isHovered = hoveredBarId === project.id;
                  const fill = isHovered
                    ? "#D97706"
                    : isHighest
                      ? "#F59E0B"
                      : "#0F172A";

                  return (
                    <g
                      key={project.id}
                      onMouseEnter={() => setHoveredBarId(project.id)}
                      onMouseLeave={() => setHoveredBarId(null)}
                      onClick={() => router.push(`/projects/${project.id}`)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={slotCenter - barSlotWidth / 2}
                        y={padTop}
                        width={barSlotWidth}
                        height={plotHeight + 34}
                        fill="transparent"
                      />
                      <rect
                        x={barX}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx={8}
                        fill={fill}
                        className="transition-colors duration-150"
                      >
                        <title>
                          {`${project.projectName}: ${formatINR(project.grandTotal)}`}
                        </title>
                      </rect>
                      {project.grandTotal > 0 && (
                        <text
                          x={slotCenter}
                          y={Math.max(15, barY - 8)}
                          textAnchor="middle"
                          className="fill-slate-800 text-[11px] font-bold tabular-nums"
                        >
                          {formatCompactINR(project.grandTotal)}
                        </text>
                      )}
                      <text
                        x={slotCenter}
                        y={padTop + plotHeight + 20}
                        textAnchor="middle"
                        className="fill-slate-800 text-[11px] font-semibold"
                      >
                        {truncateLabel(
                          project.projectName,
                          projects.length <= 3 ? 22 : 13
                        )}
                      </text>
                      <text
                        x={slotCenter}
                        y={padTop + plotHeight + 35}
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px]"
                      >
                        {truncateLabel(project.buildingType, 16)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="mt-3 flex min-h-[48px] items-center rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-xs text-slate-200">
              {hoveredBar ? (
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-amber-400">
                      {hoveredBar.projectName}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {hoveredBar.customerName} &middot;{" "}
                      {formatArea(hoveredBar.builtUpArea)}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-white tabular-nums">
                    {formatINR(hoveredBar.grandTotal)}
                  </span>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Hover any bar to inspect customer, area, and exact INR
                  estimate. Click a bar or slice to open the project.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

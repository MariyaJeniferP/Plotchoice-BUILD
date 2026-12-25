import { useId } from "react";

interface BrandMarkProps {
  theme?: "light" | "dark";
  size?: "sm" | "md" | "lg";
}

const SIZE_TOKENS = {
  sm: {
    svg: 32,
    plotchoice: "text-[18px]",
    build: "text-[15.5px]",
    sub: "text-[9.5px]",
    gap: "gap-3",
  },
  md: {
    svg: 38,
    plotchoice: "text-[20.5px]",
    build: "text-[17.5px]",
    sub: "text-[10.5px]",
    gap: "gap-4",
  },
  lg: {
    svg: 42,
    plotchoice: "text-[22.5px]",
    build: "text-[19.5px]",
    sub: "text-[11px]",
    gap: "gap-4",
  },
} as const;

export function BrandMark({ theme = "light", size = "md" }: BrandMarkProps) {
  const isDark = theme === "dark";
  const tokens = SIZE_TOKENS[size];
  const uid = useId();
  const wingId = `${uid}-wing`;

  return (
    <div className={`inline-flex items-center ${tokens.gap} select-none`}>
      {/* Borderless building & blueprint symbol directly alongside the title */}
      <svg
        width={tokens.svg}
        height={tokens.svg}
        viewBox="0 0 36 36"
        fill="none"
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id={wingId}
            x1="18"
            y1="12"
            x2="29"
            y2="30"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={isDark ? "#FCD34D" : "#F59E0B"} />
            <stop offset="55%" stopColor={isDark ? "#F59E0B" : "#D97706"} />
            <stop offset="100%" stopColor={isDark ? "#D97706" : "#B45309"} />
          </linearGradient>
        </defs>

        {/* Subtle blueprint registration grid lines */}
        <path
          d="M4 8.5H32M7.5 5V32M28.5 5V32"
          stroke={isDark ? "#FCD34D" : "#94A3B8"}
          strokeOpacity={isDark ? "0.2" : "0.3"}
          strokeWidth="0.9"
        />

        {/* Primary structural tower */}
        <path
          d="M8.5 29.5V8L18 5.5V29.5H8.5Z"
          fill={isDark ? "#F8FAFC" : "#0F172A"}
        />

        {/* Architectural floor bands on primary tower */}
        <path
          d="M11.2 12H15.3M11.2 16.2H15.3M11.2 20.4H15.3M11.2 24.6H15.3"
          stroke={isDark ? "#0F172A" : "#FFFFFF"}
          strokeOpacity={isDark ? "0.32" : "0.42"}
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Secondary stepped wing in warm amber */}
        <path
          d="M19 29.5V13L27.5 16V29.5H19Z"
          fill={`url(#${wingId})`}
        />

        {/* Floor line notches on amber wing */}
        <path
          d="M21.5 19H25M21.5 23.5H25"
          stroke={isDark ? "#0F172A" : "#FFFFFF"}
          strokeOpacity={isDark ? "0.32" : "0.45"}
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Crisp foundation datum line */}
        <path
          d="M4.5 29.5H31.5"
          stroke={isDark ? "#FBBF24" : "#D97706"}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      {/* Continuous brand title + subtitle */}
      <div className="flex min-w-0 flex-col justify-center pt-1">
        <span
          className={`font-bold leading-none tracking-[-0.025em] whitespace-nowrap ${tokens.plotchoice} ${
            isDark ? "text-white" : "text-slate-900"
          }`}
        >
          Plotchoice{" "}
          <span
            className={`${tokens.build} ${
              isDark ? "text-amber-400" : "text-amber-600"
            }`}
          >
            BUILD
          </span>
        </span>
        <span
          className={`mt-1 whitespace-nowrap font-medium leading-tight tracking-[0.01em] ${tokens.sub} ${
            isDark ? "text-slate-400" : "text-slate-500"
          }`}
        >
          BOQ &amp; Cost Estimation
        </span>
      </div>
    </div>
  );
}

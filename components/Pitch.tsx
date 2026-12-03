"use client";
import type { ReactNode } from "react";

/** Top-down pitch in StatsBomb units (120 x 80), attacking left to right. */
export function Pitch({ children, view = "full", className = "" }: { children?: ReactNode; view?: "full" | "attack" | string; className?: string }) {
  const vb = view === "attack" ? "56 -3 68 86" : view === "full" ? "-3 -3 126 86" : view;
  const line = { fill: "none", stroke: "var(--pitch-line)", strokeOpacity: 0.55, strokeWidth: 0.35 } as const;
  const half = (flip: boolean) => {
    const x = (v: number) => (flip ? 120 - v : v);
    return (
      <g>
        <rect x={Math.min(x(102), x(120))} y={18} width={18} height={44} {...line} />
        <rect x={Math.min(x(114), x(120))} y={30} width={6} height={20} {...line} />
        <circle cx={x(108)} cy={40} r={0.45} fill="var(--pitch-line)" fillOpacity={0.7} />
        <path d={flip ? "M 18 32.7 A 10 10 0 0 1 18 47.3" : "M 102 32.7 A 10 10 0 0 0 102 47.3"} {...line} />
        <rect x={flip ? -2 : 120} y={36} width={2} height={8} {...line} strokeOpacity={0.9} />
      </g>
    );
  };
  return (
    <svg viewBox={vb} className={`block size-full ${className}`} role="img" aria-label="Pitch diagram" preserveAspectRatio="xMidYMid meet">
      <defs>
        <pattern id="mow" width="12" height="80" patternUnits="userSpaceOnUse">
          <rect width="6" height="80" fill="var(--pitch-a)" /><rect x="6" width="6" height="80" fill="var(--pitch-b)" />
        </pattern>
      </defs>
      <rect x={-60} y={-40} width={240} height={160} fill="var(--pitch-bg)" />
      <rect x={0} y={0} width={120} height={80} fill="url(#mow)" />
      <g>
        <rect x={0} y={0} width={120} height={80} {...line} />
        <line x1={60} y1={0} x2={60} y2={80} {...line} />
        <circle cx={60} cy={40} r={10} {...line} />
        <circle cx={60} cy={40} r={0.45} fill="var(--pitch-line)" fillOpacity={0.6} />
        {half(false)}
        {half(true)}
      </g>
      {children}
    </svg>
  );
}

export const TEAM_FILL = { home: "var(--color-home)", away: "var(--color-away)" } as const;
export const TEAM_RING = { home: "var(--color-home-ring)", away: "var(--color-away-ring)" } as const;
export const TEAM_INK = { home: "var(--color-home-ink)", away: "var(--color-away-ink)" } as const;

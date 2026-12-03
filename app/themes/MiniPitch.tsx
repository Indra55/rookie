/** A self-contained pitch drawing for the mocks, with explicit colours so each option can style its own. */
export type PitchStyle = { bg: string; a: string; b: string; line: string; lineOpacity?: number; arg: string; fra: string; gk: string; mark: string; ring: string };

const DOTS: [number, number, "ARG" | "FRA" | "GK", boolean?][] = [
  [96, 30, "ARG"], [99.6, 38, "ARG"], [101, 47, "ARG"], [94, 53, "ARG"], [104, 34, "FRA", true], [91, 42, "FRA"], [107, 50, "FRA"], [86, 27, "FRA"], [117, 40, "GK"],
];

/** `bare` draws only lines and players, so the page behind becomes the grass. `dot` scales the players. */
export function MiniPitch({ s, crop = false, labels = false, labelFont = "inherit", bare = false, dot = 1, lineWidth = 0.35, fit = "slice", players = true }: {
  s: PitchStyle; crop?: boolean; labels?: boolean; labelFont?: string; bare?: boolean; dot?: number; lineWidth?: number; fit?: "slice" | "meet"; players?: boolean;
}) {
  const line = { fill: "none", stroke: s.line, strokeOpacity: s.lineOpacity ?? 0.5, strokeWidth: lineWidth } as const;
  const vb = crop ? "58 -2 64 84" : "-2 -2 124 84";
  return (
    <svg viewBox={vb} className="block size-full" preserveAspectRatio={`xMidYMid ${fit}`} aria-hidden>
      {!bare && <rect x={-10} y={-10} width={140} height={100} fill={s.bg} />}
      {!bare && Array.from({ length: 10 }, (_, i) => <rect key={i} x={i * 12} y={0} width={6} height={80} fill={s.a} />)}
      {!bare && Array.from({ length: 10 }, (_, i) => <rect key={i} x={i * 12 + 6} y={0} width={6} height={80} fill={s.b} />)}
      <rect x={0} y={0} width={120} height={80} {...line} />
      <line x1={60} y1={0} x2={60} y2={80} {...line} />
      <circle cx={60} cy={40} r={10} {...line} />
      <rect x={102} y={18} width={18} height={44} {...line} />
      <rect x={114} y={30} width={6} height={20} {...line} />
      <rect x={0} y={18} width={18} height={44} {...line} />
      <rect x={0} y={30} width={6} height={20} {...line} />
      <path d="M 102 32.7 A 10 10 0 0 0 102 47.3" {...line} />
      <path d="M 18 32.7 A 10 10 0 0 1 18 47.3" {...line} />
      {players && <line x1={104} y1={34} x2={119} y2={38.5} stroke={s.mark} strokeWidth={0.45 * Math.max(1, dot * 0.9)} strokeDasharray="1.1 0.7" />}
      {players && DOTS.map(([x, y, t, actor], k) => (
        <g key={k}>
          <circle cx={x} cy={y} r={(actor ? 1.6 : 1.25) * dot} fill={t === "GK" ? s.gk : t === "ARG" ? s.arg : s.fra} stroke={actor ? s.mark : s.ring} strokeWidth={actor ? 0.55 : 0.2} />
          {labels && actor && <text x={x - 2.5} y={y - 2.6 * dot} fontSize={2.4} fill={s.line} fontFamily={labelFont} fontWeight={600}>Mbappé</text>}
        </g>
      ))}
    </svg>
  );
}

/** Tension through the match, as a path in a 300x40 box. */
/** Player positions as percentages of the -2..122 by -2..82 box, for layers drawn outside the SVG. */
export const DOT_PCT = DOTS.map(([x, y, t, actor]) => ({ left: ((x + 2) / 124) * 100, top: ((y + 2) / 84) * 100, team: t, actor: Boolean(actor) }));

export const HEART = "M0 34 L12 33 L22 31 L30 26 L36 31 L52 30 L64 28 L72 31 L96 30 L108 29 L118 31 L132 30 L140 24 L146 30 L156 29 L162 8 L168 22 L176 25 L190 26 L204 24 L214 18 L224 23 L238 21 L248 12 L256 20 L268 16 L280 6 L300 10";

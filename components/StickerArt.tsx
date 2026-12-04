import type { ConceptId } from "@/config/concepts";

/* Printing inks. A small fixed set, so the album reads as one print run. */
export const INK = { green: "#2f8f5b", yellow: "#f4c430", red: "#e2412f", blue: "#2f5fd0", orange: "#ff6b3d", black: "#151515" } as const;
const K = "#151515", P = "#f1efe9", Y = INK.yellow, R = INK.red, G = "#3fbf6f";

export const STICKER: Record<ConceptId, { ink: string; dark?: boolean }> = {
  goal: { ink: INK.green }, offside: { ink: INK.blue }, yellow_card: { ink: INK.black, dark: true }, red_card: { ink: INK.black, dark: true },
  penalty: { ink: INK.green }, var: { ink: INK.orange }, big_chance: { ink: INK.yellow }, save: { ink: INK.orange },
  advantage: { ink: INK.green }, free_kick: { ink: INK.blue }, handball: { ink: INK.yellow }, substitution: { ink: INK.black, dark: true },
  added_time: { ink: INK.orange }, extra_time: { ink: INK.blue }, shootout: { ink: INK.red },
};

const ball = (x: number, y: number, r: number) => (
  <g><circle cx={x} cy={y} r={r} fill={P} stroke={K} strokeWidth={1.6} /><path d={`M${x} ${y - r * 0.42} l${r * 0.4} ${r * 0.29} l-${r * 0.15} ${r * 0.47} h-${r * 0.5} l-${r * 0.15} -${r * 0.47}z`} fill={K} /></g>
);

/** Flat pictograms on a 64 x 48 grid: black outlines, paper whites, one accent. */
export function StickerArt({ id, className }: { id: ConceptId; className?: string }) {
  const art: Record<ConceptId, React.ReactNode> = {
    goal: <>
      <g stroke={P} strokeOpacity={0.5} strokeWidth={0.9}>{[20, 26, 32, 38, 44].map((x) => <path key={x} d={`M${x} 12V38`} />)}{[18, 24, 30].map((y) => <path key={y} d={`M14 ${y}H50`} />)}</g>
      <path d="M14 38V12H50V38M7 38H57" stroke={P} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {ball(40, 31, 5.5)}
    </>,
    offside: <>
      <path d="M6 42H58" stroke={P} strokeWidth={1.6} strokeDasharray="3 3" />
      <path d="M22 43V7" stroke={P} strokeWidth={2.6} strokeLinecap="round" />
      <rect x={22} y={7} width={24} height={16} fill={Y} stroke={K} strokeWidth={1.6} />
      <path d="M22 7h12v8H22zM34 15h12v8H34z" fill={R} />
      <rect x={22} y={7} width={24} height={16} fill="none" stroke={K} strokeWidth={1.6} />
    </>,
    yellow_card: <>
      <path d="M14 12l-4-3M16 8l-1-5M20 9l2-4" stroke={P} strokeWidth={1.8} strokeLinecap="round" />
      <rect x={23} y={9} width={19} height={27} rx={2.5} fill={Y} stroke={P} strokeWidth={1.2} transform="rotate(-10 32 22)" />
    </>,
    red_card: <>
      <path d="M50 12l4-3M48 8l1-5M44 9l-2-4" stroke={P} strokeWidth={1.8} strokeLinecap="round" />
      <rect x={22} y={9} width={19} height={27} rx={2.5} fill={R} stroke={P} strokeWidth={1.2} transform="rotate(9 32 22)" />
    </>,
    penalty: <>
      <path d="M5 8H59M15 8V30H49V8M25 8V15H39V8M25 30A9 9 0 0 0 39 30" stroke={P} strokeWidth={2.2} fill="none" strokeLinejoin="round" />
      {ball(32, 22, 4.5)}
    </>,
    var: <>
      <rect x={7} y={5} width={50} height={36} rx={4} fill="none" stroke={K} strokeWidth={1.8} strokeDasharray="3.5 3" />
      <rect x={15} y={11} width={34} height={22} rx={2.5} fill={K} />
      <path d="M29 17L38 22L29 27Z" fill={INK.orange} />
      <path d="M32 33V38M27 38H37" stroke={K} strokeWidth={2.4} strokeLinecap="round" />
    </>,
    big_chance: <>
      <text x={8} y={17} fontFamily="ui-monospace, monospace" fontWeight={800} fontSize={11} fill={K}>xG</text>
      <rect x={43} y={8} width={14} height={11} fill="none" stroke={K} strokeWidth={2} />
      <path d="M46 8v11M50 8v11M54 8v11M43 13.5h14" stroke={K} strokeWidth={0.8} />
      <path d="M18 34Q28 14 45 15" stroke={K} strokeWidth={2} strokeDasharray="2 3.4" fill="none" strokeLinecap="round" />
      {ball(14, 37, 4.5)}
      <text x={28} y={44} fontFamily="ui-monospace, monospace" fontWeight={700} fontSize={7} fill={K}>0.10</text>
    </>,
    save: <>
      <path d="M50 8l6-4M52 15h7M50 22l6 4" stroke={K} strokeWidth={2} strokeLinecap="round" />
      {ball(44, 15, 5.5)}
      <g fill={P} stroke={K} strokeWidth={1.6}>
        <rect x={15.5} y={10} width={5} height={15} rx={2.5} /><rect x={20.5} y={7} width={5} height={18} rx={2.5} />
        <rect x={25.5} y={8} width={5} height={17} rx={2.5} /><rect x={30.5} y={11} width={5} height={14} rx={2.5} />
        <rect x={8} y={24} width={6} height={13} rx={3} transform="rotate(-35 11 30)" />
        <rect x={14} y={20} width={23} height={20} rx={6} />
      </g>
      <path d="M17 34h18" stroke={K} strokeWidth={1.6} />
    </>,
    advantage: <>
      <path d="M8 22H46M38 13L49 22L38 31" stroke={P} strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 13H24M8 31H24" stroke={P} strokeWidth={2} strokeLinecap="round" strokeOpacity={0.6} />
      <text x={32} y={43} textAnchor="middle" fontFamily="ui-monospace, monospace" fontWeight={800} fontSize={7} letterSpacing={1} fill={P}>PLAY ON</text>
    </>,
    free_kick: <>
      <path d="M15 36Q20 4 54 11" stroke={Y} strokeWidth={2.2} strokeDasharray="2 3.4" fill="none" strokeLinecap="round" />
      <g fill={P} stroke={K} strokeWidth={1.3}>
        {[30, 37, 44].map((x) => <g key={x}><rect x={x - 3} y={18} width={6} height={16} rx={2.2} /><circle cx={x} cy={14.5} r={2.8} /></g>)}
      </g>
      {ball(12, 39, 4)}
    </>,
    handball: <>
      <g fill={P} stroke={K} strokeWidth={1.6}>
        <rect x={19} y={8} width={5} height={17} rx={2.5} /><rect x={24} y={5} width={5} height={20} rx={2.5} />
        <rect x={29} y={6} width={5} height={19} rx={2.5} /><rect x={34} y={9} width={5} height={16} rx={2.5} />
        <rect x={11} y={21} width={6} height={14} rx={3} transform="rotate(-40 14 28)" />
        <rect x={18} y={19} width={22} height={22} rx={7} />
      </g>
      {ball(46, 33, 6.5)}
    </>,
    substitution: <>
      <rect x={11} y={8} width={42} height={28} rx={3} fill="#262626" stroke={P} strokeWidth={1.4} />
      <path d="M22 31V14M16 20L22 14L28 20" stroke={G} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M42 14V31M36 25L42 31L48 25" stroke={R} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 36V44" stroke={P} strokeWidth={2.4} strokeLinecap="round" />
    </>,
    added_time: <>
      <rect x={13} y={7} width={38} height={26} rx={3} fill={K} />
      <text x={32} y={27} textAnchor="middle" fontFamily="ui-monospace, monospace" fontWeight={800} fontSize={17} fill={G}>+4</text>
      <path d="M32 33V44" stroke={K} strokeWidth={3} strokeLinecap="round" />
    </>,
    extra_time: <>
      <rect x={28.5} y={3} width={7} height={4} rx={1} fill={K} />
      <circle cx={32} cy={25} r={15} fill={P} stroke={K} strokeWidth={1.8} />
      <path d="M32 25V10A15 15 0 0 1 32 40Z" fill={Y} />
      <circle cx={32} cy={25} r={15} fill="none" stroke={K} strokeWidth={1.8} />
      <path d="M32 25V13" stroke={K} strokeWidth={2.2} strokeLinecap="round" />
      <circle cx={32} cy={25} r={1.8} fill={K} />
    </>,
    shootout: <>
      <g stroke={P} strokeOpacity={0.5} strokeWidth={0.9}>{[20, 28, 36, 44].map((x) => <path key={x} d={`M${x} 7V22`} />)}<path d="M12 14.5H52" /></g>
      <path d="M12 23V7H52V23" stroke={P} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {[12, 22, 32, 42, 52].map((x, i) => i === 2
        ? <g key={x}><circle cx={x} cy={36} r={4} fill="none" stroke={P} strokeWidth={1.8} /><path d={`M${x - 2} 34l4 4m0-4l-4 4`} stroke={P} strokeWidth={1.6} strokeLinecap="round" /></g>
        : <circle key={x} cx={x} cy={36} r={4} fill={P} stroke={K} strokeWidth={1.2} />)}
    </>,
  };
  return <svg viewBox="0 0 64 48" className={className} aria-hidden>{art[id]}</svg>;
}

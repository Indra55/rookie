"use client";
import { AnimatePresence, motion } from "motion/react";
import { MOOD_LABEL, whyTemplate, type Mood, type MoodId } from "@/lib/mood";
import { useAiText } from "@/lib/useLine";
import { useTr } from "@/lib/voice";
import { useMatch } from "@/lib/useMatch";
import type { Prefs } from "@/lib/types";
import { DotMeter, HT, Spot } from "./Halftone";

const PAPER = "#f1efe9", ARG = "var(--color-home)", FRA = "var(--color-away)", HEAT = "#ff6b3d", GREY = "#8e8d87";

/** Each mood is a halftone picture: where the light sits, how much of it, and what colour the dots take. */
const PICTURE: Record<MoodId, { tint: string; spots: [x: number, y: number, size: number, opacity?: number][] }> = {
  calm: { tint: PAPER, spots: [[50, 52, 72, 0.7]] },
  nervous: { tint: `linear-gradient(180deg, ${PAPER}, ${GREY})`, spots: [[28, 32, 38, 0.85], [70, 45, 32, 0.75], [42, 74, 34, 0.8]] },
  buzzing: { tint: `linear-gradient(160deg, ${ARG}, ${PAPER})`, spots: [[38, 42, 75], [72, 68, 55, 0.85]] },
  euphoric: { tint: `linear-gradient(160deg, ${ARG}, ${PAPER})`, spots: [[50, 50, 150]] },
  furious: { tint: `linear-gradient(180deg, ${HEAT}, ${PAPER})`, spots: [[25, 30, 45], [75, 35, 45], [50, 75, 55]] },
  gutted: { tint: `linear-gradient(180deg, ${GREY}, ${FRA})`, spots: [[50, 95, 110]] },
  tense: { tint: `linear-gradient(180deg, ${PAPER}, ${HEAT})`, spots: [[20, 50, 40], [50, 50, 40], [80, 50, 40]] },
};

export function MoodPicture({ mood, className = "", cell = 7 }: { mood: MoodId; className?: string; cell?: number }) {
  const p = PICTURE[mood];
  return (
    <HT cell={cell} blur={7} tint={p.tint} className={className}>
      {p.spots.map(([x, y, s, o], i) => <Spot key={i} x={x} y={y} size={s} opacity={o} />)}
    </HT>
  );
}

export function RoomMeter({ mood, prefs, compact }: { mood: Mood; prefs: Prefs; compact?: boolean }) {
  const mx = useMatch();
  const fallback = whyTemplate(mx, mood.cause, prefs.team, prefs.lang);
  const { text: why } = useAiText("/api/room", mood.cause ? { bundleId: mx.id, momentId: mood.cause.id, team: prefs.team, lang: prefs.lang } : null, fallback, "why");
  const level = Math.max(1, Math.round(mood.intensity * 10));
  const text = useTr(why, prefs.tongue), label = useTr(MOOD_LABEL[mood.mood][prefs.lang], prefs.tongue);
  return (
    <section aria-label="Room meter" className="flex gap-3.5">
      <div className={`relative shrink-0 overflow-hidden rounded-lg bg-black ${compact ? "size-16" : "size-[88px]"}`}>
        <AnimatePresence initial={false}>
          <motion.div key={mood.mood} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
            <MoodPicture mood={mood.mood} className="absolute inset-0" cell={compact ? 5 : 6} />
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="label">{prefs.lang === "hi" ? "Room ka mood" : "The room feels"}</p>
          <DotMeter n={level} />
        </div>
        <motion.p key={mood.mood} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          className={`display font-extrabold leading-none ${compact ? "text-[34px]" : "text-[44px]"}`}>
          {label}
        </motion.p>
        <p className="serif mt-1.5 text-[15.5px] leading-snug text-chalk/90">{text}</p>
      </div>
    </section>
  );
}

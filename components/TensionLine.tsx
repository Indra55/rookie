"use client";
import { useState } from "react";
import { PERIOD_START } from "@/lib/clock";
import { useMatch } from "@/lib/useMatch";
import { headline } from "@/lib/moments";
import type { Lang, Moment } from "@/lib/types";

const BREAK_LABEL: Record<number, string> = { 2: "HT", 3: "FT", 4: "ET", 5: "Pens" };
const MARKED = new Set<Moment["type"]>(["goal", "penalty_kick", "penalty_awarded", "card", "offside", "big_save", "big_chance", "shootout_kick", "var_check"]);

/** How tense the match has been: one column of dots per minute, taller when it was tighter. */
export function TensionLine({ matchT, lang, onPick }: { matchT: number; lang: Lang; onPick: (m: Moment) => void }) {
  const mx = useMatch();
  const [hover, setHover] = useState<Moment | null>(null);
  const TOTAL = mx.totalT, TENSION = mx.b.series.tension;
  const pct = (t: number) => `${(Math.min(t, TOTAL) / TOTAL) * 100}%`;
  // a break line where each later period starts, if the match got there
  const BREAKS = [2, 3, 4, 5].map((p) => ({ t: mx.toMatchT(p, PERIOD_START[p]), label: BREAK_LABEL[p] })).filter((b) => b.t < TOTAL);
  const marks = mx.moments.filter((m) => m.importance >= 2 && MARKED.has(m.type));
  const upTo = matchT / 60;
  return (
    <div className="relative">
      <div className="mb-2 flex items-baseline justify-between">
        <p className="label">{lang === "hi" ? "Match ki dhadkan" : "How tense it's been"}</p>
        <p className="label normal-case tracking-normal">{lang === "hi" ? "Marker dabao, wahin pahuncho" : "Tap a marker to jump there"}</p>
      </div>
      <div className="relative">
        <div className="flex h-16 items-end gap-[1.5px]" role="img" aria-label="Tension through the match">
          {TENSION.map((v, i) => (
            <span key={i} className="flex flex-1 flex-col-reverse gap-[1.5px]">
              {Array.from({ length: 1 + Math.round(v * 9) }, (_, k) => (
                <i key={k} className={`block aspect-square rounded-full ${i + 1 <= upTo ? "bg-chalk" : "bg-white/15"}`} />
              ))}
            </span>
          ))}
        </div>
        {BREAKS.map((b) => (
          <span key={b.label} className="pointer-events-none absolute -top-0.5 bottom-0 border-l border-dashed border-white/20" style={{ left: pct(b.t) }}>
            <span className="label absolute left-1 top-0 text-[9px]">{b.label}</span>
          </span>
        ))}
        <span className="pointer-events-none absolute -bottom-1 -top-1 w-px bg-heat" style={{ left: pct(matchT) }} />
      </div>
      <div className="relative mt-1 h-5">
        {marks.map((m) => (
          <button key={m.id} onClick={() => onPick(m)} onMouseEnter={() => setHover(m)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(m)} onBlur={() => setHover(null)}
            aria-label={`${mx.minuteOf(m)} ${headline(mx, m, lang)}`}
            className="absolute top-0 grid size-5 -translate-x-1/2 place-items-center" style={{ left: pct(m.matchT) }}>
            <i className={`block rounded-full ${m.importance === 3 ? "size-2.5" : "size-[7px]"} ${m.team === "home" ? "bg-home" : m.team === "away" ? "bg-away" : "bg-mist"} ${m.matchT <= matchT ? "" : "opacity-35"} ${m.videoT == null ? "ring-1 ring-white/40 !bg-transparent" : ""}`} />
          </button>
        ))}
      </div>
      {hover && (
        <div className="pointer-events-none absolute bottom-full z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md border hair bg-black px-2.5 py-1.5 text-xs"
          style={{ left: pct(hover.matchT) }}>
          <b className="font-mono">{mx.minuteOf(hover)}</b> {headline(mx, hover, lang)}
          {hover.videoT == null && <span className="text-mist"> · {lang === "hi" ? "clip mein nahi" : "not in the clip"}</span>}
        </div>
      )}
    </div>
  );
}

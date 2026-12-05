"use client";
import { useRef, useState } from "react";
import { PERIOD_START, periodAt } from "@/lib/clock";
import { useMatch } from "@/lib/useMatch";
import { headline } from "@/lib/moments";
import type { Lang, Moment } from "@/lib/types";

const BREAK_LABEL: Record<number, string> = { 2: "HT", 3: "FT", 4: "ET", 5: "Pens" };
const MARKED = new Set<Moment["type"]>(["goal", "penalty_kick", "penalty_awarded", "card", "offside", "big_save", "big_chance", "shootout_kick", "var_check"]);
const MIN_COLS = 84;

/** Smoothly upsample short tension series (e.g. no-clock 10-min highlights) so the dot matrix stays dense and crisp. */
function sampleTension(series: number[]): number[] {
  if (series.length === 0) return Array(MIN_COLS).fill(0.2);
  if (series.length >= MIN_COLS) return series;
  if (series.length === 1) return Array(MIN_COLS).fill(series[0]);
  return Array.from({ length: MIN_COLS }, (_, i) => {
    const pos = (i / (MIN_COLS - 1)) * (series.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(series.length - 1, lo + 1);
    const t = pos - lo;
    return series[lo] * (1 - t) + series[hi] * t;
  });
}

/**
 * How tense the match has been: one column of dots per minute, taller when it was tighter.
 * Drag along it to scrub the video; near a marker the scrubber snaps to that moment.
 */
export function TensionLine({ matchT, lang, onPick, onScrub }: { matchT: number; lang: Lang; onPick: (m: Moment) => void; onScrub?: (t: number) => void }) {
  const mx = useMatch();
  const hi = lang === "hi";
  const [hover, setHover] = useState<Moment | null>(null);
  const [scrub, setScrub] = useState<{ t: number; snap: Moment | null } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const lastSeek = useRef(0);
  const TOTAL = mx.totalT, TENSION = sampleTension(mx.b.series.tension);
  const pct = (t: number) => `${(Math.min(t, TOTAL) / TOTAL) * 100}%`;
  const BREAKS = [2, 3, 4, 5]
    .map((p) => ({ p, t: mx.toMatchT(p, PERIOD_START[p]), label: BREAK_LABEL[p] }))
    .filter((b) => b.t < TOTAL && (b.p === 2 || b.t <= matchT));
  const marks = mx.moments.filter((m) => m.importance >= 2 && MARKED.has(m.type) && m.matchT <= matchT);
  const at = scrub?.t ?? matchT;
  const progress = TOTAL > 0 ? Math.min(1, Math.max(0, at / TOTAL)) : 0;
  const minute = (t: number) => { const p = periodAt(mx, t); return mx.minute(p, t - mx.off(p)) || `${Math.round((t / TOTAL) * 100)}%`; };

  // x on the line -> match second, snapped to a marked moment within ~10 px
  const read = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const near = marks.reduce<{ m: Moment | null; d: number }>((b, m) => { const d = Math.abs((m.matchT / TOTAL) * r.width - f * r.width); return d < b.d ? { m, d } : b; }, { m: null, d: 10 });
    return { t: near.m ? near.m.matchT : f * TOTAL, snap: near.m };
  };
  const finish = (s: { t: number; snap: Moment | null }) => { if (s.snap) onPick(s.snap); else onScrub?.(s.t); };

  return (
    <div className="relative select-none">
      <div className="mb-2 flex items-baseline justify-between">
        <p className="label">{hi ? "Match ki dhadkan" : "How tense it's been"}</p>
        <p className="label normal-case tracking-normal">{hi ? "Line pe slide karo, ya marker dabao" : "Slide along it to scrub, or tap a marker"}</p>
      </div>
      <div ref={box} className="relative cursor-ew-resize touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-chalk"
        role="slider" tabIndex={0} aria-label={hi ? "Match mein kahin bhi jao" : "Scrub through the match"} aria-valuemin={0} aria-valuemax={Math.round(TOTAL / 60)} aria-valuenow={Math.round(at / 60)} aria-valuetext={minute(at)}
        onPointerDown={(e) => { box.current!.setPointerCapture(e.pointerId); const s = read(e.clientX); setScrub(s); }}
        onPointerMove={(e) => {
          if (!scrub) return;
          const s = read(e.clientX); setScrub(s);
          // let the video follow, a few times a second, while dragging
          const now = performance.now();
          if (now - lastSeek.current > 350) { lastSeek.current = now; onScrub?.(s.t); }
        }}
        onPointerUp={(e) => { if (!scrub) return; const s = read(e.clientX); setScrub(null); finish(s); }}
        onPointerCancel={() => setScrub(null)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 300 : 60;
          const t = e.key === "ArrowRight" ? matchT + step : e.key === "ArrowLeft" ? matchT - step : e.key === "Home" ? 0 : e.key === "End" ? TOTAL : null;
          if (t == null) return;
          e.preventDefault(); onScrub?.(Math.min(TOTAL, Math.max(0, t)));
        }}>
        <div className="flex h-16 items-end gap-[1.5px] overflow-hidden" aria-hidden>
          {TENSION.map((v, i) => {
            const seen = (i + 0.5) / TENSION.length <= progress;
            const dots = seen ? 1 + Math.round(Math.min(1, Math.max(0, v)) * 9) : 1;
            return (
              <span key={i} className="flex min-w-0 flex-1 flex-col-reverse items-center gap-[1.5px]">
                {Array.from({ length: dots }, (_, k) => (
                  <i key={k} className={`block aspect-square w-full max-w-[4.5px] max-h-[4.5px] rounded-full transition-colors duration-100 ${seen ? (scrub ? "bg-chalk/80" : "bg-chalk") : "bg-white/15"}`} />
                ))}
              </span>
            );
          })}
        </div>
        {BREAKS.map((b) => (
          <span key={b.label} className="pointer-events-none absolute -top-0.5 bottom-0 border-l border-dashed border-white/20" style={{ left: pct(b.t) }}>
            <span className="label absolute left-1 top-0 text-[9px]">{b.label}</span>
          </span>
        ))}
        <span className="pointer-events-none absolute -bottom-1 -top-1 w-px bg-heat" style={{ left: pct(matchT) }} />
        {scrub && (
          <>
            <span className="pointer-events-none absolute -bottom-6 -top-2 w-0.5 -translate-x-1/2 rounded-full bg-chalk" style={{ left: pct(scrub.t) }} />
            <div className="pointer-events-none absolute bottom-full z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/25 bg-black px-2.5 py-1.5 text-xs"
              style={{ left: `clamp(60px, ${pct(scrub.t)}, calc(100% - 60px))` }}>
              <b className="font-mono">{scrub.snap ? mx.minuteOf(scrub.snap) : minute(scrub.t)}</b>{" "}
              {scrub.snap ? headline(mx, scrub.snap, lang) : <span className="text-mist">{hi ? "chhodo toh wahan" : "let go to jump here"}</span>}
              {scrub.snap?.videoT == null && scrub.snap && <span className="text-mist"> · {hi ? "clip mein nahi" : "not in the clip"}</span>}
            </div>
          </>
        )}
      </div>
      <div className="relative mt-1 h-5">
        {marks.map((m) => (
          <button key={m.id} onClick={() => onPick(m)} onMouseEnter={() => setHover(m)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(m)} onBlur={() => setHover(null)}
            aria-label={`${mx.minuteOf(m)} ${headline(mx, m, lang)}`}
            className="absolute top-0 grid size-5 -translate-x-1/2 place-items-center" style={{ left: pct(m.matchT) }}>
            <i className={`block rounded-full ${scrub?.snap?.id === m.id ? "scale-150" : ""} transition-transform ${m.importance === 3 ? "size-2.5" : "size-[7px]"} ${m.team === "home" ? "bg-home" : m.team === "away" ? "bg-away" : "bg-mist"} ${m.matchT <= at ? "" : "opacity-35"} ${m.videoT == null ? "ring-1 ring-white/40 !bg-transparent" : ""}`} />
          </button>
        ))}
      </div>
      {hover && !scrub && (
        <div className="pointer-events-none absolute bottom-full z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md border hair bg-black px-2.5 py-1.5 text-xs"
          style={{ left: `clamp(60px, ${pct(hover.matchT)}, calc(100% - 60px))` }}>
          <b className="font-mono">{mx.minuteOf(hover)}</b> {headline(mx, hover, lang)}
          {hover.videoT == null && <span className="text-mist"> · {hi ? "clip mein nahi" : "not in the clip"}</span>}
        </div>
      )}
    </div>
  );
}

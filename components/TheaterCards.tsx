"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cardLine, explainable, headline } from "@/lib/moments";
import { useMatch } from "@/lib/useMatch";
import type { Lang, Level, Moment } from "@/lib/types";

const SHOW_MS = 7000;
const MAX = 2;

/**
 * Theater mode pushes the moments rail below the fold, so new moments pop up over the
 * corner of the video as small cards instead: one headline, one short line, then gone.
 */
export function TheaterCards({ latest, videoT, lang, level, onExplain }: {
  latest: Moment | null; videoT: number; lang: Lang; level: Level; onExplain: (m: Moment) => void;
}) {
  const mx = useMatch();
  const [cards, setCards] = useState<Moment[]>([]);
  const seen = useRef(new Set<string>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    // only moments that just happened: not stale ones found after a seek or on switching modes
    if (!latest || latest.videoT == null || seen.current.has(latest.id)) return;
    if (videoT - latest.videoT > 8) return;
    seen.current.add(latest.id);
    setCards((c) => [latest, ...c].slice(0, MAX));
    timers.current.set(latest.id, setTimeout(() => setCards((c) => c.filter((x) => x.id !== latest.id)), SHOW_MS));
  }, [latest, videoT]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const close = (id: string) => { clearTimeout(timers.current.get(id)); setCards((c) => c.filter((x) => x.id !== id)); };

  return (
    <div className="pointer-events-none absolute right-3 top-3 z-10 flex w-[290px] flex-col gap-2">
      <AnimatePresence initial={false}>
        {cards.map((m) => (
          <motion.div key={m.id} layout initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }}
            className="pointer-events-auto rounded-xl border border-white/15 bg-black/80 p-3 backdrop-blur">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10px] tabular text-mist">{m.minute}&apos;</span>
              {m.team && <i className={`size-2 shrink-0 rounded-full ${m.team === "home" ? "bg-home" : "bg-away"}`} />}
              <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-chalk">{headline(mx, m, lang)}</p>
              <button onClick={() => close(m.id)} aria-label="Dismiss" className="-mr-1 grid size-6 shrink-0 place-items-center rounded-full text-mist hover:bg-white/10 hover:text-chalk">
                <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 2l8 8M10 2l-8 8" /></svg>
              </button>
            </div>
            <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-mist">{cardLine(mx, m, level, lang, "short")}</p>
            {explainable(m) && (
              <button onClick={() => { close(m.id); onExplain(m); }} className="mt-2 text-xs font-semibold text-chalk underline underline-offset-2 hover:text-white">
                {lang === "hi" ? "Samjhao" : "Explain it"}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

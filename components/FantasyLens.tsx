"use client";
import { AnimatePresence, motion } from "motion/react";
import { leaderboard } from "@/lib/fantasy";
import { useMatch } from "@/lib/useMatch";
import type { Lang } from "@/lib/types";

export function FantasyBoard({ matchT, lang, onPlayer, rows = 5, strip }: { matchT: number; lang: Lang; onPlayer: (id: number) => void; rows?: number; strip?: boolean }) {
  const mx = useMatch();
  const top = leaderboard(mx, matchT).slice(0, rows);
  if (!mx.b.points.length) return null;
  return (
    <section aria-label="Fantasy leaderboard" className={strip ? "flex items-center gap-2 overflow-x-auto scroll-thin" : "panel p-3"}>
      <p className={`shrink-0 label ${strip ? "" : "mb-2"}`}>
        {lang === "hi" ? "Fantasy top" : "Fantasy top"} <span className="normal-case tracking-normal text-dim">approx. Dream11 pts</span>
      </p>
      <ol className={strip ? "flex gap-2" : "space-y-1"}>
        <AnimatePresence initial={false}>
          {top.map((r, i) => (
            <motion.li layout key={r.player.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <button onClick={() => onPlayer(r.player.id)} className={`flex min-h-9 items-center gap-2 rounded-lg bg-white/[.04] px-2.5 text-sm hover:bg-white/[.08] ${strip ? "" : "w-full"}`}>
                <span className="display w-4 text-mist">{i + 1}</span>
                <span className={`size-2 rounded-full ${r.player.team === "home" ? "bg-home" : "bg-away"}`} />
                <span className="flex-1 truncate text-left">{r.player.short}</span>
                <span className="display font-bold tabular text-chalk">{r.pts}</span>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </section>
  );
}

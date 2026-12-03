"use client";
import { motion } from "motion/react";
import { CONCEPT_IDS, CONCEPTS, type ConceptId } from "@/config/concepts";
import type { Known } from "@/lib/learn";
import type { Lang } from "@/lib/types";

export function FanDex({ known, lang, onClose, inline }: { known: Partial<Record<ConceptId, Known>>; lang: Lang; onClose?: () => void; inline?: boolean }) {
  const n = CONCEPT_IDS.filter((c) => known[c]).length;
  const body = (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="label">Fan Dex</p>
          <h3 className="display text-3xl font-bold leading-none">{n} of {CONCEPT_IDS.length} <span className="text-mist">{lang === "hi" ? "seekh liye" : "learned"}</span></h3>
        </div>
        {onClose && <button onClick={onClose} className="grid size-11 place-items-center rounded-full bg-white/10" aria-label="Close">✕</button>}
      </div>
      <div className="dotbar mt-3 h-2 bg-white/15"><motion.div className="h-full bg-chalk" animate={{ width: `${(n / CONCEPT_IDS.length) * 100}%` }} /></div>
      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CONCEPT_IDS.map((c) => {
          const k = known[c];
          return (
            <motion.li key={c} layout className={`rounded-xl border p-2.5 ${k ? "border-white/30 bg-white/[.05]" : "border-white/10"}`}>
              <p className={`display text-lg font-bold leading-tight ${k ? "" : "text-dim"}`}>{k ? "✓ " : ""}{CONCEPTS[c].name}</p>
              <p className={`mt-0.5 text-xs leading-snug ${k ? "text-chalk/85" : "text-dim"}`}>{k ? CONCEPTS[c][lang] : lang === "hi" ? "Match dekhte dekhte unlock hoga" : "Unlocks as you watch"}</p>
              {k && <p className="mt-1 text-[10px] text-mist">{lang === "hi" ? "Seekha" : "Learned"} {new Date(k.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{k.count > 1 ? ` · ${k.count}x` : ""}</p>}
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
  if (inline) return body;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-3" onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label="Fan Dex" initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={(e) => e.stopPropagation()}
        className="panel scroll-thin max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-5">{body}</motion.div>
    </div>
  );
}

"use client";
import { motion } from "motion/react";
import { useEffect } from "react";
import { CONCEPT_IDS, CONCEPTS, type ConceptId } from "@/config/concepts";
import { STICKER, StickerArt } from "@/components/StickerArt";
import type { Known } from "@/lib/learn";
import type { Lang } from "@/lib/types";

// a hand-stuck look: every sticker sits a little crooked, always the same way
const TILT = [-1.6, 1.1, -0.6, 1.8, -1.2, 0.7, -1.9, 1.4, -0.4, 1.0, -1.4, 0.5, 1.7, -0.9, 1.2];

export function FanDex({ known, lang, onClose, inline }: { known: Partial<Record<ConceptId, Known>>; lang: Lang; onClose?: () => void; inline?: boolean }) {
  useEffect(() => {
    if (inline || !onClose) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [inline, onClose]);
  const n = CONCEPT_IDS.filter((c) => known[c]).length;
  const hi = lang === "hi";
  const body = (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="label">Fan Dex &middot; {hi ? "sticker album" : "sticker album"}</p>
          <h3 className="display text-3xl font-bold leading-none">{n} of {CONCEPT_IDS.length} <span className="text-mist">{hi ? "stickers mile" : "stickers"}</span></h3>
        </div>
        {onClose && <button onClick={onClose} className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/15" aria-label="Close">✕</button>}
      </div>

      {/* progress: one slot per sticker, in its ink once stuck */}
      <div className="mt-3 flex gap-1" aria-hidden>
        {CONCEPT_IDS.map((c) => (
          <span key={c} className="h-2 flex-1 rounded-[2px] transition-colors" style={{ background: known[c] ? STICKER[c].ink : "rgba(255,255,255,.1)" }} />
        ))}
      </div>

      <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
        {CONCEPT_IDS.map((c, i) => {
          const k = known[c];
          const no = String(i + 1).padStart(2, "0");
          if (!k) return (
            <li key={c} className="flex flex-col rounded-[10px] border border-dashed border-white/15 p-1.5">
              <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-md bg-white/[.03]">
                <StickerArt id={c} className="absolute inset-0 size-full opacity-[.07] grayscale" />
                <span className="display relative text-4xl font-bold text-white/15 tabular">{no}</span>
              </div>
              <div className="px-1 pb-1 pt-2">
                <p className="display text-[17px] font-bold leading-none text-mist">{CONCEPTS[c].name}</p>
                <p className="mt-1 text-[11px] leading-snug text-dim">{hi ? "Match dekhte dekhte milega" : "Unlocks as you watch"}</p>
              </div>
            </li>
          );
          const s = STICKER[c];
          return (
            <motion.li key={c} initial={{ opacity: 0, scale: 1.08, rotate: TILT[i] * 3 }} animate={{ opacity: 1, scale: 1, rotate: TILT[i] }}
              whileHover={{ rotate: 0, y: -3 }} transition={{ type: "spring", stiffness: 320, damping: 22, delay: i * 0.025 }}
              className="relative flex flex-col rounded-[10px] bg-chalk p-1.5 text-black shadow-[0_2px_0_rgba(0,0,0,.55),0_14px_24px_-14px_rgba(0,0,0,.9)]">
              <div className="relative overflow-hidden rounded-md" style={{ background: s.ink }}>
                <div className="sticker-dots absolute inset-0" />
                <span className={`absolute left-1.5 top-1 font-mono text-[10px] font-bold tabular ${s.dark ? "text-chalk/70" : "text-black/60"}`}>{no}</span>
                <StickerArt id={c} className="relative aspect-[4/3] w-full" />
              </div>
              <div className="flex flex-1 flex-col px-1 pb-1 pt-2">
                <p className="display text-[17px] font-bold leading-none">{CONCEPTS[c].name}</p>
                <p className="mt-1 text-[11px] leading-snug text-black/70">{CONCEPTS[c][lang]}</p>
                <p className="mt-auto pt-1.5 font-mono text-[9.5px] uppercase tracking-wider text-black/40">
                  {hi ? "Mila" : "Got it"} {new Date(k.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                </p>
              </div>
              {/* doubles, like a swap pile */}
              {k.count > 1 && <span className="absolute -right-2 -top-2 rotate-6 rounded-full bg-black px-1.5 py-0.5 font-mono text-[10px] font-bold text-chalk ring-2 ring-chalk tabular">×{k.count}</span>}
              {/* lifted corner */}
              <span aria-hidden className="absolute bottom-0 right-0 size-3.5 bg-turf [clip-path:polygon(100%_0,100%_100%,0_100%)]" />
              <span aria-hidden className="absolute bottom-0 right-0 size-3.5 rounded-tl-[3px] bg-[#d3cfc4] [clip-path:polygon(0_0,100%_0,0_100%)]" />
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
        className="panel scroll-thin max-h-[90dvh] w-full max-w-4xl overflow-y-auto p-5 sm:p-6">{body}</motion.div>
    </div>
  );
}

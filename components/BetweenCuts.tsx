"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { CONCEPTS } from "@/config/concepts";
import { cardLine, headline } from "@/lib/moments";
import { useMatch } from "@/lib/useMatch";
import type { Moment, Prefs } from "@/lib/types";
import { useTr } from "@/lib/voice";

const Tr = ({ text, prefs }: { text: string; prefs: Prefs }) => <>{useTr(text, prefs.tongue)}</>;

export function BetweenCuts({ moments, minutes, prefs, open: forceOpen, onClose }: { moments: Moment[]; minutes: number; prefs: Prefs; open?: boolean; onClose?: () => void }) {
  const mx = useMatch();
  const [open, setOpen] = useState(Boolean(forceOpen));
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => { if (forceOpen) setOpen(true); }, [forceOpen]);
  const hi = prefs.lang === "hi";
  const shown = open;
  const big = moments.filter((m) => m.importance >= 2).length;
  const toggle = () => {
    const next = !shown;
    setOpen(next);
    if (!next) onClose?.();
  };
  return (
    <motion.section layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl border border-dashed border-white/15 px-3 py-1">
      <button onClick={toggle} className="flex min-h-11 w-full items-center gap-3 text-left" aria-expanded={shown}>
        <span className="w-9 shrink-0 font-mono text-[11px] text-mist" aria-hidden>··</span>
        <span className="flex-1">
          <span className="block font-semibold">{hi ? `${minutes} minute skip ho gaye` : `You skipped ${minutes} minute${minutes === 1 ? "" : "s"}`}</span>
          <span className="block text-xs text-mist">{moments.length} {hi ? "cheezein hui" : moments.length === 1 ? "thing happened" : "things happened"}{big ? (hi ? `, ${big} important` : `, ${big} worth knowing`) : ""}</span>
        </span>
        <span className={`text-mist transition-transform ${shown ? "rotate-180" : ""}`} aria-hidden>⌄</span>
      </button>
      <AnimatePresence initial={false}>
        {shown && (
          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-2 space-y-1 overflow-hidden">
            {moments.map((m) => (
              <li key={m.id}>
                <button onClick={() => setPick(pick === m.id ? null : m.id)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-white/5" aria-expanded={pick === m.id}>
                  <span className="w-12 shrink-0 font-mono text-[11px] text-mist tabular">{mx.minuteOf(m)}</span>
                  <span className="flex-1"><Tr text={headline(mx, m, prefs.lang)} prefs={prefs} /></span>
                </button>
                {pick === m.id && (
                  <p className="mb-1 ml-14 mr-2 text-sm text-chalk/85">
                    <Tr text={cardLine(mx, m, prefs.level, prefs.lang, "full")} prefs={prefs} /> <span className="text-mist">{CONCEPTS[m.concept][prefs.lang]}</span>
                  </p>
                )}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

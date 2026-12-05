"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { CONCEPTS, type ConceptId } from "@/config/concepts";

/** The words commentators assume you know. Hovering (or tapping) one stops the band and says what it means. */
const WORDS: { w: string; id?: ConceptId; say?: string }[] = [
  { w: "Offside", id: "offside" },
  { w: "VAR", id: "var" },
  { w: "Extra time", id: "extra_time" },
  { w: "Penalty shootout", id: "shootout" },
  { w: "xG", id: "big_chance" },
  { w: "Added time", id: "added_time" },
  { w: "Handball", id: "handball" },
  { w: "Advantage", id: "advantage" },
  { w: "Red card", id: "red_card" },
  { w: "Free kick", id: "free_kick" },
  { w: "Big chance", say: "A shot a player would usually score from. Missing one is why the room groans." },
  { w: "Yellow card", id: "yellow_card" },
];
const meaning = (x: (typeof WORDS)[number]) => x.say ?? (x.id ? CONCEPTS[x.id].en : "");

export function Ticker() {
  const [on, setOn] = useState<string | null>(null);
  const justFocused = useRef<string | null>(null);
  const cur = WORDS.find((x) => x.w === on);
  return (
    <section aria-label="Football words, explained" className="border-y hair bg-chalk text-black" onMouseLeave={() => setOn(null)}>
      <div className="overflow-hidden py-4">
        <div className="marquee" style={{ ["--speed" as string]: "45s", animationPlayState: on ? "paused" : "running" }}>
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0 items-center" aria-hidden={k === 1}>
              {WORDS.map((x) => (
                <span key={x.w} className="flex items-center">
                  <button type="button" tabIndex={k === 1 ? -1 : 0}
                    onMouseEnter={() => setOn(x.w)}
                    onFocus={() => { justFocused.current = x.w; setOn(x.w); }}
                    onBlur={() => { justFocused.current = null; setOn(null); }}
                    onClick={() => {
                      if (justFocused.current === x.w) { justFocused.current = null; return; }
                      setOn((c) => (c === x.w ? null : x.w));
                    }}
                    aria-describedby={on === x.w ? "ticker-meaning" : undefined}
                    className={`display mx-3 rounded-full px-3 py-0.5 text-3xl font-black uppercase transition-colors sm:text-4xl ${on === x.w ? "bg-black text-chalk" : ""}`}>
                    {x.w}?
                  </button>
                  <i className="mx-3 block size-2.5 rounded-full bg-black" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {cur && (
          <motion.div key="meaning" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}
            className="overflow-hidden border-t border-black/10">
            <AnimatePresence mode="wait">
              <motion.p id="ticker-meaning" key={cur.w} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
                className="mx-auto flex max-w-7xl items-baseline gap-4 px-5 py-3.5 sm:px-8" role="status">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[.07em] text-black/55">{cur.w}</span>
                <span className="serif text-[17px] leading-snug">{meaning(cur)}</span>
              </motion.p>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

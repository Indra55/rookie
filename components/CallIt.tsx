"use client";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { stakesAt } from "@/lib/stakes";
import { stateFromMatchT } from "@/lib/state";
import { useMatch } from "@/lib/useMatch";
import type { Lang, Moment } from "@/lib/types";
import { HT } from "./Halftone";

export const callOptions = (m: Moment, lang: Lang) =>
  m.type === "var_check"
    ? [{ id: "Stands", label: lang === "hi" ? "Goal maana jaayega" : "Goal stands" }, { id: "Overturned", label: lang === "hi" ? "Cancel hoga" : "Ruled out" }]
    : [{ id: "Goal", label: "Goal" }, { id: "Saved", label: lang === "hi" ? "Save" : "Saved" }, { id: "Off T", label: lang === "hi" ? "Bahar" : "Missed" }];

// "Missed" is what a data provider says when it doesn't know if the keeper saved it or it went wide: both calls count
export const isRight = (m: Moment, pick: string) => (m.type === "var_check" ? pick === m.outcome
  : pick === m.outcome || (pick === "Off T" && ["Off T", "Post", "Wayward", "Missed"].includes(m.outcome ?? "")) || (pick === "Saved" && m.outcome === "Missed"));

const SECONDS = 5;
/** Pauses the match just before a penalty or a big decision. Auto-resumes after 5 seconds either way. */
export function CallIt({ m, lang, onPick }: { m: Moment; lang: Lang; onPick: (pick: string | null) => void }) {
  const mx = useMatch();
  const [left, setLeft] = useState(SECONDS);
  const done = useRef(false);
  const choose = (pick: string | null) => {
    if (done.current) return;
    done.current = true;
    onPick(pick);
  };
  useEffect(() => {
    const t = setInterval(() => setLeft((l) => Math.max(0, l - 0.1)), 100);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (left <= 0 && !done.current) choose(null); });
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") choose(null); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  const hi = lang === "hi";
  const q = m.type === "var_check"
    ? (hi ? "Flag upar dikha. Goal rahega?" : "Was that offside? Does the goal stand?")
    : m.type === "shootout_kick" ? shootoutQuestion()
    : (hi ? `${mx.short(m.player)} penalty lene wala hai.` : `${mx.short(m.player)} is about to take the penalty for ${mx.teamName(m.team)}.`);
  function shootoutQuestion() {
    const who = mx.short(m.player);
    const decisive = stakesAt(mx, stateFromMatchT(mx, m.matchT - 0.5)).code === "kick_to_win";
    if (!decisive) return hi ? `${who} ki kick. Score hoga?` : `${who} steps up. Will it go in?`;
    const prize = mx.info.isFinal && /world cup/i.test(mx.info.competition ?? "") ? "World Cup" : mx.info.isFinal ? "final" : "shootout";
    return hi ? `${who} ki kick. Is se ${prize} decide ho sakta hai.` : `${who} steps up. This kick could win the ${prize}.`;
  }
  const opts = callOptions(m, lang);
  const pen = m.type === "penalty_kick" || m.type === "shootout_kick";
  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Call it" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="absolute inset-0 z-40 flex flex-col justify-end overflow-hidden bg-black/95">
      {pen && (
        <HT cell={11} blur={14} tint="linear-gradient(180deg, #75aadb, #f1efe9 70%)" className="pointer-events-none absolute inset-x-0 top-0 h-[55%] sm:h-[65%]">
          <i className="ht-goalmouth" /><i className="ht-keeper" />
        </HT>
      )}
      <div className="relative bg-gradient-to-t from-black from-65% to-transparent px-3.5 pb-11 pt-6 sm:px-6 sm:pb-14 sm:pt-10">
        <p className="label text-[10px] sm:text-[11px]">Call it{m.minute ? ` · ${m.minute}'` : ""} · {hi ? "ruka hua" : "Paused"}</p>
        <p className="display mt-0.5 max-w-[24ch] text-lg font-extrabold leading-[1.02] sm:mt-1 sm:text-3xl md:text-[40px]">{q}</p>
        <div className="mt-2 grid gap-1.5 sm:mt-3 sm:gap-2" style={{ gridTemplateColumns: `repeat(${opts.length}, 1fr)` }}>
          {opts.map((o) => (
            <button key={o.id} onClick={() => choose(o.id)}
              className="display h-9 rounded-lg border border-white/25 bg-black/70 px-2.5 text-left text-base font-extrabold transition hover:border-transparent hover:bg-chalk hover:text-black sm:h-12 sm:rounded-xl sm:px-4 sm:text-xl md:h-14 md:text-2xl">
              {o.label}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2 sm:mt-3 sm:gap-3">
          <div className="dotbar h-1.5 w-16 shrink-0 bg-white/15 sm:h-2 sm:w-36"><div className="h-full bg-chalk transition-[width] duration-100 ease-linear" style={{ width: `${(Math.max(0, left) / SECONDS) * 100}%` }} /></div>
          <p className="label min-w-0 flex-1 truncate text-[10px] sm:text-[11px]">{pen ? (hi ? "Penalty 10 mein se 8 baar goal" : "Penalties go in ~8 out of 10") : (hi ? "Ref video dekh raha hai" : "The referee is checking the video")}</p>
          <button onClick={() => choose(null)} className="label shrink-0 min-h-7 px-1.5 hover:text-chalk sm:min-h-9">{hi ? "Skip" : "Skip"}</button>
        </div>
      </div>
    </motion.div>
  );
}

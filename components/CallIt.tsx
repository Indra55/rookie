"use client";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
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
  useEffect(() => {
    const t = setInterval(() => setLeft((l) => l - 0.1), 100);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (left <= 0) onPick(null); }, [left, onPick]);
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
    <motion.div role="dialog" aria-label="Call it" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="absolute inset-0 z-40 overflow-hidden bg-black">
      {pen && (
        <HT cell={11} blur={14} tint="linear-gradient(180deg, #75aadb, #f1efe9 70%)" className="absolute inset-x-0 top-0 h-[70%]">
          <i className="ht-goalmouth" /><i className="ht-keeper" />
        </HT>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black from-55% to-transparent px-4 pb-3 pt-10 sm:px-6 sm:pb-5">
        <p className="label">Call it{m.minute ? ` · ${m.minute}'` : ""} · {hi ? "ruka hua" : "Paused"}</p>
        <p className="display mt-1 max-w-[22ch] text-2xl font-extrabold leading-[.98] sm:text-[44px]">{q}</p>
        <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${opts.length}, 1fr)` }}>
          {opts.map((o) => (
            <button key={o.id} onClick={() => onPick(o.id)}
              className="display h-12 rounded-xl border border-white/25 bg-black/60 text-left text-xl font-extrabold transition hover:border-transparent hover:bg-chalk hover:text-black sm:h-14 sm:px-4 sm:text-2xl px-3">
              {o.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="dotbar h-2 w-40 bg-white/15"><div className="h-full bg-chalk transition-[width] duration-100 ease-linear" style={{ width: `${(Math.max(0, left) / SECONDS) * 100}%` }} /></div>
          <p className="label flex-1">{pen ? (hi ? "Penalty 10 mein se kareeb 8 baar goal hoti hai" : "Penalties go in about 8 times out of 10") : (hi ? "Ref video dekh raha hai" : "The referee is checking the video")}</p>
          <button onClick={() => onPick(null)} className="label min-h-9 px-1 hover:text-chalk">{hi ? "Skip" : "Skip"}</button>
        </div>
      </div>
    </motion.div>
  );
}

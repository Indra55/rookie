"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { CONCEPTS, type ConceptId } from "@/config/concepts";
import { aiDetected, cardLine, depthFor, explainable, headline, refSignal, type Depth } from "@/lib/moments";
import { useMatch } from "@/lib/useMatch";
import { lens } from "@/lib/fantasy";
import { roomCue, cueLang } from "@/lib/room";
import { speak, useTr, voiceOf } from "@/lib/voice";
import { stateFromMatchT } from "@/lib/state";
import { useAiText } from "@/lib/useLine";
import type { Lang, Moment, Prefs } from "@/lib/types";
import { Face } from "./Face";
import { RefIcon } from "./RefIcon";

/** What a person did in this moment, in two or three words. */
function roleIn(m: Moment, id: number, lang: Lang): string {
  const hi = lang === "hi";
  if (id === m.assist) return "Assist";
  if (id === m.on) return hi ? "Andar" : "Came on";
  if (id === m.fouledBy) return hi ? "Foul kiya" : "Committed foul";
  if (id !== m.player) return "";
  switch (m.type) {
    case "goal": return m.ownGoal ? "Own goal" : hi ? "Goal" : "Scored";
    case "penalty_kick": case "shootout_kick": return m.outcome === "Goal" ? (hi ? "Goal" : "Scored") : hi ? "Miss" : "Missed";
    case "card": return m.card === "yellow" ? (hi ? "Yellow" : "Booked") : hi ? "Bahar" : "Sent off";
    case "substitution": return hi ? "Bahar" : "Off";
    case "big_chance": case "big_save": return hi ? "Shot" : "Shot";
    case "offside": return "Offside";
    case "penalty_awarded": return m.fouledBy != null ? (hi ? "Foul hua" : "Fouled") : hi ? "Jeeta" : "Won it";
    case "free_kick": return hi ? "Free kick" : "Taker";
    default: return "";
  }
}

export function MomentCard({ m, prefs, known, depth, onExplain, onPlayer, onGotIt, callResult, ai = true, fresh = false }: {
  m: Moment; prefs: Prefs; known: Partial<Record<ConceptId, { count: number }>>; depth: Depth;
  onExplain: (m: Moment) => void; onPlayer: (id: number) => void; onGotIt: (c: ConceptId) => void; callResult?: { right: boolean; pick: string }; ai?: boolean;
  /** The newest card: the room cue starts open. */
  fresh?: boolean;
}) {
  const mx = useMatch();
  const { short, teamName } = mx;
  const hi = prefs.lang === "hi";
  const fallback = cardLine(mx, m, prefs.level, prefs.lang, depth);
  const { text: said } = useAiText("/api/line", depth === "headline" || !ai ? null : { bundleId: mx.id, kind: "card", momentId: m.id, depth, ...prefs, known: Object.keys(known) }, fallback);
  const text = useTr(said, prefs.tongue);
  const title = useTr(headline(mx, m, prefs.lang), prefs.tongue);
  const pts = new Map(lens(mx, m).map((p) => [p.pl, p]));
  const sig = refSignal(m);
  const big = m.importance === 3;
  const cue = roomCue(mx, m, prefs, stateFromMatchT(mx, m.matchT).score);
  const isKnown = (known[m.concept]?.count ?? 0) > 0;
  const people = [m.player, m.assist, m.on, m.fouledBy, ...pts.keys()].filter((x, i, a): x is number => x != null && a.indexOf(x) === i && mx.player(x) != null);
  const hero = big && m.player != null && mx.player(m.player) && (m.type === "goal" || m.type === "penalty_kick" || m.type === "card") ? m.player : null;
  const edge = m.team === "home" ? "before:bg-home" : m.team === "away" ? "before:bg-away" : "before:bg-white/20";

  return (
    <motion.article layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className={`relative overflow-hidden rounded-xl border hair bg-turf py-3 pl-4 pr-3.5 before:absolute before:inset-y-0 before:left-0 before:w-[3px] ${edge} ${big ? "bg-turf-2" : ""}`}>
      <div className="flex items-start gap-3">
        {hero != null && (
          <button onClick={() => onPlayer(hero)} className="-mt-1 shrink-0" aria-label={`${mx.player(hero)!.name}: open player card`}>
            <Face id={hero} size={54} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2">
            <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] font-medium text-chalk tabular">{mx.minuteOf(m) || "·"}</span>
            {m.team && <span className="label">{teamName(m.team)}</span>}
            {aiDetected(m) && <span className="label normal-case tracking-normal text-dim" title="Spotted by an AI watching the highlight. Not confirmed by match data.">· {hi ? "AI ne dekha" : "AI-detected"}</span>}
          </p>
          <h3 className={`display mt-1 leading-[1.05] ${big ? "text-[26px] font-extrabold" : "text-[19px] font-bold"}`}>{title}</h3>
        </div>
        {sig && <RefIcon kind={sig.icon} title={sig[prefs.lang]} />}
      </div>

      <p className={`serif mt-1.5 leading-snug ${depth === "headline" ? "text-[15px] text-mist" : "text-[16.5px] text-chalk/90"}`}>{text}</p>
      {sig && depth !== "headline" && <p className="mt-1 text-xs text-mist"><span className="label text-chalk">Ref signal</span> {sig[prefs.lang]}</p>}

      {people.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={hi ? "Is moment ke players" : "Players in this moment"}>
          {people.map((id) => {
            const p = pts.get(id), role = roleIn(m, id, prefs.lang);
            return (
              <li key={id}>
                <button onClick={() => onPlayer(id)} title={p ? `${p.why}: ${p.pts > 0 ? "+" : ""}${p.pts} approx. Dream11 fantasy points` : undefined}
                  className="flex min-h-11 items-end gap-2 rounded-full border hair bg-black/40 py-1 pl-1 pr-3 text-left hover:border-white/40">
                  <Face id={id} size={30} number={false} />
                  <span className="pb-0.5 leading-tight">
                    <span className="block text-[13px] font-semibold text-chalk">{short(id)} <span className="font-mono text-[10px] font-medium text-mist">#{mx.player(id)!.number || "?"}</span></span>
                    <span className="block font-mono text-[10px] uppercase tracking-[.05em] text-mist">
                      {role}{role && p ? " · " : ""}{p && <span className={p.pts >= 0 ? "text-chalk" : "text-heat"}>{p.pts > 0 ? "+" : ""}{p.pts} pts</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {callResult && (
        <p className="mt-2.5 flex items-center gap-2 text-sm">
          <i className={`block size-2 rounded-full ${callResult.right ? "bg-chalk" : "bg-heat"}`} />
          <span className="font-semibold">{callResult.right ? (hi ? "Sahi pakda!" : "You called it.") : (hi ? "Is baar nahi." : "Not this time.")}</span>
          <span className="text-mist">{hi ? "Aapne kaha" : "You said"}: {callResult.pick}</span>
        </p>
      )}

      {cue && <RoomCueBox cue={cue} prefs={prefs} open={fresh} />}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span title={CONCEPTS[m.concept][prefs.lang]} className="inline-flex min-h-7 items-center rounded-full border border-white/25 px-2.5 font-mono text-[11px] font-medium uppercase tracking-[.05em] text-chalk">
          {isKnown ? "✓ " : ""}{CONCEPTS[m.concept].name}
        </span>
        <span className="flex-1" />
        {depth === "full" && !isKnown && (
          <button onClick={() => onGotIt(m.concept)} className="h-9 rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/15">{hi ? "Samajh gaya" : "Got it"}</button>
        )}
        {explainable(m) && (
          <button onClick={() => onExplain(m)} className={`h-9 rounded-full px-4 text-sm font-semibold transition ${depth === "full" || big ? "bg-chalk text-black hover:bg-white" : "bg-white/10 hover:bg-white/15"}`}>
            {hi ? "Samjhao" : "Explain it"}
          </button>
        )}
      </div>
    </motion.article>
  );
}

/** The room's reaction and a line to say, so a new fan can join in instead of watching everyone else. */
function RoomCueBox({ cue, prefs, open: startOpen }: { cue: NonNullable<ReturnType<typeof roomCue>>; prefs: Prefs; open: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [copied, setCopied] = useState(false);
  const [playing, setPlaying] = useState(false);
  const lang = prefs.lang;
  const t = cueLang(lang);
  const react = useTr(cue.react, prefs.tongue), say = useTr(cue.say, prefs.tongue);
  const hear = () => { setPlaying(true); void speak(say, voiceOf(prefs), false).done.then(() => setPlaying(false)); };
  const tone = cue.feel === "up" ? "border-chalk/60" : cue.feel === "down" ? "border-heat/70" : "border-white/25";
  return (
    <div className="mt-3">
      <AnimatePresence initial={false} mode="wait">
        {open ? (
          <motion.div key="open" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`rounded-xl border-l-2 ${tone} bg-white/[.05] px-3 py-2.5`}>
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden className="shrink-0 text-mist"><path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3 3v-3h-.5A1.5 1.5 0 0 1 2 9.5z" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
              <p className="label">{t.title}</p>
              <button onClick={() => setOpen(false)} className="ml-auto grid size-7 place-items-center rounded-full text-mist hover:bg-white/10 hover:text-chalk" aria-label="Hide">✕</button>
            </div>
            <p className="mt-1 text-[13px] text-mist">{react}</p>
            <p className="serif mt-1.5 text-[19px] italic leading-snug text-chalk">&ldquo;{say}&rdquo;</p>
            <div className="mt-2 flex gap-1.5">
              <button onClick={hear} disabled={playing} title={lang === "hi" ? "Line ko bol ke sunao, naam kaise bolte hain samajh aayega" : "Plays the line out loud, so you know how the names sound before you say it"}
                className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${playing ? "animate-pulse bg-chalk text-black" : "bg-white/10 hover:bg-white/15"}`}>
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor" /><path d="M11.5 5.5a3.5 3.5 0 0 1 0 5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" /></svg>
                {t.hear}
              </button>
              <button onClick={() => { void navigator.clipboard?.writeText(say); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                className="h-8 rounded-full bg-white/10 px-3 text-xs font-semibold hover:bg-white/15">{copied ? (lang === "hi" ? "Copy ho gaya" : "Copied") : (lang === "hi" ? "Copy" : "Copy")}</button>
            </div>
          </motion.div>
        ) : (
          <motion.button key="closed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(true)}
            className="flex min-h-9 items-center gap-2 rounded-full border border-dashed border-white/25 px-3 text-left text-[13px] text-mist hover:border-white/50 hover:text-chalk">
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden className="shrink-0"><path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3 3v-3h-.5A1.5 1.5 0 0 1 2 9.5z" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
            {lang === "hi" ? "Room mein kya bolun?" : "What do I say to the room?"}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

export { depthFor };

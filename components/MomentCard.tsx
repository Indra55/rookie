"use client";
import { motion } from "motion/react";
import { useState } from "react";
import { CONCEPTS, type ConceptId } from "@/config/concepts";
import { aiDetected, cardLine, depthFor, explainable, headline, refSignal, sayThis, type Depth } from "@/lib/moments";
import { useMatch } from "@/lib/useMatch";
import { lens } from "@/lib/fantasy";
import { useAiText } from "@/lib/useLine";
import type { Moment, Prefs } from "@/lib/types";
import { RefIcon } from "./RefIcon";

export function MomentCard({ m, prefs, known, depth, onExplain, onPlayer, onGotIt, callResult, ai = true }: {
  m: Moment; prefs: Prefs; known: Partial<Record<ConceptId, { count: number }>>; depth: Depth;
  onExplain: (m: Moment) => void; onPlayer: (id: number) => void; onGotIt: (c: ConceptId) => void; callResult?: { right: boolean; pick: string }; ai?: boolean;
}) {
  const mx = useMatch();
  const { short, teamName } = mx;
  const hi = prefs.lang === "hi";
  const fallback = cardLine(mx, m, prefs.level, prefs.lang, depth);
  const { text } = useAiText("/api/line", depth === "headline" || !ai ? null : { bundleId: mx.id, kind: "card", momentId: m.id, depth, ...prefs, known: Object.keys(known) }, fallback);
  const pts = lens(mx, m).slice(0, 2);
  const sig = refSignal(m);
  const say = m.importance === 3 ? sayThis(mx, m, prefs.level, prefs.lang) : null;
  const big = m.importance === 3;
  const [said, setSaid] = useState(false);
  const isKnown = (known[m.concept]?.count ?? 0) > 0;
  const people = [m.player, m.assist, m.on, m.fouledBy].filter((x, i, a): x is number => x != null && a.indexOf(x) === i && mx.player(x) != null);

  return (
    <motion.article layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className="grid grid-cols-[44px_1fr] border-b hair py-4">
      <span className="pt-1 font-mono text-[11px] font-medium text-chalk tabular">{mx.minuteOf(m)}</span>
      <div className="min-w-0">
        <header className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className={`display leading-[1.05] ${big ? "text-[27px] font-extrabold" : "text-[19px] font-bold"}`}>{headline(mx, m, prefs.lang)}</h3>
            {m.team && big && <p className="label mt-1">{teamName(m.team)}</p>}
            {aiDetected(m) && <p className="label mt-1 normal-case tracking-normal text-dim" title="Spotted by an AI watching the highlight. Not confirmed by match data.">{hi ? "AI ne video mein dekha" : "AI-detected from the video"}</p>}
          </div>
          {sig && <RefIcon kind={sig.icon} title={sig[prefs.lang]} />}
        </header>

        <p className={`serif mt-1.5 leading-snug ${depth === "headline" ? "text-[15px] text-mist" : "text-[16.5px] text-chalk/90"}`}>{text}</p>
        {sig && depth !== "headline" && <p className="mt-1.5 text-xs text-mist"><span className="label text-chalk">Ref signal</span> {sig[prefs.lang]}</p>}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Chip tone="concept" title={CONCEPTS[m.concept][prefs.lang]}>{isKnown ? "✓ " : ""}{CONCEPTS[m.concept].name}</Chip>
          {pts.map((p) => (
            <Chip key={p.pl} tone={p.pts >= 0 ? "pts" : "neg"} title={`${p.why} · approx. Dream11 points`}>
              {p.pts > 0 ? "+" : ""}{p.pts} {short(p.pl)}
            </Chip>
          ))}
          {people.map((id) => (
            <button key={id} onClick={() => onPlayer(id)} className="min-h-7 rounded-full border hair px-2.5 text-xs text-chalk/90 hover:border-white/40">
              {short(id)}
            </button>
          ))}
        </div>

        {callResult && (
          <p className="mt-2.5 flex items-center gap-2 text-sm">
            <i className={`block size-2 rounded-full ${callResult.right ? "bg-chalk" : "bg-heat"}`} />
            <span className="font-semibold">{callResult.right ? (hi ? "Sahi pakda!" : "You called it.") : (hi ? "Is baar nahi." : "Not this time.")}</span>
            <span className="text-mist">{hi ? "Aapne kaha" : "You said"}: {callResult.pick}</span>
          </p>
        )}

        {say && (
          <button onClick={() => setSaid(!said)} className="serif mt-2 block text-left text-[15px] text-mist underline decoration-white/20 underline-offset-4 hover:text-chalk">
            {said ? <span className="italic text-chalk no-underline">&ldquo;{say}&rdquo;</span> : <>{hi ? "Room mein kya bolun?" : "Want something to say to the room?"}</>}
          </button>
        )}

        {(explainable(m) || (depth === "full" && !isKnown)) && (
          <div className="mt-3 flex gap-2">
            {explainable(m) && (
              <button onClick={() => onExplain(m)} className={`h-10 rounded-full px-5 text-sm font-semibold transition ${depth === "full" || big ? "bg-chalk text-black hover:bg-white" : "bg-white/10 hover:bg-white/15"}`}>
                {hi ? "Samjhao" : "Explain it"}
              </button>
            )}
            {depth === "full" && !isKnown && (
              <button onClick={() => onGotIt(m.concept)} className="h-10 rounded-full bg-white/10 px-5 text-sm font-semibold hover:bg-white/15">
                {hi ? "Samajh gaya" : "Got it"}
              </button>
            )}
          </div>
        )}
      </div>
    </motion.article>
  );
}

export function Chip({ children, tone, title }: { children: React.ReactNode; tone: "concept" | "pts" | "neg" | "mood"; title?: string }) {
  const c = { concept: "border-white/25 text-chalk", pts: "border-transparent text-mist", neg: "border-transparent text-heat", mood: "border-white/15 text-chalk" }[tone];
  return <span title={title} className={`inline-flex min-h-7 items-center rounded-full border px-2.5 font-mono text-[11px] font-medium uppercase tracking-[.05em] ${c}`}>{children}</span>;
}
export { depthFor };

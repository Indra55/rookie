"use client";
import { motion } from "motion/react";
import { useRef, useState } from "react";
import { CONCEPTS, type ConceptId } from "@/config/concepts";
import type { Call } from "@/lib/learn";
import { finalState, recapTemplate, resultLine } from "@/lib/recap";
import { useAiText } from "@/lib/useLine";
import { useMatch } from "@/lib/useMatch";
import type { Prefs } from "@/lib/types";
import { HT } from "./Halftone";

const SCORE_TINT = "linear-gradient(120deg, var(--color-home) 0%, #f1efe9 42%, #f1efe9 58%, var(--color-away) 100%)";
// a typical fan calls penalty outcomes about as well as always saying "goal": 8 in 10 penalties go in
const TYPICAL = 0.6;

export function RecapCard({ prefs, learned, calls: allCalls, onClose }: { prefs: Prefs; learned: ConceptId[]; calls: Call[]; onClose: () => void }) {
  const mx = useMatch();
  const hi = prefs.lang === "hi";
  const ref = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);
  const FALLBACK = recapTemplate(mx, prefs.lang);
  const raw = useAiText("/api/recap", { bundleId: mx.id, ...prefs, learned, calls: allCalls.length }, "", "lines").text as unknown;
  // the route returns an array; useAiText passes it through untouched
  const lines: string[] = Array.isArray(raw) ? raw : FALLBACK;
  const fin = finalState(mx);
  const stage = mx.featured ? "World Cup final" : [mx.info.competition, mx.info.round && !/regular season/i.test(mx.info.round) ? mx.info.round : null].filter(Boolean).join(" · ");
  const fileName = mx.featured ? "rookie-final.png" : `rookie-${mx.code("home")}-${mx.code("away")}.png`.toLowerCase();
  const calls = allCalls.filter((c) => (c.bundleId ?? "featured") === mx.id);
  const right = calls.filter((c) => c.right).length;
  const rate = calls.length ? right / calls.length : 0;

  async function share() {
    if (!ref.current) return;
    setSharing(true);
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(ref.current, { width: 1080, height: 1350, pixelRatio: 1, style: { transform: "scale(1)", width: "1080px", height: "1350px" }, backgroundColor: "#000000" });
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], fileName, { type: "image/png" });
      const title = mx.featured ? "My World Cup final, explained by Rookie" : `My ${mx.teamName("home")} v ${mx.teamName("away")}, explained by Rookie`;
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title });
      else { const a = document.createElement("a"); a.href = url; a.download = fileName; a.click(); }
    } catch { /* user cancelled share */ }
    setSharing(false);
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/85 p-3" onClick={onClose}>
      <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={(e) => e.stopPropagation()} className="w-full max-w-md">
        <div ref={ref} className="relative overflow-hidden rounded-2xl border hair bg-black [container-type:inline-size]" style={{ aspectRatio: "1080 / 1350" }}>
          <HT cell={9} blur={7} tint={SCORE_TINT} className="absolute inset-x-0 top-0 h-[46%]">
            <span className="ht-digits text-[44cqw]">{fin.score.home}:{fin.score.away}</span>
          </HT>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black from-80% to-transparent px-[5.5cqw] pb-[5cqw] pt-[8cqw]">
            <p className="label">Full time{stage ? ` · ${stage}` : ""}</p>
            <p className="display mt-1 text-[7cqw] font-extrabold leading-none">{resultLine(mx, prefs.lang)}</p>
            <ol className="mt-[2.5cqw]">
              {lines.slice(0, 3).map((l, i) => (
                <li key={i} className="serif flex gap-2.5 border-t hair py-[1.2cqw] text-[3.2cqw] leading-snug"><span className="mt-0.5 font-mono text-[2.8cqw] text-mist">{i + 1}</span>{l}</li>
              ))}
            </ol>
            <div className="mt-[2.5cqw] grid grid-cols-2 gap-3">
              <div>
                <p className="display text-[10cqw] font-extrabold leading-none">{learned.length}</p>
                <p className="label mt-1">{hi ? "Aaj seekha" : "Things learned"}</p>
                <p className="mt-0.5 line-clamp-1 text-[2.8cqw] text-chalk/80">{learned.map((c) => CONCEPTS[c].name).join(", ") || (hi ? "Agli baar!" : "Next time!")}</p>
              </div>
              <div>
                <p className="display text-[10cqw] font-extrabold leading-none">{right}/{calls.length}</p>
                <p className="label mt-1">{hi ? "Sahi calls" : "Calls right"}</p>
                <p className="mt-0.5 text-[2.8cqw] text-chalk/80">
                  {calls.length ? (rate >= TYPICAL ? (hi ? "Typical fan se behtar instinct" : "Sharper than a typical fan") : (hi ? "Instinct ban raha hai" : "Your instinct is warming up")) : (hi ? "Agli baar try karo" : "Try it next time")}
                </p>
              </div>
            </div>
            <p className="mt-[3cqw] flex items-baseline gap-2"><span className="display text-[4.6cqw] font-extrabold">Rookie</span> <span className="label text-[2.4cqw]">{hi ? "Football, aasaan bhasha mein" : "Football, explained as it happens"}</span></p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <button onClick={share} disabled={sharing} className="h-12 flex-1 rounded-full bg-chalk text-base font-semibold text-black disabled:opacity-60">{sharing ? "..." : hi ? "Share karo" : "Share"}</button>
          <button onClick={onClose} className="h-12 rounded-full bg-white/10 px-6 font-semibold">{hi ? "Band karo" : "Close"}</button>
        </div>
      </motion.div>
    </div>
  );
}

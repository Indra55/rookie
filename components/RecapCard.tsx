"use client";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { CONCEPTS, CONCEPT_IDS, type ConceptId } from "@/config/concepts";
import { STICKER, StickerArt } from "@/components/StickerArt";
import type { TeamInfo } from "@/lib/bundle";
import { badgeUrl } from "@/lib/flags";
import type { Call } from "@/lib/learn";
import { finalState, recapTemplate, resultLine } from "@/lib/recap";
import { useAiText } from "@/lib/useLine";
import { useViewerName } from "@/lib/viewer";
import { useMatch } from "@/lib/useMatch";
import type { Prefs } from "@/lib/types";

// a typical fan calls penalty outcomes about as well as always saying "goal": 8 in 10 penalties go in
const TYPICAL = 0.6;
// stickers stuck on by hand: each a little crooked, always the same way
const TILT = [-2.5, 1.8, -1.2, 2.2, -1.8, 1.2];

/** A team's flag or crest, or its kit colour if it has neither. Everything on the card is sized in cqw so the PNG matches. */
function Badge({ team, side }: { team: TeamInfo; side: "home" | "away" }) {
  const [b, setB] = useState<Awaited<ReturnType<typeof badgeUrl>>>(null);
  useEffect(() => { let live = true; void badgeUrl(team).then((x) => live && setB(x)); return () => { live = false; }; }, [team]);
  if (b?.kind === "flag") return <img src={b.url} crossOrigin="anonymous" alt="" className="h-[9cqw] w-[13.5cqw] rounded-[1cqw] object-cover ring-1 ring-white/15" />;
  if (b?.kind === "crest") return <img src={b.url} crossOrigin="anonymous" alt="" className="size-[13cqw] object-contain drop-shadow-[0_1cqw_1.5cqw_rgba(0,0,0,.6)]" />;
  return <span className={`block h-[11cqw] w-[9.5cqw] rounded-b-[3cqw] rounded-t-[1cqw] ${side === "home" ? "bg-home" : "bg-away"}`} />;
}

/** One rule learned this match, as a Fan Dex sticker. */
function Sticker({ id, i }: { id: ConceptId; i: number }) {
  const s = STICKER[id];
  const no = String(CONCEPT_IDS.indexOf(id) + 1).padStart(2, "0");
  return (
    <motion.div
      initial={{ opacity: 0, scale: 1.2, rotate: TILT[i] * 4 }}
      animate={{ opacity: 1, scale: 1, rotate: TILT[i] }}
      transition={{ type: "spring", stiffness: 360, damping: 20, delay: 0.2 + i * 0.08 }}
      className="rounded-[2cqw] bg-chalk p-[1.2cqw] text-black shadow-[0_0.6cqw_0_rgba(0,0,0,.5),0_3cqw_5cqw_-2cqw_rgba(0,0,0,.9)]"
    >
      <div className="relative overflow-hidden rounded-[1.2cqw]" style={{ background: s.ink }}>
        <div className="sticker-dots absolute inset-0" />
        <span className={`absolute left-[1.2cqw] top-[0.8cqw] font-mono text-[2.2cqw] font-bold tabular ${s.dark ? "text-chalk/70" : "text-black/60"}`}>{no}</span>
        <StickerArt id={id} className="relative aspect-[4/3] w-full" />
      </div>
      <p className="display truncate px-[0.6cqw] pb-[0.4cqw] pt-[1.4cqw] text-[3.8cqw] font-extrabold leading-none">{CONCEPTS[id].name}</p>
    </motion.div>
  );
}

export function RecapCard({ prefs, learned, calls: allCalls, onClose }: { prefs: Prefs; learned: ConceptId[]; calls: Call[]; onClose: () => void }) {
  const mx = useMatch();
  const hi = prefs.lang === "hi";
  const ref = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);
  const name = useViewerName();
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
  const who = name ? (hi ? `${name} ka matchday` : `${name}'s matchday`) : hi ? "Mera matchday" : "My matchday";
  // up to three stickers leave room for Rookie's two lines; more fill a second row instead
  const twoRows = learned.length > 3;
  const shown = learned.length > 6 ? learned.slice(0, 5) : learned.slice(0, 6);
  const more = learned.length - shown.length;

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  async function share() {
    if (!ref.current) return;
    setSharing(true);
    try {
      const { toPng } = await import("html-to-image");
      // capture the card as laid out on screen and scale it up to 1080 x 1350; resizing the clone instead
      // would keep every cqw size at its on-screen pixel value and leave the content in one corner
      const url = await toPng(ref.current, { pixelRatio: 1080 / ref.current.offsetWidth, backgroundColor: "#000000" });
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
      {/* as big as the screen allows: full width on a phone, limited by height on a laptop */}
      <motion.div role="dialog" aria-modal="true" aria-label="Match recap" initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px]" style={{ width: "min(100%, calc((100dvh - 6.5rem) * 0.8))" }}>
        <div ref={ref} className="relative overflow-hidden rounded-2xl border hair bg-black [container-type:inline-size]" style={{ aspectRatio: "1080 / 1350" }}>
          {/* padding lives on this inner layer: on the container itself, cqw would measure some outer element instead */}
          <div className="absolute inset-0 flex flex-col px-[5.5cqw] pb-[4.5cqw] pt-[5cqw]">
          {/* whose day */}
          <div className="flex shrink-0 items-center justify-between">
            <p className="label text-[2.4cqw] text-chalk!">{who}</p>
            <svg viewBox="0 0 24 24" className="size-[5cqw]" aria-hidden>
              <circle cx="12" cy="12" r="11" fill="#f1efe9" />
              <path d="M12 7.2l4.2 3-1.6 5h-5.2l-1.6-5z" fill="#000" />
              <path d="M12 7.2V2M16.2 10.2l4.6-1.8M14.6 15.2l2.8 4.2M9.4 15.2l-2.8 4.2M7.8 10.2L3.2 8.4" stroke="#000" strokeWidth="1.3" />
            </svg>
          </div>

          {/* the scoreboard */}
          <div className="relative mt-[3cqw] shrink-0 overflow-hidden rounded-[3cqw] bg-turf-2">
            <div className="flex h-[1.1cqw]" aria-hidden><i className="flex-1 bg-home" /><i className="flex-1 bg-away" /></div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-[2cqw] px-[4cqw] pt-[3.8cqw]">
              {(["home", "away"] as const).map((t, i) => (
                <div key={t} className={`flex min-w-0 flex-col items-center gap-[1.4cqw] ${i ? "order-3" : ""}`}>
                  <div className="grid h-[12cqw] place-items-center"><Badge team={mx.info[t]} side={t} /></div>
                  <p className="display text-[5cqw] font-black uppercase leading-none">{mx.code(t)}</p>
                </div>
              ))}
              <p className="display order-2 text-[19cqw] font-black leading-[.8] tabular">
                {fin.score.home}<span className="mx-[1cqw] text-white/25">–</span>{fin.score.away}
              </p>
            </div>
            <p className="display mt-[3cqw] px-[4cqw] text-center text-[5cqw] font-extrabold leading-none text-heat">{resultLine(mx, prefs.lang)}</p>
            <p className="label mt-[1.2cqw] pb-[3.4cqw] text-center text-[2.2cqw]">Full time{stage ? ` · ${stage}` : ""}</p>
          </div>

          {/* the stickers */}
          <div className="mt-[3.5cqw] flex shrink-0 items-baseline justify-between">
            {/* the condensed face narrows spaces too: without this, "STICKERS I EARNED" reads as one word */}
            <p className="display text-[4.4cqw] font-extrabold uppercase leading-none [word-spacing:.14em]">{hi ? "Aaj ke stickers" : "Stickers I earned"}</p>
            <p className="label text-[2.2cqw] tabular">{learned.length} {hi ? "naye rules" : learned.length === 1 ? "new rule" : "new rules"}</p>
          </div>
          {shown.length ? (
            <div className="mt-[2.4cqw] grid shrink-0 grid-cols-3 gap-[2.8cqw]">
              {shown.map((c, i) => <Sticker key={c} id={c} i={i} />)}
              {more > 0 && (
                <div className="grid place-items-center rounded-[2cqw] border-[0.4cqw] border-dashed border-white/20">
                  <p className="display text-[9cqw] font-black leading-none text-heat">+{more}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-[2.4cqw] grid h-[20cqw] shrink-0 place-items-center rounded-[2cqw] border-[0.4cqw] border-dashed border-white/15">
              <p className="serif text-[3.4cqw] text-mist">{hi ? "Pehle stickers agle match mein" : "Your first stickers unlock next match"}</p>
            </div>
          )}

          {/* Rookie's words, flex-1 with overflow-hidden so long AI lines never push the footer off the card */}
          {!twoRows && (
            <ol className="mt-[3cqw] min-h-0 flex-1 overflow-hidden">
              {lines.slice(0, 2).map((l, i) => (
                <li key={i} className="serif flex gap-[2cqw] border-t hair py-[1.2cqw] text-[2.85cqw] leading-snug text-chalk/90">
                  <span className="mt-[0.3cqw] shrink-0 font-mono text-[2.3cqw] text-mist">{i + 1}</span>
                  <span className="line-clamp-2">{l}</span>
                </li>
              ))}
            </ol>
          )}

          {/* calls, and the footer: shrink-0 so it is always visible on screen and in PNG exports */}
          <div className="mt-auto flex shrink-0 items-end justify-between gap-[3cqw] border-t hair pt-[2.5cqw]">
            <div className="flex items-baseline gap-[2cqw]">
              <p className="display text-[7cqw] font-black leading-none tabular">{right}/{calls.length}</p>
              <div>
                <p className="label text-[2.1cqw]">{hi ? "Sahi calls" : "Calls right"}</p>
                {/* serif, like Rookie's lines: html-to-image exports Archivo at normal width with its glyphs spread
                    apart ("Sharperthan a typical fan"); the condensed, serif and mono faces export cleanly */}
                <p className="serif whitespace-nowrap text-[2.9cqw] leading-tight text-chalk/80">
                  {calls.length ? (rate >= TYPICAL ? (hi ? "Typical fan se behtar" : "Sharper than a typical fan") : (hi ? "Instinct ban raha hai" : "Instinct warming up")) : (hi ? "Agli baar try karo" : "Try it next time")}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="display text-[4.6cqw] font-black uppercase leading-none">Rookie</p>
              <p className="label mt-[0.6cqw] text-[2cqw]">{hi ? "Football, aasaan bhasha mein" : "Football, explained as it happens"}</p>
            </div>
          </div>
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

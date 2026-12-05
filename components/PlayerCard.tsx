"use client";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Match } from "@/lib/match";
import type { TeamInfo } from "@/lib/bundle";
import { photoOf, useCutout } from "@/lib/cutout";
import { roleOf, statsAt } from "@/lib/fantasy";
import { badgeUrl } from "@/lib/flags";
import { useMatch } from "@/lib/useMatch";
import type { Tongue } from "@/lib/tongues";
import type { Lang, Moment } from "@/lib/types";

const ROLE_NAME: Record<string, Record<Lang, string>> = {
  GK: { en: "Goalkeeper", hi: "Goalkeeper" }, DEF: { en: "Defender", hi: "Defender" }, MID: { en: "Midfielder", hi: "Midfielder" }, FWD: { en: "Forward", hi: "Forward" },
};

interface Totals { games: number; goals: number; assists: number; minutes: number; yellows: number; reds: number }
interface SeasonCard {
  name: string; age: number | null; nationality: string | null; heightCm: number | null; foot: string | null; position: string | null; role: string | null; club: string | null;
  season: Totals & { label: string }; last: (Totals & { label: string; club: string | null }) | null; career: Totals & { since: number }; source: string;
}

/** The player card: one stats card, nothing else. `past` and `tongue` are accepted for the callers' sake and unused. */
export function PlayerCard({ id, matchT, lang, onClose }: { id: number; matchT: number; past?: Moment[]; lang: Lang; tongue?: Tongue; onClose: () => void }) {
  const mx = useMatch();
  const p = mx.player(id);
  const card = useSeasonCard(mx.id, id);
  const hi = lang === "hi";
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  if (!p) return null;
  const s = statsAt(mx, id, matchT), role = roleOf(p.position);
  const team = p.team === "home" ? "var(--color-home)" : "var(--color-away)";
  const gk = role === "GK";

  // the card's headline number and its row of four: career totals when the open data has him, else today
  // career totals (club football, as far back as the dataset goes), before this match
  const c = card?.career;
  const big: [string | number, string] = card && c
    ? gk ? [c.games, hi ? "Match" : "Matches"] : [c.goals, "Goals"]
    : card === null && s ? gk ? [s.saves, hi ? "Saves aaj" : "Saves today"] : [s.goals, hi ? "Goal aaj" : "Goals today"]
    : card === undefined ? ["–", ""] : [p.number || "?", "Shirt"];
  const row: [string, string | number][] | null = card
    ? gk
      ? [[hi ? "Minute" : "Minutes", card.career.minutes], ["Assists", card.career.assists], [hi ? "Card" : "Cards", card.career.yellows + card.career.reds], [hi ? "Umar" : "Age", card.age ?? "–"]]
      : [[hi ? "Match" : "Matches", card.career.games], ["Assists", card.career.assists], [hi ? "Har G+A" : "Mins/G+A", card.career.goals + card.career.assists ? Math.round(card.career.minutes / (card.career.goals + card.career.assists)) : "–"], [hi ? "Umar" : "Age", card.age ?? "–"]]
    : card === null && s
      ? gk ? [["Passes", `${s.passesOk}/${s.passes}`], ["Tackles", s.tackles], ["Int.", s.interceptions], ["Shirt", p.number || "?"]]
        : [["On target", `${s.onTarget}/${s.shots}`], ["Chances", s.chances], ["Passes", `${s.passesOk}/${s.passes}`], ["Tackles", s.tackles + s.interceptions]]
      : null;
  // the dataset starts in 2015: a player already 19 by then had games before it, so say where the count starts
  const matchYear = Number(mx.info.date?.slice(0, 4)) || new Date().getFullYear();
  const partial = card && (card.age == null || card.age - (matchYear - card.career.since) > 18) ? (hi ? `${card.career.since} se` : `since ${card.career.since}`) : null;

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={p.name} initial={{ y: 40, opacity: 0, rotateX: 8 }} animate={{ y: 0, opacity: 1, rotateX: 0 }}
        onClick={(e) => e.stopPropagation()} className="relative w-full max-w-[420px]">
        {/* off the card, so the headline stat keeps its corner */}
        <button onClick={onClose} className="absolute -top-12 right-2 grid size-10 place-items-center rounded-full bg-black/60 text-chalk hover:bg-black" aria-label="Close">✕</button>
        <div className="overflow-hidden rounded-2xl border hair bg-turf">
        {/* the card face, laid out like a stats card: a two-tone kit stripe behind a waist-up cutout, crest and name top left,
            the headline number top right, four numbers along the foot */}
        <CardFace mx={mx} id={id} team={team} big={big} row={row} loading={card === undefined}
          position={card?.position ?? ROLE_NAME[role][lang]} since={partial} />

        </div>
      </motion.div>
    </div>
  );
}

const cards = new Map<string, SeasonCard | null>();
/** undefined while loading, null when the open dataset doesn't have the player. */
function useSeasonCard(bundleId: string, id: number): SeasonCard | null | undefined {
  const key = `${bundleId}:${id}`;
  const [got, setGot] = useState<{ key: string; card: SeasonCard | null } | null>(null);
  useEffect(() => {
    if (cards.has(key)) return;
    let live = true;
    fetch(`/api/player?bundleId=${encodeURIComponent(bundleId)}&playerId=${id}`).then((r) => (r.ok ? r.json() : { card: null })).catch(() => ({ card: null }))
      .then((j: { card: SeasonCard | null }) => { cards.set(key, j.card); if (live) setGot({ key, card: j.card }); });
    return () => { live = false; };
  }, [bundleId, id, key]);
  if (cards.has(key)) return cards.get(key);
  return got?.key === key ? got.card : undefined;
}

function CardFace({ mx, id, team, big, row, loading, position, since }: {
  mx: Match; id: number; team: string; big: [string | number, string]; row: [string, string | number][] | null; loading: boolean; position: string; since: string | null;
}) {
  const p = mx.player(id)!;
  const info = mx.b.match[p.team];
  const cutout = useBigCutout(mx.id, id);
  const head = useCutout(cutout === null ? photoOf(mx, p) : null);
  const [shown, setShown] = useState(false);
  // the kit's second colour beside its first, like the stripe down a shirt; chalk when the kit has one colour
  const second = info.kit?.colors.find((c) => c.toLowerCase() !== info.color.toLowerCase()) ?? "#f1efe9";
  // a 150 px head can't stand in front of the stripe without looking pasted on: the stripe then stops above it
  const full = cutout != null;
  return (
    <div className="relative aspect-[1/0.93] overflow-hidden border-b hair"
      style={{ background: "radial-gradient(ellipse 55% 75% at 55% 40%, #3a3a3c 0%, #222224 45%, #121213 80%, #0b0b0c 100%)" }}>
      <div aria-hidden className={`absolute left-[55%] top-0 flex w-[19%] -translate-x-1/2 ${full ? "bottom-0 [mask-image:linear-gradient(to_bottom,#000_0%,#000_62%,transparent_88%)]" : "h-[26%] [mask-image:linear-gradient(to_bottom,#000_0%,#000_40%,transparent_100%)]"}`}>
        <span className="flex-1" style={{ background: second }} />
        <span className="flex-1" style={{ background: team }} />
      </div>

      {cutout ? (
        <img src={cutout} alt="" draggable={false} onLoad={() => setShown(true)}
          className={`pointer-events-none absolute bottom-[13%] left-[55%] h-[72%] w-auto max-w-none -translate-x-1/2 object-contain transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`} />
      ) : head ? (
        <img src={head} alt="" draggable={false} className="pointer-events-none absolute bottom-[22%] left-[55%] h-[150px] w-[150px] max-w-none -translate-x-1/2 object-contain [mask-image:linear-gradient(to_bottom,#000_52%,transparent_79%)]" />
      ) : cutout === null && (
        <span aria-hidden className="display pointer-events-none absolute left-[55%] top-[46%] -translate-x-1/2 -translate-y-1/2 text-[150px] font-extrabold leading-none text-white/10 tabular">{p.number || ""}</span>
      )}
      {/* fades photo and stripe together into the stats; the photo itself stays solid so the stripe never shows through it */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-b from-transparent via-black/80 to-black" />

      <div className="relative flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0 max-w-[44%]">
          <Crest team={info} side={p.team} />
          <h3 className="display mt-3 text-[24px] font-black uppercase leading-[.92] [overflow-wrap:anywhere] [text-shadow:0_1px_8px_rgba(0,0,0,.6)]" style={{ color: `color-mix(in srgb, ${team} 70%, #fff)` }}>
            {p.name.split(" ").map((w, i) => <span key={i} className="block">{w}</span>)}
          </h3>
          <p className="mt-1 text-[12px] text-mist">{position}{p.number ? ` · #${p.number}` : ""}</p>
        </div>
        <div className="text-right [text-shadow:0_1px_8px_rgba(0,0,0,.6)]">
          <p className="display text-[46px] font-black leading-[.85] tabular">{big[0]}</p>
          {big[1] && <p className="display text-[20px] font-extrabold leading-tight">{big[1]}</p>}
          {since && <p className="text-[11px] leading-tight text-mist">{since}</p>}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 px-5 pb-4">
        {loading ? (
          <div className="grid grid-cols-4 gap-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="mx-auto h-8 w-12 animate-pulse rounded bg-white/[.06]" />)}</div>
        ) : row && (
          <dl className="grid grid-cols-4 gap-2 text-center">
            {row.map(([k, v]) => (
              <div key={k}>
                <dt className="text-[12px] leading-tight text-mist">{k}</dt>
                <dd className="mt-1 text-[15px] font-semibold leading-none text-chalk tabular">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

const bigCutouts = new Map<string, string | null>();
/** The player's waist-up cutout URL: undefined while asking, null when there isn't one. */
function useBigCutout(bundleId: string, id: number): string | null | undefined {
  const key = `${bundleId}:${id}`;
  const [got, setGot] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    if (bigCutouts.has(key)) return;
    let live = true;
    fetch(`/api/cutout?bundleId=${encodeURIComponent(bundleId)}&playerId=${id}`).then((r) => (r.ok ? r.json() : { url: null })).catch(() => ({ url: null }))
      .then((j: { url: string | null }) => { bigCutouts.set(key, j.url); if (live) setGot({ key, url: j.url }); });
    return () => { live = false; };
  }, [bundleId, id, key]);
  if (bigCutouts.has(key)) return bigCutouts.get(key);
  return got?.key === key ? got.url : undefined;
}

/** A team's crest or flag, small, top left; its kit colour as a shield when it has neither. */
function Crest({ team, side }: { team: TeamInfo; side: "home" | "away" }) {
  const [b, setB] = useState<Awaited<ReturnType<typeof badgeUrl>>>(null);
  useEffect(() => { let live = true; void badgeUrl(team).then((x) => live && setB(x)); return () => { live = false; }; }, [team]);
  if (b?.kind === "flag") return <img src={b.url} alt="" className="h-6 w-9 rounded-[3px] object-cover ring-1 ring-white/15" />;
  if (b?.kind === "crest") return <img src={b.url} alt="" className="size-9 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,.6)]" />;
  return <span aria-hidden className={`block h-8 w-7 rounded-b-[10px] rounded-t-[3px] ${side === "home" ? "bg-home" : "bg-away"}`} />;
}

"use client";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { badges, roleOf, statsAt } from "@/lib/fantasy";
import { headline } from "@/lib/moments";
import { useMatch } from "@/lib/useMatch";
import type { Tongue } from "@/lib/tongues";
import { useTr } from "@/lib/voice";
import type { Lang, Moment } from "@/lib/types";
import { Face } from "./Face";
import { HT, Spot } from "./Halftone";

const ROLE_PLAIN: Record<string, { en: string; hi: string }> = {
  GK: { en: "Goalkeeper: the only one allowed to use hands, in his own box", hi: "Goalkeeper: apne box mein haath use kar sakta hai" },
  DEF: { en: "Defender: stops the other team from scoring", hi: "Defender: doosri team ko goal karne se rokta hai" },
  MID: { en: "Midfielder: links defence and attack, wins and moves the ball", hi: "Midfielder: defence aur attack ko jodta hai" },
  FWD: { en: "Forward: there to create and score goals", hi: "Forward: goal banane aur maarne ke liye" },
};

interface Totals { games: number; goals: number; assists: number; minutes: number; yellows: number; reds: number }
interface SeasonCard {
  name: string; age: number | null; nationality: string | null; heightCm: number | null; foot: string | null; position: string | null; role: string | null; club: string | null;
  season: Totals & { label: string }; last: (Totals & { label: string; club: string | null }) | null; career: Totals & { since: number }; source: string;
}

export function PlayerCard({ id, matchT, past, lang, tongue, onClose }: { id: number; matchT: number; past: Moment[]; lang: Lang; tongue?: Tongue; onClose: () => void }) {
  const mx = useMatch();
  const p = mx.player(id);
  const bio = useBio(mx.id, id, lang, mx.b.bios[String(id)]?.[lang]);
  const card = useSeasonCard(mx.id, id);
  const bioTr = useTr(bio ?? "", tongue);
  const hi = lang === "hi";
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  if (!p) return null;
  const s = statsAt(mx, id, matchT), role = roleOf(p.position), b = badges(id, past, matchT);
  const today = past.filter((m) => [m.player, m.assist, m.on].includes(id) && m.type !== "added_time");
  const ledger = mx.b.points.filter((x) => x.pl === id && x.t <= matchT);
  const pts = ledger.reduce((a, x) => a + x.pts, 0);
  const team = p.team === "home" ? "var(--color-home)" : "var(--color-away)";
  const code = card?.role ?? { GK: "GK", DEF: "DEF", MID: "MID", FWD: "FWD" }[role];
  const elsewhere = card?.club && !card.club.toLowerCase().includes(mx.teamName(p.team).toLowerCase().split(" ").at(-1)!) ? card.club : null;
  // at a World Cup the team is a country, so a different club is just his club, not a move
  const national = card?.nationality != null && card.nationality.toLowerCase() === mx.teamName(p.team).toLowerCase();
  const matchStats = !s ? null : role === "GK"
    ? [["Saves", s.saves], ["Passes", `${s.passesOk}/${s.passes}`]]
    : [["Goals", s.goals], ["Shots on target", `${s.onTarget}/${s.shots}`], ["Chances made", s.chances], ["Passes", `${s.passesOk}/${s.passes}`], ["Tackles + int.", s.tackles + s.interceptions]];

  return (
    <div className="fixed inset-0 z-[60] grid place-items-end bg-black/70 backdrop-blur-sm sm:place-items-center" onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={p.name} initial={{ y: 40, opacity: 0, rotateX: 8 }} animate={{ y: 0, opacity: 1, rotateX: 0 }}
        onClick={(e) => e.stopPropagation()} className="scroll-thin max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-t-2xl border hair bg-turf sm:rounded-2xl">

        {/* the card face */}
        <div className="relative overflow-hidden rounded-t-2xl border-b hair" style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${team} 38%, #000) 0%, #000 72%)` }}>
          <HT cell={6} blur={10} tint={team} className="absolute inset-0 opacity-40">
            <Spot x={78} y={30} size={90} opacity={0.8} /><Spot x={10} y={90} size={50} opacity={0.5} />
          </HT>
          <button onClick={onClose} className="absolute right-3 top-3 z-10 grid size-10 place-items-center rounded-full bg-black/60 text-chalk hover:bg-black" aria-label="Close">✕</button>
          <div className="relative flex items-end gap-3 px-5 pt-5">
            <div className="pb-4">
              <p className="display text-[64px] font-extrabold leading-[.85] tabular">{p.number || "?"}</p>
              <p className="display mt-1 text-2xl font-extrabold leading-none">{code}</p>
              {card?.nationality && <p className="label mt-2 text-chalk/80">{card.nationality}</p>}
              {card?.age != null && <p className="label text-chalk/80">{hi ? `${card.age} saal` : `Age ${card.age}`}</p>}
            </div>
            <div className="ml-auto"><Face id={id} size={150} number={false} /></div>
          </div>
          <div className="relative bg-black/70 px-5 py-3 backdrop-blur">
            <h3 className="display text-[30px] font-extrabold uppercase leading-none">{p.name}</h3>
            <p className="mt-1 text-[13px] text-mist">{mx.teamName(p.team)}{card?.position ? ` · ${card.position}` : ""}{elsewhere ? ` · ${national ? (hi ? "club:" : "club:") : (hi ? "pehle:" : "before:")} ${elsewhere}` : ""}</p>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {b.length > 0 && <div className="flex flex-wrap gap-1.5">{b.map((x) => <Badge key={x.id} id={x.id} label={x.label} />)}</div>}
          {bio && <p className="serif text-[16px] leading-snug">{bioTr}</p>}
          <p className="text-[13px] text-mist">{ROLE_PLAIN[role][lang]}</p>

          {/* before this match, from open data */}
          {card === undefined ? (
            <div className="grid grid-cols-4 gap-1.5">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[.05]" />)}</div>
          ) : card && (
            <section>
              <p className="label">{hi ? `Season ${card.season.label}, is match se pehle` : `Season ${card.season.label}, before this match`}</p>
              <StatRow lang={lang} t={card.season} gk={role === "GK"} />
              {card.last && card.last.games > 0 && (
                <>
                  <p className="label mt-3">{hi ? `Pichla season ${card.last.label}` : `Last season ${card.last.label}`}{card.last.club ? ` · ${card.last.club}` : ""}</p>
                  <StatRow lang={lang} t={card.last} gk={role === "GK"} small />
                </>
              )}
              <p className="mt-2 text-[12px] text-dim">
                {card.heightCm ? `${card.heightCm} cm · ` : ""}{card.foot ? (hi ? `${card.foot} pair · ` : `${card.foot}-footed · `) : ""}
                {hi ? `${card.career.since} se ${card.career.games} match, ${card.career.goals} goal` : `${card.career.games} games and ${card.career.goals} goals since ${card.career.since}`}
              </p>
            </section>
          )}

          <section>
            <p className="label">{hi ? "Aaj ab tak" : "Today so far"}</p>
            {matchStats && (
              <dl className="mt-1.5 grid grid-cols-3 gap-1.5">
                {matchStats.map(([k, v]) => (
                  <div key={k as string} className="rounded-lg bg-white/[.04] px-2.5 py-2"><dt className="label text-[10px]">{k}</dt><dd className="display text-2xl font-bold tabular">{v}</dd></div>
                ))}
              </dl>
            )}
            <ul className="mt-1.5 space-y-1">
              {today.length ? today.map((m) => (
                <li key={m.id} className="flex gap-2 text-sm"><span className="w-12 shrink-0 font-mono text-[11px] text-mist tabular">{mx.minuteOf(m)}</span>{headline(mx, m, lang)}{m.assist === id && m.player !== id ? " (assist)" : ""}</li>
              )) : !matchStats && <li className="text-sm text-mist">{hi ? "Abhi tak koi bada moment nahi." : "Nothing big yet."}</li>}
            </ul>
          </section>

          {ledger.length > 0 && (
            <section className="rounded-xl border hair p-3">
              <div className="flex items-baseline justify-between">
                <p className="label">{hi ? "Fantasy points aaj" : "Fantasy points today"}</p>
                <p className="display text-3xl font-extrabold tabular">{pts}</p>
              </div>
              <ul className="mt-1 space-y-0.5 text-sm">
                {[...ledger.reduce((m, x) => m.set(x.why, { n: (m.get(x.why)?.n ?? 0) + 1, pts: (m.get(x.why)?.pts ?? 0) + x.pts }), new Map<string, { n: number; pts: number }>())].map(([why, g]) => (
                  <li key={why} className="flex justify-between gap-2"><span className="text-chalk/85">{why}{g.n > 1 ? ` ×${g.n}` : ""}</span><span className={`font-mono tabular ${g.pts < 0 ? "text-heat" : "text-chalk"}`}>{g.pts > 0 ? "+" : ""}{g.pts}</span></li>
                ))}
              </ul>
            </section>
          )}

          {card && <p className="text-[11px] text-dim">{hi ? "Season numbers: Transfermarkt open data, is match se pehle tak." : "Season numbers: Transfermarkt open data, counted up to this match."}</p>}
        </div>
      </motion.div>
    </div>
  );
}

function StatRow({ t, gk, small, lang }: { t: Totals; gk: boolean; small?: boolean; lang: Lang }) {
  const hi = lang === "hi";
  const cells: [string, string | number][] = gk
    ? [[hi ? "Match" : "Games", t.games], [hi ? "Minute" : "Minutes", t.minutes], ["Assists", t.assists], [hi ? "Card" : "Cards", t.yellows + t.reds]]
    : [[hi ? "Match" : "Games", t.games], ["Goals", t.goals], ["Assists", t.assists], [hi ? "Har goal/assist" : "Mins per G+A", t.goals + t.assists ? Math.round(t.minutes / (t.goals + t.assists)) : "–"]];
  return (
    <dl className="mt-1.5 grid grid-cols-4 gap-1.5">
      {cells.map(([k, v]) => (
        <div key={k} className={`rounded-lg px-2.5 ${small ? "bg-white/[.025] py-1.5" : "bg-white/[.06] py-2"}`}>
          <dt className="label text-[10px] leading-tight">{k}</dt>
          <dd className={`display font-bold tabular ${small ? "text-xl" : "text-[28px] leading-none"}`}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Badge({ id, label }: { id: "yellow" | "red" | "scored" | "on"; label: string }) {
  const c = { yellow: "bg-[#ffd43b] text-black", red: "bg-[#ff5a4f] text-black", scored: "bg-white/10 text-chalk", on: "bg-white/10 text-chalk" }[id];
  return <span className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${c}`}>{id === "yellow" || id === "red" ? "▮" : id === "scored" ? "●" : "↑"} {label}</span>;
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

/** The bundle's bio when it has one (featured), otherwise a one-liner fetched once and cached server-side. */
function useBio(bundleId: string, id: number, lang: Lang, given?: string): string | undefined {
  const [got, setGot] = useState<{ key: string; text: string } | null>(null);
  const key = `${bundleId}:${id}:${lang}`;
  useEffect(() => {
    if (given || id <= 0) return;
    let live = true;
    fetch("/api/bio", { method: "POST", body: JSON.stringify({ bundleId, playerId: id, lang }) })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { if (live && j?.bio) setGot({ key, text: j.bio }); }).catch(() => {});
    return () => { live = false; };
  }, [bundleId, id, lang, given, key]);
  return given ?? (got?.key === key ? got.text : undefined);
}

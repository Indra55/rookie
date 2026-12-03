"use client";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { badges, roleOf, statsAt } from "@/lib/fantasy";
import { headline } from "@/lib/moments";
import { useMatch } from "@/lib/useMatch";
import type { Lang, Moment } from "@/lib/types";

const ROLE_PLAIN: Record<string, { en: string; hi: string }> = {
  GK: { en: "Goalkeeper: the only one allowed to use hands, in his own box", hi: "Goalkeeper: apne box mein haath use kar sakta hai" },
  DEF: { en: "Defender: stops the other team from scoring", hi: "Defender: doosri team ko goal karne se rokta hai" },
  MID: { en: "Midfielder: links defence and attack, wins and moves the ball", hi: "Midfielder: defence aur attack ko jodta hai" },
  FWD: { en: "Forward: there to create and score goals", hi: "Forward: goal banane aur maarne ke liye" },
};

export function PlayerCard({ id, matchT, past, lang, onClose }: { id: number; matchT: number; past: Moment[]; lang: Lang; onClose: () => void }) {
  const mx = useMatch();
  const p = mx.player(id);
  const bio = useBio(mx.id, id, lang, mx.b.bios[String(id)]?.[lang]);
  if (!p) return null;
  const s = statsAt(mx, id, matchT), role = roleOf(p.position), b = badges(id, past, matchT);
  const stats = !s ? null : role === "GK"
    ? [["Saves", s.saves], ["Passes", `${s.passesOk}/${s.passes}`]]
    : [["Goals", s.goals], ["Shots", `${s.onTarget}/${s.shots}`], ["Chances made", s.chances], ["Passes", `${s.passesOk}/${s.passes}`], ["Tackles + interceptions", s.tackles + s.interceptions]];
  // indexed matches have no event-level stats: list what this player did today instead
  const today = past.filter((m) => [m.player, m.assist, m.on].includes(id) && m.type !== "added_time");
  return (
    <div className="fixed inset-0 z-[60] grid place-items-end bg-black/60 sm:place-items-center" onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={p.name} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        onClick={(e) => e.stopPropagation()} className="panel w-full max-w-md rounded-b-none p-5 sm:rounded-2xl">
        <div className="flex items-start gap-4">
          <div className={`display grid size-16 shrink-0 place-items-center rounded-2xl text-3xl font-bold ${p.team === "home" ? "bg-home text-home-ink" : "bg-away text-away-ink"}`}>{p.number || "?"}</div>
          <div className="min-w-0 flex-1">
            <h3 className="display text-3xl font-bold leading-none">{p.name}</h3>
            <p className="mt-1 text-sm text-mist">{mx.teamName(p.team)} · {ROLE_PLAIN[role][lang]}</p>
          </div>
          <button onClick={onClose} className="grid size-11 place-items-center rounded-full bg-white/10" aria-label="Close">✕</button>
        </div>
        {b.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{b.map((x) => <Badge key={x.id} id={x.id} label={x.label} />)}</div>}
        {bio && <p className="mt-3 text-[15px] leading-snug">{bio}</p>}
        <p className="mt-4 label">{lang === "hi" ? "Aaj ab tak" : "Today so far"}</p>
        {stats ? (
          <dl className="mt-1.5 grid grid-cols-3 gap-2">
            {stats.map(([k, v]) => (
              <div key={k as string} className="rounded-lg bg-white/[.04] px-2.5 py-2">
                <dt className="label">{k}</dt><dd className="display text-2xl font-bold tabular">{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {today.length ? today.map((m) => (
              <li key={m.id} className="flex gap-2 text-sm"><span className="w-12 shrink-0 font-mono text-[11px] text-mist tabular">{mx.minuteOf(m)}</span>{headline(mx, m, lang)}{m.assist === id && m.player !== id ? (lang === "hi" ? " (assist)" : " (assist)") : ""}</li>
            )) : <li className="text-sm text-mist">{lang === "hi" ? "Abhi tak koi bada moment nahi." : "Nothing big yet."}</li>}
          </ul>
        )}
      </motion.div>
    </div>
  );
}

export function Badge({ id, label }: { id: "yellow" | "red" | "scored" | "on"; label: string }) {
  const c = { yellow: "bg-[#ffd43b] text-black", red: "bg-[#ff5a4f] text-black", scored: "bg-white/10 text-chalk", on: "bg-white/10 text-chalk" }[id];
  return <span className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${c}`}>{id === "yellow" || id === "red" ? "▮" : id === "scored" ? "●" : "↑"} {label}</span>;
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

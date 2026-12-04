"use client";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { FANTASY as F } from "@/config/fantasy_points";
import { periodAt } from "@/lib/clock";
import { leaderboard, roleOf } from "@/lib/fantasy";
import { useMatch } from "@/lib/useMatch";
import type { Lang, Team } from "@/lib/types";
import { Face } from "./Face";

/**
 * Fantasy, for someone who has never played it: what it is, who is scoring, and why. Every number comes
 * from the bundle's point ledger, so tapping a player shows the exact moments that earned the points.
 */
export function FantasyPanel({ matchT, lang, onPlayer }: { matchT: number; lang: Lang; onPlayer: (id: number) => void }) {
  const mx = useMatch();
  const hi = lang === "hi";
  const [side, setSide] = useState<Team | "all">("all");
  const [open, setOpen] = useState<number | null>(null);
  const [rules, setRules] = useState(false);
  const [more, setMore] = useState(false);
  const all = useMemo(() => leaderboard(mx, matchT), [mx, matchT]);
  const swings = useMemo(() => mx.b.points.filter((p) => p.t <= matchT && p.t > 0 && p.why !== "Goal conceded" && mx.player(p.pl)).slice(-4).reverse(), [mx, matchT]);
  if (!mx.b.points.length) return <p className="text-sm text-mist">{hi ? "Is match ke liye fantasy points nahi hain." : "No fantasy points for this match: the lineups aren't known."}</p>;
  const rows = all.filter((r) => side === "all" || r.player.team === side);
  const shown = more ? rows : rows.slice(0, 8);
  const max = Math.max(1, ...all.map((r) => r.pts));
  const rough = !mx.b.events.length;

  return (
    <section aria-label="Fantasy points" className="space-y-4">
      <div className="rounded-xl border hair bg-turf p-3.5">
        <p className="label">{hi ? "Fantasy kya hai?" : "What's fantasy?"}</p>
        <p className="mt-1 text-[14px] leading-snug text-chalk/90">
          {hi ? "Dream11 jaise games mein aap asli players chunte ho. Is match mein woh jo karte hain, uske points milte hain: goal, assist, save. Galti pe minus." : "In games like Dream11 you pick real players. They earn points for what they do in this match: goals, assists, saves. Mistakes cost points."}
        </p>
        <button onClick={() => setRules(!rules)} className="mt-2 text-[13px] font-semibold text-chalk underline decoration-white/30 underline-offset-4 hover:decoration-white" aria-expanded={rules}>
          {rules ? (hi ? "Points chhupao" : "Hide how points work") : (hi ? "Points kaise milte hain?" : "How do points work?")}
        </button>
        <AnimatePresence initial={false}>{rules && <Rules lang={lang} rough={rough} />}</AnimatePresence>
      </div>

      {swings.length > 0 && (
        <div>
          <p className="label">{hi ? "Abhi ke points" : "Latest points"}</p>
          <ul className="mt-1.5 space-y-1">
            {swings.map((s, i) => (
              <li key={`${s.t}-${s.pl}-${i}`}>
                <button onClick={() => onPlayer(s.pl)} className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1 text-left text-sm hover:bg-white/5">
                  <span className="w-10 shrink-0 font-mono text-[11px] text-mist tabular">{mx.minute(...periodClock(mx, s.t))}</span>
                  <span className="flex-1 truncate"><b className="font-semibold">{mx.short(s.pl)}</b> <span className="text-mist">{s.why.toLowerCase()}</span></span>
                  <span className={`font-mono font-semibold tabular ${s.pts < 0 ? "text-heat" : "text-chalk"}`}>{s.pts > 0 ? "+" : ""}{s.pts}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="label">{hi ? "Live table" : "Live table"} <span className="normal-case tracking-normal text-dim">approx. Dream11</span></p>
          <div className="flex rounded-full border hair p-0.5" role="radiogroup" aria-label="Team">
            {(["all", "home", "away"] as const).map((t) => (
              <button key={t} role="radio" aria-checked={side === t} onClick={() => setSide(t)}
                className={`h-7 rounded-full px-2.5 font-mono text-[11px] font-medium uppercase ${side === t ? "bg-chalk text-black" : "text-mist hover:text-chalk"}`}>{t === "all" ? (hi ? "Sab" : "All") : mx.code(t)}</button>
            ))}
          </div>
        </div>
        <ol className="mt-2 space-y-1">
          <AnimatePresence initial={false}>
            {shown.map((r) => {
              const rank = all.indexOf(r) + 1, isOpen = open === r.player.id;
              const mine = mx.b.points.filter((p) => p.pl === r.player.id && p.t <= matchT);
              const grouped = [...mine.reduce((m, p) => m.set(p.why, { n: (m.get(p.why)?.n ?? 0) + 1, pts: (m.get(p.why)?.pts ?? 0) + p.pts }), new Map<string, { n: number; pts: number }>())];
              return (
                <motion.li layout key={r.player.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={`rounded-xl border ${isOpen ? "border-white/25 bg-white/[.04]" : "border-transparent"}`}>
                  <button onClick={() => setOpen(isOpen ? null : r.player.id)} aria-expanded={isOpen} className="flex w-full items-end gap-2.5 rounded-xl px-2 pb-1.5 pt-1 text-left hover:bg-white/[.04]">
                    <span className="display w-5 pb-1 text-right text-lg font-bold text-mist tabular">{rank}</span>
                    <Face id={r.player.id} size={34} number={false} />
                    <span className="min-w-0 flex-1 pb-0.5">
                      <span className="flex items-baseline gap-1.5"><b className="truncate text-[14px] font-semibold">{r.player.short}</b><span className="font-mono text-[10px] text-mist">{mx.code(r.player.team)} · {roleOf(r.player.position)}</span></span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/[.06]">
                        <span className={`block h-full rounded-full ${r.player.team === "home" ? "bg-home" : "bg-away"}`} style={{ width: `${Math.max(3, (Math.max(0, r.pts) / max) * 100)}%` }} />
                      </span>
                    </span>
                    <span className="display w-10 pb-0.5 text-right text-[24px] font-extrabold leading-none tabular">{r.pts}</span>
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3 pl-[3.6rem]">
                      <ul className="space-y-0.5 text-[13px]">
                        {grouped.map(([why, g]) => (
                          <li key={why} className="flex justify-between gap-2"><span className="text-chalk/85">{why}{g.n > 1 ? ` ×${g.n}` : ""}</span><span className={`font-mono tabular ${g.pts < 0 ? "text-heat" : ""}`}>{g.pts > 0 ? "+" : ""}{g.pts}</span></li>
                        ))}
                      </ul>
                      <button onClick={() => onPlayer(r.player.id)} className="mt-2 h-8 rounded-full bg-white/10 px-3 text-xs font-semibold hover:bg-white/15">{hi ? "Player card" : "Open player card"}</button>
                    </div>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
        {rows.length > 8 && (
          <button onClick={() => setMore(!more)} className="mt-1 h-9 w-full rounded-full border hair text-sm text-mist hover:text-chalk">{more ? (hi ? "Kam dikhao" : "Show fewer") : (hi ? `Sab ${rows.length} dikhao` : `Show all ${rows.length}`)}</button>
        )}
      </div>
    </section>
  );
}

function Rules({ lang, rough }: { lang: Lang; rough: boolean }) {
  const hi = lang === "hi";
  const rows: [string, string][] = [
    [hi ? "Starting XI mein" : "Starts the match", `+${F.startingXI}`],
    [hi ? "Sub aake khela" : "Comes on as a sub", `+${F.substitute}`],
    [hi ? "Goal (forward / midfielder / defender, keeper)" : "Goal (forward / midfielder / defender or keeper)", `+${F.goal.FWD} / +${F.goal.MID} / +${F.goal.DEF}`],
    ["Assist", `+${F.assist}`],
    ...(!rough ? [[hi ? "Shot on target" : "Shot on target", `+${F.shotOnTarget}`], [hi ? "Mauka banaya" : "Chance created", `+${F.chanceCreated}`], [hi ? "Tackle / interception" : "Tackle or interception won", `+${F.tackleWon}`]] as [string, string][] : []),
    [hi ? "Keeper ka save" : "Keeper save", `+${F.save}`],
    [hi ? "Penalty save" : "Penalty save", `+${F.penaltySave}`],
    [hi ? "Goal khaya (keeper, defender)" : "Goal conceded (keeper, defender)", `${F.goalConceded}`],
    ["Yellow / red card", `${F.yellow} / ${F.red}`],
    [hi ? "Own goal" : "Own goal", `${F.ownGoal}`],
    [hi ? "Penalty miss" : "Penalty missed", `${F.penaltyMiss}`],
  ];
  return (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
      <p className="mt-2 text-[13px] text-mist">{hi ? "Scorers ko defenders se kam milta hai, kyunki defender ka goal rare hai." : "A defender's goal is worth more than a striker's, because it's rarer."}</p>
      <dl className="mt-2 divide-y divide-white/[.06] text-[13px]">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-1"><dt className="text-chalk/85">{k}</dt><dd className={`font-mono tabular ${v.startsWith("-") ? "text-heat" : ""}`}>{v}</dd></div>)}
      </dl>
      {rough && <p className="mt-2 text-[12px] text-dim">{hi ? "Is match ka data sirf goal, assist, card aur sub batata hai, toh points andaaza hain." : "This match's data only has goals, assists, cards, saves and subs, so these points are rougher than the real game's."}</p>}
    </motion.div>
  );
}

/** A ledger time -> the period and clock that `mx.minute` wants. */
function periodClock(mx: ReturnType<typeof useMatch>, t: number): [number, number] {
  const p = periodAt(mx, t);
  return [p, t - mx.off(p)];
}

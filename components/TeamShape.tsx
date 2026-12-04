"use client";
import { useState } from "react";
import { useMatch } from "@/lib/useMatch";
import { Pitch, TEAM_FILL, TEAM_INK, TEAM_RING } from "./Pitch";
import type { Lang, Team } from "@/lib/types";

const ROLE: Record<string, { en: string; hi: string }> = {
  Goalkeeper: { en: "Last line. Only player allowed to handle, in his box.", hi: "Aakhri deewar. Box mein haath use kar sakta hai." },
  Back: { en: "Defends first, joins attacks down the side when safe.", hi: "Pehle defend, mauka mile toh side se attack." },
  "Center Back": { en: "Guards the middle in front of goal. Wins headers and tackles.", hi: "Goal ke saamne beech ko bachata hai." },
  "Defensive Midfield": { en: "Shields the defence and wins the ball back.", hi: "Defence ke aage, ball wapas cheenta hai." },
  "Center Midfield": { en: "The engine. Passes, runs and links everything.", hi: "Team ka engine. Pass, bhaag-daud, sab jodta hai." },
  "Attacking Midfield": { en: "Creates chances behind the strikers.", hi: "Strikers ke peeche se mauke banata hai." },
  Wing: { en: "Attacks down the side, dribbles, crosses and cuts in to shoot.", hi: "Side se attack, dribble, cross ya andar aake shot." },
  Forward: { en: "Main goalscorer. Lives near the opposition box.", hi: "Main goal scorer. Opponent ke box ke paas." },
  // API-Football gives only a line: G, D, M or F
  Defender: { en: "Defends first. Stops the other team getting near goal.", hi: "Pehle defend. Doosri team ko goal ke paas nahi aane deta." },
  Midfielder: { en: "The engine. Passes, runs and links everything.", hi: "Team ka engine. Pass, bhaag-daud, sab jodta hai." },
};
const roleText = (pos: string, lang: Lang) => ROLE[Object.keys(ROLE).find((k) => pos.includes(k)) ?? "Center Midfield"][lang];

export function TeamShape({ team, matchT, lang, onPlayer }: { team: Team; matchT: number; lang: Lang; onPlayer: (id: number) => void }) {
  const mx = useMatch();
  const mine = mx.b.shapes.filter((x) => x.team === team);
  const shape = [...mine].reverse().find((x) => x.t <= Math.max(matchT, 0.1)) ?? mine[0];
  const [hover, setHover] = useState<number | null>(null);
  if (!shape) return null;
  const f = /^\d+$/.test(shape.formation) ? shape.formation.split("").join("-") : shape.formation;
  const fill = TEAM_FILL[team];
  const over = shape.xi.find((x) => x.pl === hover);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <p className="text-sm text-mist">{mx.teamName(team)} · <span className="display text-lg font-bold text-chalk">{f}</span></p>
        <p className="label normal-case tracking-normal">{lang === "hi" ? "Player dabao, uska card dekho" : "Tap a player for their card"}</p>
      </div>
      <div className="aspect-[3/2] overflow-hidden rounded-xl">
        <Pitch>
          {shape.xi.map((x) => {
            const [px, py] = x.at;
            const on = hover === x.pl;
            const name = mx.player(x.pl)?.name ?? mx.short(x.pl);
            return (
              <g key={x.pl} role="button" tabIndex={0} aria-label={`${name}: open player card`} className="cursor-pointer outline-none"
                onClick={() => onPlayer(x.pl)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPlayer(x.pl); } }}
                onMouseEnter={() => setHover(x.pl)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(x.pl)} onBlur={() => setHover(null)}>
                <circle cx={px} cy={py} r={on ? 4.2 : 3.4} fill={fill} stroke={on ? "var(--color-mark)" : TEAM_RING[team]} strokeWidth={on ? 0.8 : 0.4} style={{ transition: "r .15s" }} />
                <text x={px} y={py + 1.1} fontSize={3} textAnchor="middle" fill={TEAM_INK[team]} fontWeight={700} pointerEvents="none">{mx.player(x.pl)?.number || ""}</text>
                <text x={px} y={py + 6.8} fontSize={2.6} textAnchor="middle" fill="#fff" pointerEvents="none">{mx.short(x.pl)}</text>
              </g>
            );
          })}
        </Pitch>
      </div>
      <p className="mt-1.5 min-h-5 text-[13px] text-mist">{over ? <><b className="text-chalk">{over.pos}</b>: {roleText(over.pos, lang)}</> : null}</p>
    </div>
  );
}

/**
 * Both XIs on one pitch, facing each other like a broadcast line-up graphic:
 * home in the left half attacking right, away mirrored in the right half.
 */
export function Lineups({ matchT, lang, onPlayer }: { matchT: number; lang: Lang; onPlayer: (id: number) => void }) {
  const mx = useMatch();
  const [hover, setHover] = useState<number | null>(null);
  const shapeOf = (team: Team) => {
    const mine = mx.b.shapes.filter((x) => x.team === team);
    return [...mine].reverse().find((x) => x.t <= Math.max(matchT, 0.1)) ?? mine[0];
  };
  const shapes = { home: shapeOf("home"), away: shapeOf("away") };
  if (!shapes.home && !shapes.away) return null;
  const fmt = (f: string) => (/^\d+$/.test(f) ? f.split("").join("-") : f);
  // fit each XI into its own half: keeper near the goal line, front line just short of halfway
  const place = (team: Team, xi: { at: [number, number] }[]) => {
    const xs = xi.map((p) => p.at[0]), lo = Math.min(...xs), hi = Math.max(...xs);
    return (at: [number, number]): [number, number] => {
      const x = 9 + ((at[0] - lo) / Math.max(1, hi - lo)) * 41;
      return team === "home" ? [x, at[1]] : [120 - x, 80 - at[1]];
    };
  };
  const over = (["home", "away"] as Team[]).flatMap((t) => shapes[t]?.xi ?? []).find((x) => x.pl === hover);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="flex items-baseline gap-2 text-sm text-mist">
          <i className="size-2 self-center rounded-full bg-home" />{mx.teamName("home")}
          {shapes.home && <span className="display text-lg font-bold text-chalk">{fmt(shapes.home.formation)}</span>}
        </p>
        <p className="label hidden normal-case tracking-normal sm:block">{lang === "hi" ? "Player dabao, uska card dekho" : "Tap a player for their card"}</p>
        <p className="flex items-baseline gap-2 text-sm text-mist">
          {shapes.away && <span className="display text-lg font-bold text-chalk">{fmt(shapes.away.formation)}</span>}
          {mx.teamName("away")}<i className="size-2 self-center rounded-full bg-away" />
        </p>
      </div>
      <div className="aspect-[126/86] overflow-hidden rounded-xl">
        <Pitch>
          {(["home", "away"] as Team[]).map((team) => {
            const shape = shapes[team];
            if (!shape) return null;
            const at = place(team, shape.xi);
            const pts = shape.xi.map((x) => at(x.at));
            const fwd = (a: number) => (team === "home" ? a : -a); // distance up the pitch for this side
            return shape.xi.map((x, i) => {
              const [px, py] = pts[i];
              // two teammates in a line (a 10 right behind the 9): the one further forward takes its name above
              const above = pts.some(([qx, qy], j) => j !== i && Math.abs(qy - py) < 4 && Math.abs(qx - px) < 10 && fwd(qx) < fwd(px));
              const on = hover === x.pl;
              const name = mx.player(x.pl)?.name ?? mx.short(x.pl);
              return (
                <g key={x.pl} role="button" tabIndex={0} aria-label={`${name}: open player card`} className="cursor-pointer outline-none"
                  onClick={() => onPlayer(x.pl)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPlayer(x.pl); } }}
                  onMouseEnter={() => setHover(x.pl)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(x.pl)} onBlur={() => setHover(null)}>
                  <circle cx={px} cy={py} r={on ? 3.6 : 3} fill={TEAM_FILL[team]} stroke={on ? "var(--color-mark)" : TEAM_RING[team]} strokeWidth={on ? 0.8 : 0.4} style={{ transition: "r .15s" }} />
                  <text x={px} y={py + 1} fontSize={2.7} textAnchor="middle" fill={TEAM_INK[team]} fontWeight={700} pointerEvents="none">{mx.player(x.pl)?.number || ""}</text>
                  <text x={px} y={above ? py - 4.2 : py + 6} fontSize={2.4} textAnchor="middle" fill="#fff" pointerEvents="none">{mx.short(x.pl)}</text>
                </g>
              );
            });
          })}
        </Pitch>
      </div>
      <p className="mt-1.5 min-h-5 text-[13px] text-mist">{over ? <><b className="text-chalk">{mx.player(over.pl)?.name ?? mx.short(over.pl)}</b> · {over.pos}: {roleText(over.pos, lang)}</> : null}</p>
    </div>
  );
}

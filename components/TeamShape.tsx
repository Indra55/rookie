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
  const [sel, setSel] = useState<string | null>(null);
  if (!shape) return null;
  const f = /^\d+$/.test(shape.formation) ? shape.formation.split("").join("-") : shape.formation;
  const fill = TEAM_FILL[team];
  const picked = shape.xi.find((x) => `${x.pl}` === sel);
  return (
    <div>
      <p className="mb-1 text-sm text-mist">{mx.teamName(team)} · <span className="display text-lg font-bold text-chalk">{f}</span></p>
      <div className="aspect-[3/2] overflow-hidden rounded-xl">
        <Pitch>
          {shape.xi.map((x) => {
            const [px, py] = x.at;
            const key = `${x.pl}`;
            return (
              <g key={x.pl} onClick={() => setSel(key === sel ? null : key)} className="cursor-pointer">
                <circle cx={px} cy={py} r={3.4} fill={fill} stroke={sel === key ? "var(--color-mark)" : TEAM_RING[team]} strokeWidth={sel === key ? 0.8 : 0.4} />
                <text x={px} y={py + 1.1} fontSize={3} textAnchor="middle" fill={TEAM_INK[team]} fontWeight={700}>{mx.player(x.pl)?.number || ""}</text>
                <text x={px} y={py + 6.8} fontSize={2.6} textAnchor="middle" fill="#fff">{mx.short(x.pl)}</text>
              </g>
            );
          })}
        </Pitch>
      </div>
      {picked && (
        <p className="mt-2 rounded-lg bg-white/[.04] p-2.5 text-sm">
          <b>{picked.pos}</b>: {roleText(picked.pos, lang)}{" "}
          <button className="text-chalk underline decoration-white/30 underline-offset-2 hover:decoration-white" onClick={() => onPlayer(picked.pl)}>
            {lang === "hi" ? "Player dekho" : "See player"}
          </button>
        </p>
      )}
    </div>
  );
}

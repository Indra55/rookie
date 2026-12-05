"use client";
import { AnimatePresence, motion } from "motion/react";
import { headline } from "@/lib/moments";
import { useMatch } from "@/lib/useMatch";
import { HT, Spot } from "./Halftone";
import { Pitch, TEAM_FILL } from "./Pitch";
import { openYouTubePopout } from "./Player";
import type { Lang, Moment, Team } from "@/lib/types";

// Pitch viewBox is -3..123 by -3..83; spots are placed in % of that box.
const px = (x: number) => ((x + 3) / 126) * 100;
const py = (y: number) => ((y + 3) / 86) * 100;
const CLEAR = { ["--pitch-bg" as string]: "transparent", ["--pitch-a" as string]: "transparent", ["--pitch-b" as string]: "transparent" };

/** What the video area shows when the highlight can't be embedded: the latest moment as a halftone heat map of where everyone stood. */
export function TrackerPitch({ moment, lang, clock, videoT = 0 }: { moment: Moment | null; lang: Lang; clock: string; videoT?: number }) {
  const mx = useMatch();
  const ff = moment ? mx.b.frames[moment.id] ?? [] : [];
  const att: Team = moment?.team ?? "home";
  const def: Team = mx.other(att);
  const real = mx.info.positions === "real";
  const foul = moment && ["penalty_awarded", "card", "advantage", "handball"].includes(moment.type);
  const loc = moment?.location;
  const tint = loc ? `radial-gradient(circle at ${px(loc[0])}% ${py(loc[1])}%, #ff6b3d 0%, #ff6b3d 9%, #f1efe9 24%)` : "#f1efe9";
  return (
    <div className="absolute inset-0 bg-black">
      <div className="absolute inset-0 grid place-items-center">
        <div className="relative aspect-[126/86] h-full max-w-full">
          <AnimatePresence>
            {moment && (ff.length > 0 || loc) && (
              <motion.div key={moment.id} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
                <HT cell={7} blur={10} tint={tint} className="absolute inset-0">
                  {ff.map((f, i) => <Spot key={i} x={px(f.at[0])} y={py(f.at[1])} size={f.actor ? 14 : 9} opacity={f.actor ? 1 : 0.7} />)}
                  {ff.length === 0 && loc && <Spot x={px(loc[0])} y={py(loc[1])} size={18} />}
                </HT>
              </motion.div>
            )}
          </AnimatePresence>
          <div className="absolute inset-0" style={CLEAR}>
            <Pitch>
              <AnimatePresence mode="wait">
                {moment && (
                  <motion.g key={moment.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
                    {ff.map((f, i) => (
                      <circle key={i} cx={f.at[0]} cy={f.at[1]} r={f.actor ? 1.3 : 0.9} fill={f.gk ? "#f1efe9" : TEAM_FILL[(f.side === "att") !== Boolean(foul) ? att : def]}
                        stroke={f.actor ? "#ff6b3d" : "#000"} strokeWidth={f.actor ? 0.5 : 0.25} />
                    ))}
                    {loc && moment.endLocation && (
                      <line x1={loc[0]} y1={loc[1]} x2={moment.endLocation[0]} y2={moment.endLocation[1]} stroke="#f1efe9" strokeWidth={0.4} strokeDasharray="1.2 0.8" />
                    )}
                    {loc && <circle cx={loc[0]} cy={loc[1]} r={0.8} fill="#f1efe9" stroke="#000" strokeWidth={0.15} />}
                  </motion.g>
                )}
              </AnimatePresence>
            </Pitch>
          </div>
        </div>
      </div>
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/85 to-transparent p-3 sm:p-4">
        <div>
          <p className="label">Match tracker{moment?.player != null ? ` · ${mx.short(moment.player)}` : ""}</p>
          <p className="display mt-0.5 text-2xl font-extrabold leading-none sm:text-[40px]">{moment ? headline(mx, moment, lang) : lang === "hi" ? "Kick-off ka intezaar" : "Waiting for kick-off"}</p>
          {real && moment?.player != null && <p className="label mt-1.5 normal-case tracking-normal">{lang === "hi" ? "Asli positions, StatsBomb data se" : "Real positions from StatsBomb data"}</p>}
        </div>
        <span className="font-mono text-lg font-medium tabular">{clock}</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 bg-gradient-to-t from-black/95 via-black/75 to-transparent p-3 text-center text-xs text-mist">
        <span>
          {lang === "hi"
            ? "Is channel ne embedding band kar rakhi hai — Rookie Match Tracker chala raha hai."
            : "Channel disabled embedding — running Rookie Match Tracker."}
        </span>
        <button
          type="button"
          onClick={() => openYouTubePopout(mx.video.youtubeId, videoT)}
          className="inline-flex items-center gap-1 rounded-full bg-chalk px-2.5 py-0.5 text-[11px] font-bold text-black transition hover:bg-white"
        >
          {lang === "hi" ? "YouTube pop-out kholo" : "Pop out YouTube"}
        </button>
      </div>
    </div>
  );
}

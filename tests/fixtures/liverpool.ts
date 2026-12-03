import type { GeminiIndex } from "@/lib/index/gemini-schema";
import type { ApiSide } from "@/lib/index/merge";

// --- a synthetic Liverpool 2-1 Chelsea highlight: what Gemini might say, and what API-Football says
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const run = (from: number, to: number, clock0: number) => Array.from({ length: Math.floor((to - from) / 5) + 1 }, (_, i) => ({ videoT: from + i * 5, clock: mmss(clock0 + i * 5) }));
export const G: GeminiIndex = {
  video: { durationSeconds: 300 },
  match: { home: "Liverpool", away: "Chelsea", competition: "Premier League", finalScore: "2-1", colors: { home: "#c8102e", away: "#034694" } },
  clockSamples: [...run(10, 40, 715), ...run(70, 100, 1990), ...run(150, 190, 3480), ...run(250, 285, 5310)],
  moments: [
    { videoT: 30, clock: "12:25", type: "goal", team: "home", player: "Salah", description: "Salah curls it in", confidence: 0.95 },
    { videoT: 34, type: "goal", team: "home", description: "same goal again", confidence: 0.6 },
    { videoT: 48, type: "goal", team: "home", description: "replay of the goal", confidence: 0.9, isReplay: true, replayOf: 30 },
    { videoT: 80, clock: "33:20", type: "yellow_card", team: "away", description: "Caicedo booked", confidence: 0.9 },
    { videoT: 90, clock: "33:30", type: "offside", team: "home", player: "Nunez", description: "Nunez flagged offside", confidence: 0.8, positions: { attacker: { x: 101, y: 30 }, lastDefender: { x: 99.5, y: 34 } } },
    { videoT: 95, type: "big_save", team: "away", description: "saved", confidence: 0.55 },
    { videoT: 170, clock: "58:20", type: "goal", team: "away", player: "Palmer", description: "Palmer equalises", confidence: 0.9 },
    { videoT: 220, clock: "75:10", type: "goal", team: "away", description: "looks like a goal", confidence: 0.9 },
    { videoT: 270, clock: "88:50", type: "penalty_kick", team: "home", player: "Salah", outcome: "scored", description: "Salah scores the penalty", confidence: 0.92 },
  ],
};
const player = (id: number, name: string, pos: string, grid: string | null) => ({ player: { id, name, number: id % 100, pos, grid } });
export const API: ApiSide = {
  homeId: 40, awayId: 49, goals: { home: 2, away: 1 }, extraTime: false, stats: [{ team: { id: 40 }, statistics: [{ type: "Ball Possession", value: "58%" }] }],
  lineups: [
    { team: { id: 40, name: "Liverpool" }, formation: "4-3-3", startXI: [player(1, "Alisson", "G", "1:1"), player(1001, "T. Alexander-Arnold", "D", "2:4"), player(306, "M. Salah", "F", "4:3"), player(307, "D. Núñez", "F", "4:2")], substitutes: [] },
    { team: { id: 49, name: "Chelsea" }, formation: "4-2-3-1", startXI: [player(2001, "M. Caicedo", "M", "3:1"), player(2002, "C. Palmer", "M", "4:2"), player(2003, "N. Jackson", "F", "5:1")], substitutes: [player(2004, "C. Nkunku", "F", null)] },
  ],
  events: [
    { time: { elapsed: 13, extra: null }, team: { id: 40, name: "Liverpool" }, player: { id: 306, name: "M. Salah" }, assist: { id: 1001, name: "T. Alexander-Arnold" }, type: "Goal", detail: "Normal Goal", comments: null },
    { time: { elapsed: 34, extra: null }, team: { id: 49, name: "Chelsea" }, player: { id: 2001, name: "M. Caicedo" }, assist: { id: null, name: null }, type: "Card", detail: "Yellow Card", comments: "Foul" },
    { time: { elapsed: 59, extra: null }, team: { id: 49, name: "Chelsea" }, player: { id: 2002, name: "C. Palmer" }, assist: { id: null, name: null }, type: "Goal", detail: "Normal Goal", comments: null },
    // API-Football sometimes lists the player coming on first: the lineup sorts it out
    { time: { elapsed: 70, extra: null }, team: { id: 49, name: "Chelsea" }, player: { id: 2004, name: "C. Nkunku" }, assist: { id: 2003, name: "N. Jackson" }, type: "subst", detail: "Substitution 1", comments: null },
    { time: { elapsed: 89, extra: null }, team: { id: 40, name: "Liverpool" }, player: { id: 306, name: "M. Salah" }, assist: { id: null, name: null }, type: "Goal", detail: "Penalty", comments: null },
  ],
};


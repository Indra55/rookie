import { describe, expect, it } from "vitest";
import { matchToVideo, videoFor } from "@/lib/clock";
import { chipsFor } from "@/lib/ask";
import { featuredBundle } from "@/lib/featured";
import { Match } from "@/lib/match";
import { genericLedger } from "@/lib/fantasy";
import { moodAt } from "@/lib/mood";
import { cardLine, cardWhy } from "@/lib/moments";
import { seasonCard } from "@/lib/playerdb";
import { roomCue } from "@/lib/room";
import { stateFromMatchT } from "@/lib/state";
import type { Moment, Prefs } from "@/lib/types";

const mx = new Match(featuredBundle());
const prefs = (team: Prefs["team"], lang: Prefs["lang"] = "en"): Prefs => ({ team, level: "new", lang });
const goal = mx.moments.find((m) => m.type === "goal" && m.team === "home" && !m.ownGoal)!;

describe("card reasons", () => {
  it("turns provider notes into plain words", () => {
    expect(cardWhy("Argument", "en")).toBe("for arguing with the ref");
    expect(cardWhy("Professional foul last man", "en")).toMatch(/clear chance/);
    expect(cardWhy("Foul", "hi")).toBe("foul ke liye");
    expect(cardWhy("Something new", "en")).toBeNull();
    expect(cardWhy(undefined, "en")).toBeNull();
  });
  it("puts the reason in the card line", () => {
    const m: Moment = { ...mx.moments.find((x) => x.type === "card" && x.card === "yellow")!, reason: "Argument" };
    expect(cardLine(mx, m, "new", "en", "full")).toMatch(/arguing with the ref/);
  });
});

describe("room cues", () => {
  const score = stateFromMatchT(mx, goal.matchT).score;
  it("cheers for your goal and groans for theirs", () => {
    expect(roomCue(mx, goal, prefs("home"), score)!.feel).toBe("up");
    expect(roomCue(mx, goal, prefs("away"), score)!.feel).toBe("down");
    expect(roomCue(mx, goal, prefs("NEU"), score)!.feel).toBe("even");
  });
  it("is the same line every time for the same moment", () => {
    expect(roomCue(mx, goal, prefs("home"), score)).toEqual(roomCue(mx, goal, prefs("home"), score));
  });
  it("speaks Hinglish when asked", () => {
    expect(roomCue(mx, goal, prefs("home", "hi"), score)!.react).not.toEqual(roomCue(mx, goal, prefs("home"), score)!.react);
  });
  it("does not say comfortable when your team scores while still trailing", () => {
    const mbappe80 = mx.moments.find((m) => m.type === "penalty_kick" && m.period === 2)!;
    const cue = roomCue(mx, mbappe80, prefs("away"), { home: 2, away: 1 })!;
    expect(cue.feel).toBe("up");
    expect(cue.react).not.toMatch(/comfortable/i);
    expect(cue.react).toMatch(/behind|back in/i);
  });
  it("says nothing for a substitution", () => {
    expect(roomCue(mx, mx.moments.find((m) => m.type === "substitution")!, prefs("home"))).toBeNull();
  });
});

describe("scrubbing", () => {
  it("lands exactly where the clip shows the match second", () => {
    const t = goal.matchT;
    expect(videoFor(mx, t)).toBe(matchToVideo(mx, t));
  });
  it("lands on the next shown play when the clip skipped that minute", () => {
    const live = mx.segments.filter((s) => s.kind === "live");
    const a = live[0], b = live[1];
    const gapT = (mx.toMatchT(a.period, a.clockEnd) + mx.toMatchT(b.period, b.clockStart)) / 2;
    if (matchToVideo(mx, gapT) == null) expect(videoFor(mx, gapT)).toBe(b.videoStart);
  });
});

describe("ask chips", () => {
  it("leads with questions about the latest moment", () => {
    expect(chipsFor(mx, goal, "en")[0]).toBe(`Who is ${mx.short(goal.player)}?`);
    expect(chipsFor(mx, null, "en")).toHaveLength(4);
    expect(chipsFor(mx, null, "en", "NEU")).not.toContain("Is this good for us?");
  });
});

describe("regression guards", () => {
  it("handles Gemini-only substitutions with negative player IDs in genericLedger", () => {
    const players = [...mx.b.players, { id: -1, name: "Sub Guy", short: "Sub", team: "home" as const, position: "Forward", number: 99, starter: false }];
    const moments: Moment[] = [
      { ...goal, id: "sub-1", type: "substitution", period: 2, minute: 60, second: 0, matchT: 3600, videoT: 10, team: "home", on: -1, player: mx.b.players[0].id, importance: 1, concept: "substitution" },
      { ...goal, id: "goal-1", type: "goal", period: 2, minute: 65, second: 0, matchT: 3900, videoT: 20, team: "home", player: mx.b.players[0].id, importance: 3, concept: "goal" },
    ];
    expect(() => genericLedger(moments, players)).not.toThrow();
  });
  it("marks overturned VAR goal against your team as furious, not euphoric", () => {
    const varM: Moment = { ...goal, id: "var-over", type: "var_check", period: 2, minute: 70, second: 0, matchT: 4200, videoT: 300, team: "home", outcome: "Overturned", importance: 3, concept: "var" };
    const b = structuredClone(mx.b);
    b.moments = [varM];
    const m2 = new Match(b);
    expect(moodAt(m2, stateFromMatchT(m2, 4205), "home").mood).toBe("furious");
  });
});

describe("season cards from open data", () => {
  it("finds a StatsBomb player by his everyday name and counts only games before the match", () => {
    const messi = mx.players.find((p) => p.short === "Messi")!;
    const c = seasonCard(mx, messi)!;
    expect(c.name).toBe("Lionel Messi");
    expect(c.season.label).toBe("2022/23");
    expect(c.age).toBe(35);
  });
});

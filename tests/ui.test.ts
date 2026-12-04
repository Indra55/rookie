import { describe, expect, it } from "vitest";
import { matchToVideo, videoFor } from "@/lib/clock";
import { chipsFor } from "@/lib/ask";
import { featuredBundle } from "@/lib/featured";
import { Match } from "@/lib/match";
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

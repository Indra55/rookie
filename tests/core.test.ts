import { describe, expect, it } from "vitest";
import { matchToVideo as m2v, minuteLabel, segmentAt as segAt, videoToMatch as v2m } from "@/lib/clock";
import { featuredBundle } from "@/lib/featured";
import { Match } from "@/lib/match";
import { stateAt as st, shootoutOver } from "@/lib/state";
import { stakesAt as stakes } from "@/lib/stakes";
import { moodAt as mood } from "@/lib/mood";
import { leaderboard as board, lens as lensOf } from "@/lib/fantasy";
import { depthFor, cardLine as card } from "@/lib/moments";
import { buildFeed as feedAt } from "@/lib/feed";
import { buildScene as scene, templateScript as template, validateScript } from "@/lib/scenes";
import { askFallback as fallbackAsk } from "@/lib/ask";
import { FANTASY } from "@/config/fantasy_points";
import type { Lang, Level, Moment, Prefs, Support } from "@/lib/types";

// The featured final, loaded through the same bundle path as any indexed match. Argentina = home, France = away.
const mx = new Match(featuredBundle());
const MOMENTS = mx.moments, SEGMENTS = mx.segments, LEDGER = mx.b.points, getMoment = mx.getMoment;
const toMatchT = mx.toMatchT;
const videoToMatch = (t: number) => v2m(mx, t), matchToVideo = (t: number) => m2v(mx, t), segmentAt = (t: number) => segAt(t, SEGMENTS);
const stateAt = (n: { period: number; clock: number; matchT: number }) => st(mx, n);
const stakesAt = (s: ReturnType<typeof stateAt>, lang?: Lang) => stakes(mx, s, lang);
const moodAt = (s: ReturnType<typeof stateAt>, t: Support) => mood(mx, s, t);
const leaderboard = (t: number) => board(mx, t), lens = (m: Moment) => lensOf(mx, m);
const cardLine = (m: Moment, l: Level, lang: Lang, d: Parameters<typeof card>[4]) => card(mx, m, l, lang, d);
const buildFeed = (t: number) => feedAt(mx, t);
const buildScene = (m: Moment) => scene(mx, m), templateScript = (m: Moment, s: NonNullable<ReturnType<typeof buildScene>>, l: Level, lang: Lang) => template(mx, m, s, l, lang);
const askFallback = (q: string, s: ReturnType<typeof stateAt>, p: Prefs) => fallbackAsk(mx, q, s, p);

const at = (period: number, mm: number, ss = 0) => { const clock = mm * 60 + ss; return { period, clock, matchT: toMatchT(period, clock) }; };

describe("clock mapping", () => {
  it("maps video time inside a live segment to the broadcast clock", () => {
    const t = videoToMatch(158.0); // Messi's penalty, TV clock 22:24
    expect(t.period).toBe(1);
    expect(Math.abs(t.clock - (22 * 60 + 24))).toBeLessThan(1.5);
  });
  it("freezes the clock during a replay", () => {
    const s = SEGMENTS.find((x) => x.kind === "replay" && x.videoStart > 150)!;
    const a = videoToMatch(s.videoStart + 0.5), b = videoToMatch(s.videoEnd - 0.5);
    expect(a.kind).toBe("replay");
    expect(a.matchT).toBe(b.matchT);
  });
  it("returns null for match time cut out of the highlight", () => {
    expect(matchToVideo(toMatchT(1, 30 * 60))).toBeNull();
    expect(matchToVideo(toMatchT(1, 22 * 60 + 24))).not.toBeNull();
  });
  it("round-trips inside a segment and never goes backwards", () => {
    let last = -1;
    for (let v = 0; v < 716; v += 0.5) { const m = videoToMatch(v).matchT; expect(m).toBeGreaterThanOrEqual(last - 0.01); last = m; }
    expect(matchToVideo(videoToMatch(300).matchT)).toBeCloseTo(300, 0);
    expect(segmentAt(0).kind).toBe("intro");
  });
  it("labels stoppage time like TV does", () => {
    expect(minuteLabel(1, 22 * 60 + 24)).toBe("23'");
    expect(minuteLabel(2, 90 * 60 + 3 * 60 + 45)).toBe("90+4'");
    expect(minuteLabel(5, 7500)).toBe("Pens");
  });
});

describe("match state", () => {
  it("counts the score at key points", () => {
    expect(stateAt(at(1, 30)).score).toEqual({ home: 1, away: 0 });
    expect(stateAt(at(2, 80, 0)).score).toEqual({ home: 2, away: 1 });
    expect(stateAt(at(2, 82)).score).toEqual({ home: 2, away: 2 });
    expect(stateAt(at(4, 118)).score).toEqual({ home: 3, away: 3 });
  });
  it("waits for videoT before flipping state for shown moments", () => {
    const pen = getMoment("penalty_kick-1-02224")!;
    expect(st(mx, videoToMatch(pen.videoT! - 0.3)).score).toEqual({ home: 0, away: 0 });
    expect(st(mx, videoToMatch(pen.videoT! + 0.1)).score).toEqual({ home: 1, away: 0 });
  });
  it("ends the shootout 4-2", () => {
    const s = stateAt(at(5, 130));
    expect(s.pens).toEqual({ home: 4, away: 2 });
    expect(s.finished).toBe(true);
    expect(stateAt(at(5, 125, 30)).finished).toBe(false);
  });
  it("knows when a shootout is mathematically over", () => {
    const k = (team: "home" | "away", scored: boolean) => ({ team, scored });
    expect(shootoutOver([k("away", true), k("home", true), k("away", false), k("home", true), k("away", false), k("home", true), k("away", true), k("home", true)])).toBe(true);
    expect(shootoutOver([k("away", true), k("home", true)])).toBe(false);
  });
});

describe("stakes engine", () => {
  it("first half lead", () => { const s = stakesAt(stateAt(at(1, 40))); expect(s.code).toBe("chasing"); expect(s.leader).toBe("home"); expect(s.need).toBe(2); });
  it("level late in normal time points to extra time", () => { const s = stakesAt(stateAt(at(2, 85))); expect(s.code).toBe("level"); expect(s.line).toMatch(/extra time/); });
  it("level in extra time points to penalties", () => { const s = stakesAt(stateAt(at(4, 119))); expect(s.line).toMatch(/shootout/); });
  it("added time wording", () => { expect(stakesAt(stateAt(at(2, 93))).line).toMatch(/added time/); });
  it("shootout: Montiel kicks to win", () => {
    const before = stateAt({ period: 5, clock: 7550, matchT: toMatchT(5, 7550) });
    expect(stakesAt(before).code).toBe("kick_to_win");
    expect(stakesAt(stateAt(at(5, 130))).code).toBe("over");
  });
  it("Hinglish stays Roman script", () => { expect(stakesAt(stateAt(at(1, 40)), "hi").line).toMatch(/^[\x00-\x7FÀ-ſ]+$/); });
});

describe("mood", () => {
  it("is euphoric for Argentina fans right after Messi scores, gutted for France", () => {
    const s = stateAt(at(1, 22, 40));
    expect(moodAt(s, "home").mood).toBe("euphoric");
    expect(moodAt(s, "away").mood).toBe("gutted");
    expect(moodAt(s, "NEU").mood).toBe("buzzing");
  });
  it("is furious when a penalty is given against you", () => expect(moodAt(stateAt(at(2, 78, 30)), "home").mood).toBe("furious"));
  it("ends euphoric or gutted", () => {
    expect(moodAt(stateAt(at(5, 130)), "home").mood).toBe("euphoric");
    expect(moodAt(stateAt(at(5, 130)), "away").mood).toBe("gutted");
  });
  it("intensity stays in 0..1", () => { for (let t = 0; t < 8845; t += 97) { const s = stateAt({ matchT: t, period: 1, clock: t }); const m = moodAt(s, "home"); expect(m.intensity).toBeGreaterThanOrEqual(0); expect(m.intensity).toBeLessThanOrEqual(1); } });
});

describe("fantasy", () => {
  it("credits a goal by position plus shot on target", () => {
    const pen = getMoment("penalty_kick-1-02224")!;
    const l = lens(pen);
    expect(l[0].pts).toBe(FANTASY.goal.FWD + FANTASY.shotOnTarget);
    expect(l.find((x) => x.why === "Won the penalty")).toBeTruthy();
  });
  it("Mbappé tops the board at full time, shootout not counted", () => {
    expect(leaderboard(1e9)[0].player.short).toBe("Mbappé");
    expect(LEDGER.every((p) => p.t < toMatchT(5, 7200))).toBe(true);
  });
  it("yellow card costs points", () => expect(lens(getMoment("card-4-11539")!)[0].pts).toBe(FANTASY.yellow));
});

describe("depth rules", () => {
  it("shrinks as you learn", () => {
    expect(depthFor("new", 0)).toBe("full");
    expect(depthFor("new", 1)).toBe("short");
    expect(depthFor("pro", 0)).toBe("short");
    expect(depthFor("basics", 2)).toBe("headline");
  });
  it("card copy has no em dashes and respects language", () => {
    for (const m of MOMENTS) for (const lang of ["en", "hi"] as const) for (const lvl of ["new", "basics", "pro"] as const) {
      const t = cardLine(m, lvl, lang, "full");
      expect(t).not.toMatch(/[—–]/);
      expect(t.length).toBeGreaterThan(5);
    }
  });
});

describe("feed", () => {
  it("never duplicates a card and collapses skipped moments into gaps", () => {
    const f = buildFeed(400);
    const ids = f.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(f.some((e) => e.kind === "gap")).toBe(true);
    expect(f.filter((e) => e.kind === "moment").every((e) => e.moment!.videoT! <= 400)).toBe(true);
  });
  it("is the same after seeking back and forth", () => {
    expect(buildFeed(300)).toEqual(buildFeed(300));
    buildFeed(600);
    expect(buildFeed(300).length).toBe(buildFeed(300).length);
  });
  it("shows the 7 shootout kicks before Montiel as a gap", () => {
    const f = buildFeed(700);
    const last = f.findLast((e) => e.kind === "gap")!;
    expect(last.gap!.filter((m) => m.type === "shootout_kick").length).toBe(7);
  });
});

describe("telestrator", () => {
  it("offside scene puts the line at the second-last defender", () => {
    const s = buildScene(getMoment("offside-1-00228")!)!;
    const line = s.elements.offside_line as { x: number };
    const att = s.elements.attacker as { at: [number, number] };
    expect(att.at[0]).toBeGreaterThan(line.x);
  });
  it("drops element ids that don't exist and falls back when too little is left", () => {
    const m = getMoment("goal-1-03522")!, s = buildScene(m)!;
    const ok = validateScript({ title: "t", takeaway: "x", concept: "goal", steps: [
      { say: "a", show: ["shooter", "made_up"], focus: "made_up" }, { say: "b", show: ["shot"], focus: null }, { say: "c", show: ["xg_meter"], focus: "xg_meter" }] }, s);
    expect(ok?.steps[0].show).toEqual(["shooter"]);
    expect(ok?.steps[0].focus).toBeNull();
    expect(validateScript({ title: "t", steps: [{ say: "a", show: ["nope"], focus: null }] }, s)).toBeNull();
  });
  it("every explainable moment has a template script for every level and language", () => {
    for (const m of MOMENTS.filter((x) => x.videoT != null && x.importance >= 2)) {
      const s = buildScene(m);
      if (!s) continue;
      for (const lang of ["en", "hi"] as const) for (const lvl of ["new", "basics", "pro"] as const) {
        const t = templateScript(m, s, lvl, lang);
        expect(t.steps.length).toBeGreaterThanOrEqual(3);
        for (const st of t.steps) { expect(st.say.split(/\s+/).length).toBeLessThanOrEqual(26); for (const id of st.show) expect(s.elements[id]).toBeDefined(); }
      }
    }
  });
  it("builds a full telestrator scene and script for free kicks", () => {
    const fk = getMoment("free_kick-1-01901")!;
    const s = buildScene(fk)!;
    expect(s).not.toBeNull();
    expect(s.elements.foul_spot).toBeDefined();
    expect(s.elements.box).toBeDefined();
    expect(s.elements.wall_line).toBeDefined();
    expect(s.elements.kick).toBeDefined();
    for (const lang of ["en", "hi"] as const) {
      const t = templateScript(fk, s, "new", lang);
      expect(t.steps.length).toBeGreaterThanOrEqual(4);
      expect(validateScript(t, s)).not.toBeNull();
    }
  });
});

describe("ask fallback", () => {
  it("answers the chips without Groq", () => {
    const s = stateAt(at(2, 85));
    expect(askFallback("Who's winning?", s, { team: "home", level: "new", lang: "en" })).toMatch(/2-2/);
    expect(askFallback("Is this good for us?", s, { team: "away", level: "new", lang: "en" })).toMatch(/level/);
    expect(askFallback("What is a free kick?", s, { team: "NEU", level: "new", lang: "en" })).toMatch(/9\.15 metres/i);
    expect(askFallback("free kick kya hota hai?", s, { team: "NEU", level: "new", lang: "hi" })).toMatch(/9\.15 metre/i);
  });
});

import { numbersOk } from "@/lib/groq";
describe("AI number guard", () => {
  it("rejects a line with a number that is not in the facts", () => {
    expect(numbersOk("Score karte hi 5-4 ho jaayega", "Argentina lead the shootout 3-2. Score and it is 4-2.")).toBe(false);
    expect(numbersOk("Montiel scores and it ends 4-2.", "Argentina lead the shootout 3-2. Score and it is 4-2.")).toBe(true);
    expect(numbersOk("No numbers at all.", "3-2")).toBe(true);
  });
});

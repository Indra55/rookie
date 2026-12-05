import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Gemini's API, faked: each call shifts the next scripted outcome off the queue
const outcomes: (() => unknown)[] = [];
vi.mock("@google/genai", () => ({
  GoogleGenAI: class { models = { generateContent: async () => { const next = outcomes.shift(); if (!next) throw new Error("no outcome scripted"); return next(); } }; },
}));

const overloaded = () => { throw new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'); };
const valid = JSON.stringify({ match: { home: "Arsenal", away: "Chelsea", colors: { home: "#ff0000", away: "#0000ff" } }, clockSamples: [], moments: [] });

describe("gemini overloaded on every model", () => {
  beforeEach(() => { vi.useFakeTimers(); process.env.GEMINI_API_KEY = "test"; outcomes.length = 0; });
  afterEach(() => vi.useRealTimers());

  it("waits, tries the whole chain again, says why while it waits, and clears the note once one answers", async () => {
    const { GEMINI } = await import("@/config/models");
    const chain = 1 + GEMINI.fallbacks.filter((m) => m !== GEMINI.model).length;
    for (let i = 0; i < chain; i++) outcomes.push(overloaded);
    outcomes.push(() => ({ text: valid }));
    const notes: (string | null)[] = [];
    const { watchHighlight } = await import("@/lib/index/gemini");
    const run = watchHighlight("https://youtu.be/x", 120, undefined, (n) => { notes.push(n); });
    await vi.advanceTimersByTimeAsync(10_000);
    const g = await run;
    expect(g.match.home).toBe("Arsenal");
    expect(notes[0]).toMatch(/overloaded right now \(503\)\. Not a Rookie problem/);
    expect(notes.at(-1)).toBeNull();
  });

  it("gives up near the budget with a message that says it's Google's side", async () => {
    for (let i = 0; i < 500; i++) outcomes.push(overloaded);
    const { watchHighlight } = await import("@/lib/index/gemini");
    const run = watchHighlight("https://youtu.be/x", 120).catch((e) => e);
    await vi.advanceTimersByTimeAsync(300_000);
    const err = await run;
    expect(err.code).toBe("GEMINI_OVERLOADED");
    expect(err.userMessage).toMatch(/Google's side, not Rookie's\. Rookie kept retrying for \d+ minutes/);
  });
});

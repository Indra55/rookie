import { describe, expect, it, vi } from "vitest";
import { parseClock, periodOfClock, segmentAt, UNREACHED, videoToMatch } from "@/lib/clock";
import { Match } from "@/lib/match";
import { stateFromMatchT } from "@/lib/state";
import { stakesAt } from "@/lib/stakes";
import { genericLedger } from "@/lib/fantasy";
import type { MatchBundle } from "@/lib/bundle";
import { parseScore, sanitize } from "@/lib/index/gemini-schema";
import { buildSegments, periodFor, wentToExtraTime } from "@/lib/index/segments";
import { apiClock, merge, offsetsFor } from "@/lib/index/merge";
import { buildSeries } from "@/lib/index/series";
import { bestTeam, formatOf, nameScore, normName, personScore, pickFixture, shortName, teamCode, type AfFixture } from "@/lib/index/teams";
import { assignEspnGrids, mapEspnPos, mapEspnSummary, parseEspnClock } from "@/lib/index/espn";
import { buildMirrorQuery, checkVideo, htmlBlocksEmbed, isoSeconds, parseClockText, parseSearchRenderers, scoreMirrorCandidate, youtubeId } from "@/lib/index/youtube";
import { API, G, mmss } from "./fixtures/liverpool";

describe("youtube links", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=x", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?si=abc", "dQw4w9WgXcQ"],
    ["youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("%s", (u, id) => expect(youtubeId(u)).toBe(id));
  it.each(["https://vimeo.com/123", "https://www.youtube.com/watch?v=short", "https://evil.com/watch?v=dQw4w9WgXcQ", "not a url", "https://www.youtube.com/@channel"])("rejects %s", (u) => expect(youtubeId(u)).toBeNull());
  it("reads ISO durations", () => {
    expect(isoSeconds("PT12M34S")).toBe(754);
    expect(isoSeconds("PT1H2M")).toBe(3720);
    expect(isoSeconds("PT45S")).toBe(45);
  });
  it("detects embed-disabled signals in YouTube HTML", () => {
    expect(htmlBlocksEmbed('{"playabilityStatus":{"playableInEmbed":false}}')).toBe(true);
    expect(htmlBlocksEmbed('previewPlayabilityStatus\\":{\\"status\\":\\"UNPLAYABLE\\",\\"reason\\":\\"Video unavailable\\"')).toBe(true);
    expect(htmlBlocksEmbed("Playback on other websites has been disabled by the video owner")).toBe(true);
    expect(htmlBlocksEmbed('previewPlayabilityStatus\\":{\\"status\\":\\"OK\\",\\"playableInEmbed\\":true}')).toBe(false);
    expect(htmlBlocksEmbed('{"playabilityStatus":{"playableInEmbed":true}}')).toBe(false);
  });
  it("rejects videos upfront when oEmbed or watch HTML disables embedding", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("", { status: 401 }));
    try {
      const res = await checkVideo("dQw4w9WgXcQ");
      expect(res.ok).toBe(false);
      expect(res.embeddable).toBe(false);
      expect(res.code).toBe("EMBED_DISABLED");
      expect(res.reason).toMatch(/disabled video embedding/i);
    } finally {
      spy.mockRestore();
    }
  });
  it("allows unembeddable videos when allowUnembeddable is requested", async () => {
    const spy = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("", { status: 401 })) // oEmbed blocked
      .mockResolvedValueOnce(new Response('{"lengthSeconds":"420","playabilityStatus":{"playableInEmbed":false}}', { status: 200 })) // /watch
      .mockResolvedValueOnce(new Response('previewPlayabilityStatus\\":{\\"status\\":\\"UNPLAYABLE\\"}', { status: 200 })) // /embed
      .mockResolvedValueOnce(new Response('var ytInitialData = {"contents":{"videoRenderer":{"videoId":"dQw4w9WgXcQ","title":{"runs":[{"text":"Argentina v France Final"}]},"ownerText":{"runs":[{"text":"FIFA"}]},"lengthText":{"simpleText":"7:00"}}}};</script>', { status: 200 })); // search meta recovery
    try {
      const res = await checkVideo("dQw4w9WgXcQ", { allowUnembeddable: true });
      expect(res.ok).toBe(true);
      expect(res.embeddable).toBe(false);
      expect(res.duration).toBe(420);
      expect(res.title).toBe("Argentina v France Final");
    } finally {
      spy.mockRestore();
    }
  });
  it("parses mirror search candidates and builds clean highlight queries", () => {
    expect(parseClockText("12:34")).toBe(754);
    expect(parseClockText("1:02:03")).toBe(3723);
    expect(parseClockText("LIVE")).toBeNull();
    expect(buildMirrorQuery("Argentina v France | Official 4K Extended Highlights | FIFA+")).toBe("Argentina v France Highlights");
    expect(buildMirrorQuery("Arsenal 3-1 Liverpool #PL")).toBe("Arsenal 3-1 Liverpool highlights");
    const html = '<html><script>var ytInitialData = {"x":[{"videoRenderer":{"videoId":"geIF7VCbwvY","title":{"runs":[{"text":"Argentina 3-3 France Highlights"}]},"ownerText":{"runs":[{"text":"Match Channel"}]},"lengthText":{"simpleText":"10:15"}}}]};</script></html>';
    const items = parseSearchRenderers(html);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "geIF7VCbwvY", title: "Argentina 3-3 France Highlights", channel: "Match Channel", duration: 615 });

    // Strict highlight filter rejects essays, reactions, compilations, gaming, and fan edits
    const tokens = ["argentina", "france", "world", "cup", "final", "2022"];
    expect(scoreMirrorCandidate({ id: "1", url: "", title: "The Day Kylian Mbappé Made An Entire Country Shiver", channel: "Number 9", duration: 784, thumbnail: "" }, tokens)).toBe(-1);
    expect(scoreMirrorCandidate({ id: "2", url: "", title: "Most Iconic World Cup Moments in HISTORY", channel: "Vanemas2", duration: 481, thumbnail: "" }, tokens)).toBe(-1);
    expect(scoreMirrorCandidate({ id: "3", url: "", title: "Argentina vs France Highlights REACTION!", channel: "Fan Reacts", duration: 600, thumbnail: "" }, tokens)).toBe(-1);
    expect(scoreMirrorCandidate({ id: "4", url: "", title: "Argentina vs France Highlights", channel: "Aedits", duration: 540, thumbnail: "" }, tokens)).toBe(-1);
    expect(scoreMirrorCandidate({ id: "5", url: "", title: "Argentina vs France: Full 2022 FIFA World Cup Final Highlights", channel: "ITV Sport", duration: 620, thumbnail: "" }, tokens)).toBeGreaterThan(70);
  });
  it("maps ESPN clocks, positions, and match summaries into verified fixtures", () => {
    expect(parseEspnClock("45'+2'", 2700)).toEqual({ elapsed: 45, extra: 2 });
    expect(parseEspnClock("90'+4'", 5400)).toEqual({ elapsed: 90, extra: 4 });
    expect(parseEspnClock("25'", 1492)).toEqual({ elapsed: 25, extra: null });
    expect(mapEspnPos("G")).toBe("G");
    expect(mapEspnPos("CD-L")).toBe("D");
    expect(mapEspnPos("AM")).toBe("M");
    expect(mapEspnPos("ST")).toBe("F");

    const baseFx: AfFixture = {
      fixture: { id: 704301, date: "2024-09-01T12:30Z", status: { short: "FT" } },
      league: { id: 23, name: "English Premier League", season: 2024, round: "Regular Season" },
      teams: { home: { id: 363, name: "Chelsea" }, away: { id: 384, name: "Crystal Palace" } },
      goals: { home: 1, away: 1 },
      score: {},
    };
    const mapped = mapEspnSummary(
      {
        header: { league: { name: "English Premier League" }, competitions: [{ competitors: [{ id: "363", team: { color: "144992" } }] }] },
        gameInfo: { venue: { fullName: "Stamford Bridge", address: { city: "London" } }, officials: [{ displayName: "Jarred Gillett" }] },
        keyEvents: [
          {
            type: { type: "goal", text: "Goal" },
            clock: { value: 1492, displayValue: "25'" },
            period: { number: 1 },
            team: { id: "363" },
            scoringPlay: true,
            text: "Goal! Nicolas Jackson. Assisted by Cole Palmer.",
            participants: [{ athlete: { id: "308524", displayName: "Nicolas Jackson" } }, { athlete: { id: "296395", displayName: "Cole Palmer" } }],
          },
          {
            type: { type: "yellow-card", text: "Yellow Card" },
            clock: { value: 431, displayValue: "8'" },
            period: { number: 1 },
            team: { id: "363" },
            yellowCard: true,
            text: "Pedro Neto is shown the yellow card for a bad foul.",
            participants: [{ athlete: { id: "256115", displayName: "Pedro Neto" } }],
          },
          {
            type: { type: "substitution", text: "Substitution" },
            clock: { value: 3439, displayValue: "58'" },
            period: { number: 2 },
            team: { id: "363" },
            text: "Substitution, Chelsea. Joao Felix replaces Pedro Neto.",
            participants: [{ athlete: { id: "276350", displayName: "Joao Felix" } }, { athlete: { id: "256115", displayName: "Pedro Neto" } }],
          },
        ],
        rosters: [
          {
            team: { id: "363", displayName: "Chelsea" },
            formation: "4-2-3-1",
            roster: [
              { starter: true, jersey: "1", position: { abbreviation: "G" }, athlete: { id: "108662", displayName: "Robert Sanchez" } },
              { starter: false, jersey: "14", position: { abbreviation: "F" }, athlete: { id: "276350", displayName: "Joao Felix" } },
            ],
          },
        ],
        boxscore: { teams: [{ team: { id: "363" }, statistics: [{ label: "Fouls", displayValue: "9" }] }] },
      },
      baseFx,
    );
    expect(mapped.fixture.fixture.venue?.name).toBe("Stamford Bridge");
    expect(mapped.fixture.fixture.referee).toBe("Jarred Gillett");
    expect(mapped.events).toHaveLength(3);
    expect(mapped.events[0]).toMatchObject({ type: "Goal", detail: "Normal Goal", player: { id: 308524 }, assist: { id: 296395 } });
    expect(mapped.events[1]).toMatchObject({ type: "Card", detail: "Yellow Card", comments: "bad foul" });
    expect(mapped.events[2]).toMatchObject({ type: "subst", player: { id: 276350 }, assist: { id: 256115 } });
    expect(mapped.lineups[0]).toMatchObject({ formation: "4-2-3-1" });
    expect(mapped.lineups[0].startXI[0].player).toMatchObject({ id: 108662, pos: "G", number: 1 });
    expect(mapped.stats[0].statistics[0]).toEqual({ type: "Fouls", value: "9" });

    // Formation grid coordinates (4-2-3-1 -> 1 GK, 4 DEF, 2 DM, 3 AM, 1 ST)
    const xi = Array.from({ length: 11 }, (_, i) => ({ pos: i === 0 ? "G" : i <= 4 ? "D" : i <= 9 ? "M" : "F", formationPlace: String(i + 1) }));
    const grids = assignEspnGrids(xi, "4-2-3-1");
    expect(grids[0]).toBe("1:1");
    expect(grids.slice(1, 5)).toEqual(["2:1", "2:2", "2:3", "2:4"]);
    expect(grids.slice(5, 7)).toEqual(["3:1", "3:2"]);
    expect(grids.slice(7, 10)).toEqual(["4:1", "4:2", "4:3"]);
    expect(grids[10]).toBe("5:1");
  });
});

describe("broadcast clock parsing", () => {
  it.each([
    ["23:14", 1394, null],
    ["45+2", 2700 + 90, 2700],
    ["45:00 +2:13", 2700 + 133, 2700],
    ["90+4'", 5400 + 210, 5400],
    ["105:00", 6300, null],
    ["67'", 67 * 60 - 30, null],
  ])("%s", (raw, clock, stoppageOf) => {
    const c = parseClock(raw);
    expect(c).not.toBeNull();
    expect(Math.abs(c!.clock - clock)).toBeLessThanOrEqual(30);
    expect(c!.stoppageOf).toBe(stoppageOf);
  });
  it("rejects nonsense", () => {
    expect(parseClock("")).toBeNull();
    expect(parseClock("LIV 2-1 CHE")).toBeNull();
    expect(parseClock("150:00")).toBeNull();
  });
  it("puts stoppage time in the half it belongs to", () => {
    expect(periodOfClock(2700 + 90, 2700)).toBe(1);
    expect(periodOfClock(2800, null)).toBe(2);
    expect(periodOfClock(5400 + 200, 5400)).toBe(2);
  });
  it("keeps 92:00 in the second half when there was no extra time", () => {
    expect(periodFor(5520, null, false)).toBe(2);
    expect(periodFor(5520, null, true)).toBe(3);
    expect(wentToExtraTime([{ videoT: 1, clock: "92:00" }])).toBe(false);
    expect(wentToExtraTime([{ videoT: 1, clock: "108:12" }])).toBe(true);
    expect(wentToExtraTime([], [100])).toBe(true);
  });
  it("API minutes land mid-minute, stoppage after the half", () => {
    expect(apiClock({ time: { elapsed: 13, extra: null } })).toEqual({ period: 1, clock: 750 });
    expect(apiClock({ time: { elapsed: 45, extra: 3 } })).toEqual({ period: 1, clock: 2700 + 150 });
    expect(apiClock({ time: { elapsed: 90, extra: 1 } })).toEqual({ period: 2, clock: 5430 });
    expect(apiClock({ time: { elapsed: 46, extra: null } })).toEqual({ period: 2, clock: 2730 });
    expect(apiClock({ time: { elapsed: 112, extra: null } })).toEqual({ period: 4, clock: 6690 });
  });
});

describe("sparse segments", () => {
  const samples = (from: number, to: number, clock0: number, step = 5) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => ({ videoT: from + i * step, clock: mmss(clock0 + i * step) }));
  it("finds live runs and the replays between them", () => {
    const segs = buildSegments([...samples(10, 40, 725), ...samples(70, 100, 1990), ...samples(150, 190, 3480)], 300);
    const live = segs.filter((s) => s.kind === "live");
    expect(live).toHaveLength(3);
    expect(segs[0].kind).toBe("intro");
    expect(segmentAt(55, segs).kind).toBe("replay");
    expect(live[0].period).toBe(1);
    expect(live[2].period).toBe(2);
    // the clock runs with the video inside a run
    const s = segmentAt(25, segs);
    expect(s.clockStart + (25 - s.videoStart)).toBeCloseTo(740, 0);
    // segments tile the video with no gaps
    for (let i = 1; i < segs.length; i++) expect(segs[i].videoStart).toBeCloseTo(segs[i - 1].videoEnd, 5);
    expect(segs.at(-1)!.videoEnd).toBe(300);
  });
  it("a replay that shows an earlier clock is not live play", () => {
    const segs = buildSegments([...samples(10, 40, 725), ...samples(60, 75, 700), ...samples(100, 130, 2000)], 200);
    expect(segs.filter((s) => s.kind === "live")).toHaveLength(2);
    expect(segmentAt(65, segs).kind).toBe("replay");
  });
  it("tolerates a misread sample inside a run", () => {
    const xs = samples(10, 60, 725);
    xs[4] = { videoT: xs[4].videoT, clock: "17:45" };
    const segs = buildSegments(xs, 80);
    expect(segs.filter((s) => s.kind === "live")).toHaveLength(1);
  });
  it("adds a period-5 segment for a shootout", () => {
    const segs = buildSegments([...samples(10, 40, 6800)], 300, [200, 230, 260]);
    const so = segs.find((s) => s.period === 5 && s.kind === "live")!;
    expect(so.videoStart).toBe(185);
    expect(so.clockStart).toBe(7200);
  });
  it("no clock at all still gives one segment", () => {
    expect(buildSegments([], 120)).toEqual([expect.objectContaining({ kind: "intro", videoStart: 0, videoEnd: 120 })]);
  });
});

describe("team and fixture matching", () => {
  it("normalises names", () => {
    expect(normName("Man Utd")).toBe("manchester united");
    expect(normName("Atlético de Madrid")).toBe("atletico madrid");
    expect(normName("Liverpool FC")).toBe("liverpool");
    expect(nameScore("Spurs", "Tottenham")).toBe(1);
    expect(nameScore("Bayern München", "Bayern Munich")).toBe(1);
    expect(nameScore("Real Madrid", "Real Sociedad")).toBeLessThan(0.6);
  });
  it("picks the best team from a search", () => {
    const teams = [{ id: 1, name: "Manchester City" }, { id: 2, name: "Manchester United" }, { id: 3, name: "Manchester United W", national: false }];
    expect(bestTeam("Man United", teams)?.id).toBe(2);
    expect(bestTeam("Arsenal", teams)).toBeNull();
  });
  it("short names and people", () => {
    expect(shortName("Mohamed Salah")).toBe("Salah");
    expect(shortName("M. Salah")).toBe("Salah");
    expect(shortName("Vinícius Júnior")).toBe("Vinícius");
    expect(personScore("Salah", "M. Salah")).toBeGreaterThanOrEqual(0.9);
    expect(personScore("Salah", "Mohamed Salah")).toBeGreaterThanOrEqual(0.9);
    expect(personScore("Salah", "Diaz")).toBe(0);
    expect(teamCode("Liverpool")).toBe("LIV");
    expect(teamCode("Real Madrid")).toBe("RMA");
    expect(teamCode("x", "che")).toBe("CHE");
  });
  const fx = (id: number, date: string, home: number, away: number, gh: number, ga: number, league = "Premier League", round = "Regular Season - 12", status = "FT"): AfFixture => ({
    fixture: { id, date, status: { short: status } },
    league: { id: league === "Premier League" ? 39 : 2, name: league, season: 2024, round },
    teams: { home: { id: home, name: "" }, away: { id: away, name: "" } },
    goals: { home: gh, away: ga }, score: {},
  });
  it("matches score in the highlight's orientation, most recent first", () => {
    const all = [fx(1, "2023-01-01", 40, 49, 2, 1), fx(2, "2024-11-01", 49, 40, 1, 2), fx(3, "2024-12-01", 40, 49, 0, 0), fx(4, "2025-03-01", 40, 49, 2, 1, "Premier League", "x", "NS")];
    // highlight says Liverpool (40) 2-1 Chelsea: fixtures 1 (same way round) and 2 (reversed, Chelsea home 1-2) both fit
    const p = pickFixture(all, 40, [2, 1]);
    expect(p.fixture?.fixture.id).toBe(2);
    expect(p.swapped).toBe(true);
    expect(p.alternatives.map((f) => f.fixture.id)).toEqual([1]);
    expect(pickFixture(all, 40, [3, 3]).fixture).toBeNull();
    // no score known: the latest finished one
    expect(pickFixture(all, 40, null).fixture?.fixture.id).toBe(3);
  });
  it("uses the competition to break ties", () => {
    const all = [fx(1, "2024-10-01", 40, 49, 1, 0, "UEFA Champions League", "League Stage - 3"), fx(2, "2024-11-01", 40, 49, 1, 0)];
    expect(pickFixture(all, 40, [1, 0], "Champions League").fixture?.fixture.id).toBe(1);
  });
});

describe("format detection", () => {
  const f = (round: string, status = "FT", extra: Partial<AfFixture> = {}): AfFixture => ({
    fixture: { id: 1, date: "2024-04-16T19:00:00+00:00", status: { short: status } },
    league: { id: 2, name: "UEFA Champions League", season: 2023, round },
    teams: { home: { id: 1, name: "A" }, away: { id: 2, name: "B" } }, goals: { home: 3, away: 3 }, score: {}, ...extra,
  });
  it("league rounds", () => {
    expect(formatOf(f("Regular Season - 12")).format).toBe("league");
    expect(formatOf(f("Group B - 2")).format).toBe("league");
    expect(formatOf(f("League Stage - 3")).format).toBe("league");
  });
  it("one-off knockouts and finals", () => {
    expect(formatOf(f("Final"))).toMatchObject({ format: "knockout", isFinal: true });
    expect(formatOf(f("Semi-finals"))).toMatchObject({ format: "knockout", isFinal: false });
    expect(formatOf(f("Round of 16"))).toMatchObject({ format: "knockout", isFinal: false });
    expect(formatOf(f("Mystery round", "PEN")).format).toBe("knockout");
    expect(formatOf(f("Mystery round")).format).toBe("unknown");
  });
  it("two legs, with the first leg's score for the second", () => {
    const second = f("Quarter-finals");
    const first: AfFixture = { ...f("Quarter-finals"), fixture: { id: 0, date: "2024-04-09T19:00:00+00:00", status: { short: "FT" } }, teams: { home: { id: 2, name: "B" }, away: { id: 1, name: "A" } }, goals: { home: 2, away: 1 } };
    expect(formatOf(second, [first, second])).toEqual({ format: "knockout_two_legs", isFinal: false, leg: 2, aggregate: { home: 1, away: 2 } });
    expect(formatOf(first, [first, second])).toMatchObject({ format: "knockout_two_legs", leg: 1 });
  });
});

describe("gemini sanity checks", () => {
  const s = sanitize(G, 300);
  it("drops low confidence, de-dupes within 8 s, drops replays of logged moments", () => {
    expect(s.moments.filter((m) => m.type === "goal" && m.team === "home")).toHaveLength(1);
    // 0.55 passes the 0.5 floor here; the merge's 0.6 bar for visual moments drops it later
    expect(s.moments.some((m) => m.type === "big_save")).toBe(true);
    expect(sanitize({ ...G, moments: [{ ...G.moments[0], confidence: 0.45 }] }, 300).moments).toHaveLength(0);
    expect(s.moments.some((m) => m.isReplay)).toBe(false);
  });
  it("drops moments past the end", () => {
    expect(sanitize({ ...G, moments: [{ ...G.moments[0], videoT: 400 }] }, 300).moments).toHaveLength(0);
  });
  it("a replay of a moment never logged stands in for it", () => {
    const only = sanitize({ ...G, moments: [{ videoT: 60, type: "offside", description: "", confidence: 0.8, isReplay: true, replayOf: 52 }] }, 300).moments;
    expect(only).toEqual([expect.objectContaining({ videoT: 52, isReplay: false })]);
  });
  it("reads scores", () => {
    expect(parseScore("2-1")).toEqual([2, 1]);
    expect(parseScore("1 - 1 (4-3 pens)")).toEqual([1, 1]);
    expect(parseScore(undefined)).toBeNull();
  });
});

describe("merge with API-Football", () => {
  const m = merge(sanitize(G, 300), 300, API);
  const by = (type: string, team?: string) => m.moments.filter((x) => x.type === type && (!team || x.team === team));
  it("API-Football decides what happened, Gemini where it is on screen", () => {
    const [goal] = by("goal", "home");
    expect(goal).toMatchObject({ player: 306, assist: 1001, source: "api_football", minute: 12, videoT: 30 });
    const [card] = by("card");
    expect(card).toMatchObject({ team: "away", player: 2001, card: "yellow", videoT: 80 });
    expect(by("goal", "away")[0]).toMatchObject({ player: 2002, videoT: 170 });
  });
  it("drops goals only Gemini saw, keeps visual moments it saw clearly", () => {
    expect(by("goal")).toHaveLength(2);
    expect(by("big_save")).toHaveLength(0);
    const [off] = by("offside");
    expect(off).toMatchObject({ source: "gemini", player: 307, videoT: 90 });
    expect(off.positions?.attacker).toEqual([101, 30]);
  });
  it("penalty kicks are callable a few seconds early", () => {
    const [pk] = by("penalty_kick");
    expect(pk).toMatchObject({ outcome: "Goal", callable: true, callAt: 266, player: 306 });
  });
  it("substitutions: off and on from the lineup, between the cuts when not shown", () => {
    const [sub] = by("substitution");
    expect(sub).toMatchObject({ player: 2003, on: 2004, videoT: null });
  });
  it("the moments add up to the real score, in a league match with no extra time", () => {
    const goals = m.moments.filter((x) => x.type === "goal" || (x.type === "penalty_kick" && x.outcome === "Goal"));
    expect(goals.filter((x) => x.team === "home")).toHaveLength(2);
    expect(goals.filter((x) => x.team === "away")).toHaveLength(1);
    expect(m.periodOffset["3"]).toBe(UNREACHED);
    expect(by("extra_time")).toHaveLength(0);
  });
  it("players, shapes and stats come from the lineups", () => {
    expect(m.players.find((p) => p.id === 306)).toMatchObject({ short: "Salah", team: "home", position: "Forward", starter: true });
    expect(m.shapes.map((s) => s.team)).toEqual(["home", "away"]);
    expect(m.stats?.home["Ball Possession"]).toBe("58%");
  });
  it("match time never runs backwards and moments are in order", () => {
    const ts = m.moments.map((x) => x.matchT);
    expect([...ts].sort((a, b) => a - b)).toEqual(ts);
    expect(new Set(m.moments.map((x) => x.id)).size).toBe(m.moments.length);
  });
  it("own goals count for the other side", () => {
    const og = { ...API, events: [{ ...API.events[0], team: { id: 40, name: "Liverpool" }, player: { id: 2001, name: "M. Caicedo" }, detail: "Own Goal" }], goals: { home: 1, away: 0 } };
    const [g] = merge(sanitize(G, 300), 300, og).moments.filter((x) => x.type === "goal");
    expect(g).toMatchObject({ team: "home", player: 2001, ownGoal: true });
  });
});

describe("merge without a fixture (Gemini only)", () => {
  const m = merge(sanitize(G, 300), 300, null);
  it("keeps only confident moments, all marked as Gemini's", () => {
    expect(m.moments.every((x) => x.source === "gemini")).toBe(true);
    expect(m.moments.filter((x) => x.type === "goal")).toHaveLength(3);
    expect(m.moments.some((x) => x.type === "big_save")).toBe(false);
    expect(m.players.every((p) => p.id < 0)).toBe(true);
    expect(m.moments.find((x) => x.type === "goal")!.player).toBeLessThan(0);
  });
});

describe("an indexed match runs through the app", () => {
  const merged = merge(sanitize(G, 300), 300, API);
  const series = buildSeries(merged.moments, merged.periodOffset.total, null);
  const bundle: MatchBundle = {
    id: "yt-aaaaaaaaaaa", version: 1,
    match: { home: { name: "Liverpool", code: "LIV", color: "#c8102e" }, away: { name: "Chelsea", code: "CHE", color: "#034694" }, format: "league", isFinal: false, verified: true,
      source: "youtube", credit: "test", periodOffset: merged.periodOffset, recapAt: 290, positions: "approx" },
    video: { youtubeId: "aaaaaaaaaaa", title: "t", duration: 300 },
    moments: merged.moments, segments: merged.segments, players: merged.players, series: { ...series, momentumBasis: "moments" },
    points: genericLedger(merged.moments, merged.players), shapes: merged.shapes, frames: {}, events: [], jargon: [], bios: {},
  };
  const mx = new Match(bundle);
  it("video time maps to match time and the score builds up", () => {
    expect(videoToMatch(mx, 25).period).toBe(1);
    const end = stateFromMatchT(mx, mx.totalT);
    expect(end.score).toEqual({ home: 2, away: 1 });
  });
  it("league stakes talk about points, not extra time", () => {
    const s = stateFromMatchT(mx, merged.moments.find((x) => x.type === "goal" && x.team === "away")!.matchT + 1);
    const text = JSON.stringify(stakesAt(mx, s, "en"));
    expect(text).toMatch(/point/i);
    expect(text).not.toMatch(/extra time|penalt/i);
  });
  it("fantasy points come from the generic events", () => {
    const salah = bundle.points.filter((p) => p.pl === 306).reduce((s, p) => s + p.pts, 0);
    expect(salah).toBeGreaterThan(50);
  });
  it("series cover the match", () => {
    expect(series.tension.length).toBe(Math.ceil(merged.periodOffset.total / 60));
    expect(Math.max(...series.tension)).toBe(1);
  });
  it("offsets for an extra-time match", () => {
    const o = offsetsFor({ 1: 2850, 2: 5650, 3: 6400, 4: 7300 }, 4);
    expect(o["2"]).toBe(150);
    expect(o["3"]).toBe(400);
    expect(o["5"]).toBe(UNREACHED);
  });
});

describe("gemini error messages", async () => {
  const { explain } = await import("@/lib/index/gemini");
  it("a 503 'UNAVAILABLE' is Google overloaded and transient, not a private video", () => {
    const e = explain(new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'));
    expect(e.userMessage).toMatch(/\(error 503\).*Google.s side/);
    expect(e.code).toBe("GEMINI_OVERLOADED");
    expect(e.transient).toBe(true);
  });
  it("a 403 is a video the AI can't open, not worth retrying", () => {
    const e = explain(Object.assign(new Error("permission denied"), { status: 403 }));
    expect(e.retryable).toBe(false);
  });
  it("quota is per model on the free tier, so it moves on to the next model", () => {
    const e = explain(new Error('{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}'));
    expect(e.transient).toBe(true);
    expect(e.code).toBe("GEMINI_QUOTA");
  });
});

describe("gemini model errors", async () => {
  const { explain } = await import("@/lib/index/gemini");
  it("an unknown model is not blamed on the video", () => {
    const e = explain(new Error('{"error":{"code":404,"message":"models/gemini-x is not found for API version v1","status":"NOT_FOUND"}}'));
    expect(e.transient).toBe(true);
    expect(e.userMessage).not.toMatch(/public/);
  });
});

describe("people", () => {
  it("a shared first name is not the same player", () => {
    expect(personScore("Salem Aldawsari", "Salem Alshehri")).toBe(0);
    expect(personScore("Aldawsari", "Salem Al-Dawsari")).toBeGreaterThan(0);
  });
});

describe("no clock on screen", () => {
  const noClock = { ...G, clockSamples: [], moments: G.moments.map((m) => ({ ...m, clock: undefined })) };
  const m = merge(sanitize(noClock, 300), 300, API);
  it("pairs API events with what Gemini saw, in order, and builds the clock from them", () => {
    const goals = m.moments.filter((x) => x.type === "goal" || x.type === "penalty_kick");
    expect(goals.map((x) => x.videoT)).toEqual([30, 170, 270]);
    expect(m.moments.find((x) => x.type === "card")!.videoT).toBe(80);
    expect(m.segments.filter((s) => s.kind === "live").length).toBeGreaterThanOrEqual(3);
  });
  it("the score moves as the video plays", () => {
    const mx = new Match({ ...({} as MatchBundle), id: "yt-x", match: { periodOffset: m.periodOffset } as MatchBundle["match"], moments: m.moments, segments: m.segments, players: m.players });
    const at = (v: number) => stateFromMatchT(mx, videoToMatch(mx, v).matchT).score;
    expect(at(20)).toEqual({ home: 0, away: 0 });
    expect(at(40)).toEqual({ home: 1, away: 0 });
    expect(at(200)).toEqual({ home: 1, away: 1 });
    expect(at(299)).toEqual({ home: 2, away: 1 });
  });
});

describe("a highlight that stops before the last goals", () => {
  const cut = { ...G, clockSamples: G.clockSamples.filter((s) => s.videoT < 200), moments: G.moments.filter((m) => m.videoT < 200) };
  const m = merge(sanitize(cut, 300), 300, API);
  it("the final score holds by the end of the video", () => {
    const mx = new Match({ ...({} as MatchBundle), id: "yt-x", match: { periodOffset: m.periodOffset } as MatchBundle["match"], moments: m.moments, segments: m.segments, players: m.players });
    const at = (v: number) => stateFromMatchT(mx, videoToMatch(mx, v).matchT).score;
    expect(at(195)).toEqual({ home: 1, away: 1 });
    expect(at(299.5)).toEqual({ home: 2, away: 1 });
    expect(m.segments.at(-1)).toMatchObject({ kind: "post", period: 2 });
  });
});

describe("no clock and no fixture", () => {
  const noClock = { ...G, clockSamples: [], moments: G.moments.map((m) => ({ ...m, clock: undefined })) };
  const m = merge(sanitize(noClock, 300), 300, null);
  const mx = new Match({ ...({} as MatchBundle), id: "yt-x", match: { periodOffset: m.periodOffset, clockKnown: m.clockKnown, format: "unknown", home: { name: "Liverpool", code: "LIV", color: "#c8102e" }, away: { name: "Chelsea", code: "CHE", color: "#034694" } } as MatchBundle["match"], moments: m.moments, segments: m.segments, players: m.players });
  it("match time runs with the video, so nothing is spoiled up front", () => {
    expect(m.clockKnown).toBe(false);
    const at = (v: number) => stateFromMatchT(mx, videoToMatch(mx, v).matchT).score;
    expect(at(5)).toEqual({ home: 0, away: 0 });
    expect(at(100)).toEqual({ home: 1, away: 0 });
    expect(at(299)).toEqual({ home: 2, away: 2 });
  });
  it("minutes are hidden, not made up", () => {
    expect(mx.minuteOf(m.moments[0])).toBe("");
    expect(JSON.stringify(stakesAt(mx, stateFromMatchT(mx, 100), "en"))).not.toMatch(/minutes? left/);
  });
});

describe("gemini positions come as MM:SS", async () => {
  const { mmss, fromWire } = await import("@/lib/index/gemini-schema");
  it("parses video positions", () => {
    expect(mmss("01:27")).toBe(87);
    expect(mmss("1:27")).toBe(87);
    expect(mmss("1:02:03")).toBe(3723);
    expect(mmss("87")).toBe(87);
    expect(mmss("87s")).toBe(87);
    expect(mmss("soon")).toBeNaN();
  });
  it("converts the wire answer to seconds and drops what doesn't parse", () => {
    const g = fromWire({
      match: G.match,
      clockSamples: [{ at: "00:06", clock: "01:35" }, { at: "?", clock: "02:00" }],
      moments: [{ at: "01:27", type: "penalty_awarded", team: "away", description: "Gavi fouled", confidence: 0.9 }, { at: "01:40", type: "goal", description: "replay", confidence: 0.9, isReplay: true, replayOf: "01:37" }],
    }, 249);
    expect(g.clockSamples).toEqual([{ videoT: 6, clock: "01:35" }]);
    expect(g.moments.map((m) => [m.videoT, m.replayOf])).toEqual([[87, undefined], [100, 97]]);
    expect(g.video.durationSeconds).toBe(249);
  });
});

describe("a clock that keeps running in added time", () => {
  it("reads '51:19 +9' as first-half added time", () => {
    expect(parseClock("51:19 +9")).toEqual({ clock: 51 * 60 + 19, stoppageOf: 2700 });
    expect(parseClock("95:15 +8")).toEqual({ clock: 95 * 60 + 15, stoppageOf: 5400 });
    expect(parseClock("70:00 +3")).toBeNull();
  });
  it("bare readings next to it stay in the first half, and the second half that follows is live", () => {
    const samples = [
      { videoT: 111, clock: "38:31" }, { videoT: 133, clock: "51:19 +9" }, { videoT: 138, clock: "51:24" },
      { videoT: 143, clock: "54:21 +9" }, { videoT: 150, clock: "54:28" }, { videoT: 167, clock: "46:50" }, { videoT: 172, clock: "46:55" }, { videoT: 180, clock: "47:26" },
    ];
    const segs = buildSegments(samples, 249, [], false);
    expect(segmentAt(135, segs)).toMatchObject({ kind: "live", period: 1 });
    expect(segmentAt(170, segs)).toMatchObject({ kind: "live", period: 2 });
  });
});

describe("events Gemini skipped, found when asked by name", () => {
  // Gemini logged nothing for Palmer's goal or the penalty
  const thin = { ...G, clockSamples: G.clockSamples.filter((c) => c.videoT < 150), moments: G.moments.filter((m) => m.videoT < 150) };
  const first = merge(sanitize(thin, 300), 300, API);
  it("the merge lists them for the locate pass", () => {
    expect(first.unplaced.map((u) => u.minute)).toEqual(["59'", "89'"]);
    expect(first.unplaced[1].what).toMatch(/Penalty.*Salah.*Liverpool/);
  });
  it("and places them where Gemini says", () => {
    const again = merge(sanitize(thin, 300), 300, API, new Map(first.unplaced.map((u, i) => [u.id, { videoT: [171, 271][i], confidence: 0.9 }])));
    expect(again.moments.find((m) => m.type === "goal" && m.team === "away")!.videoT).toBe(171);
    expect(again.moments.find((m) => m.type === "penalty_kick")).toMatchObject({ videoT: 271, callable: true, callAt: 267 });
    expect(again.unplaced).toHaveLength(0);
  });
});

describe("two goals near a cut keep their order", () => {
  // Gemini's real readings from the 2024 Champions League final highlight: Carvajal's goal sits right before a cut
  const ucl = {
    video: { durationSeconds: 122 }, match: { home: "Dortmund", away: "Real Madrid", colors: { home: "#fde100", away: "#ffffff" } },
    clockSamples: [[62, "27:14"], [69, "40:45"], [76, "43:23"], [81, "62:25"], [87, "73:05"], [92, "80:37"], [99, "82:06"], [107, "86:43"]].map(([v, c]) => ({ videoT: v as number, clock: c as string })),
    moments: [
      { videoT: 90, type: "goal" as const, team: "away" as const, player: "Dani Carvajal", description: "", confidence: 0.98 },
      { videoT: 104, type: "goal" as const, team: "away" as const, player: "Vinícius Júnior", description: "", confidence: 0.98 },
    ],
  };
  const ev = (elapsed: number, id: number, name: string) => ({ time: { elapsed, extra: null }, team: { id: 2, name: "Real Madrid" }, player: { id, name }, assist: { id: null, name: null }, type: "Goal", detail: "Normal Goal", comments: null });
  const api = { homeId: 1, awayId: 2, goals: { home: 0, away: 2 }, extraTime: false, stats: [], lineups: [], events: [ev(74, 10, "D. Carvajal"), ev(83, 11, "Vinícius Júnior")] };
  it("Carvajal is the first goal on the video, Vinícius the second", () => {
    const m = merge(sanitize(ucl, 122), 122, api);
    const goals = m.moments.filter((x) => x.type === "goal");
    expect(goals.map((x) => [x.player, x.videoT])).toEqual([[10, 90], [11, 104]]);
  });
});

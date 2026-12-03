import type { Match } from "./match";
import type { Lang, MatchState, Team } from "./types";

export interface Stakes { code: string; leader: Team | null; need: number; minutesLeft: number; next: string; line: string }

const T = (lang: Lang, en: string, hi: string) => (lang === "hi" ? hi : en);
const goals = (n: number) => `${n} goal${n > 1 ? "s" : ""}`;

/**
 * What each team needs, by competition format:
 * - knockout: level at 90 -> extra time, level at 120 -> penalties, level after five each -> sudden death
 * - knockout_two_legs: the same on aggregate when the first leg is known; a first leg has no extra time
 * - league: a draw is a result, talk about points
 * - unknown: only the score and the time left
 */
export function stakesAt(mx: Match, s: MatchState, lang: Lang = "en"): Stakes {
  const info = mx.info, name = mx.teamName;
  if (s.period === 5 || s.kicks.length) return shootout(mx, s, lang);

  const leg = info.format === "knockout_two_legs" ? (info.leg ?? (info.aggregate ? 2 : null)) : null;
  const knockout = info.format === "knockout" || (info.format === "knockout_two_legs" && leg !== 1);
  const agg = leg === 2 && info.aggregate ? { home: s.score.home + info.aggregate.home, away: s.score.away + info.aggregate.away } : s.score;
  const diff = agg.home - agg.away;
  const leader: Team | null = diff > 0 ? "home" : diff < 0 ? "away" : null;
  const need = Math.abs(diff);
  const p = s.period;
  const end = knockout && p >= 3 ? 7200 : 5400;
  const left = Math.max(0, Math.ceil((end - s.clock) / 60));
  const stoppage = s.clock >= end;
  const time = !mx.clockKnown ? T(lang, "the clock isn't shown in this video", "is video mein clock nahi dikhti")
    : stoppage ? T(lang, "only added time left", "sirf added time bacha hai") : T(lang, `${left} minute${left === 1 ? "" : "s"} left`, `${left} minute baaki`);
  const hi = Math.max(s.score.home, s.score.away), lo = Math.min(s.score.home, s.score.away);
  const aggNote = leg === 2 ? T(lang, ` (${agg.home}-${agg.away} on aggregate)`, ` (aggregate ${agg.home}-${agg.away})`) : "";

  if (knockout) {
    const next = p <= 2 ? T(lang, "Level at 90? Extra time.", "90 pe barabar? Extra time.") : T(lang, "Level at 120? Penalties.", "120 pe barabar? Penalties.");
    const noteTwoLegs = info.format === "knockout_two_legs" && leg == null ? T(lang, " The first leg counts too, and Rookie doesn't have that score.", " Pehle leg ka score bhi count hota hai, jo Rookie ke paas nahi hai.") : "";
    if (!leader) {
      const then = p <= 2 ? "extra time" : T(lang, "a penalty shootout", "penalty shootout");
      const level = leg === 2 ? T(lang, `Level on aggregate at ${agg.home}-${agg.away}`, `Aggregate ${agg.home}-${agg.away} barabar`) : T(lang, `Level at ${s.score.home}-${s.score.away}`, `${s.score.home}-${s.score.away} barabar`);
      return { code: "level", leader, need: 1, minutesLeft: left, next,
        line: T(lang, `${level}, ${time}. If it stays like this, it goes to ${then}.`, `${level}, ${time}. Aisa hi raha toh ${then}.`) + noteTwoLegs };
    }
    const chaser = mx.other(leader);
    const ahead = leg === 2 ? T(lang, `${name(leader)} lead ${Math.max(agg.home, agg.away)}-${Math.min(agg.home, agg.away)} on aggregate`, `${name(leader)} aggregate mein ${Math.max(agg.home, agg.away)}-${Math.min(agg.home, agg.away)} se aage`)
      : T(lang, `${name(leader)} lead ${hi}-${lo}`, `${name(leader)} ${hi}-${lo} se aage`);
    return { code: "chasing", leader, need, minutesLeft: left, next,
      line: T(lang,
        `${ahead}, ${time}. ${name(chaser)} need ${goals(need)} to stay alive.`,
        `${ahead}, ${time}. ${name(chaser)} ko bachne ke liye ${need} goal chahiye.`) + noteTwoLegs };
  }

  if (info.format === "league") {
    const next = T(lang, "Win: 3 points. Draw: 1 point each.", "Jeet: 3 points. Draw: dono ko 1 point.");
    if (!leader) return { code: "level", leader, need: 1, minutesLeft: left, next,
      line: T(lang, `Level at ${s.score.home}-${s.score.away}, ${time}. A draw gives each team 1 point.`, `${s.score.home}-${s.score.away} barabar, ${time}. Draw hua toh dono ko 1 point.`) };
    const chaser = mx.other(leader);
    return { code: "chasing", leader, need, minutesLeft: left, next,
      line: T(lang,
        `${name(leader)} lead ${hi}-${lo}, ${time}. That's 3 points for them if it stays this way. ${name(chaser)} need ${goals(need)} to get a draw.`,
        `${name(leader)} ${hi}-${lo} se aage, ${time}. Aisa hi raha toh 3 points unke. ${name(chaser)} ko draw ke liye ${need} goal chahiye.`) };
  }

  // first legs and unknown formats: no assumptions about what comes after
  const next = leg === 1 ? T(lang, "There's a second leg still to come.", "Abhi doosra leg baaki hai.") : T(lang, "Watch the clock and the score.", "Clock aur score pe nazar rakho.");
  if (!leader) return { code: "level", leader, need: 1, minutesLeft: left, next,
    line: T(lang, `Level at ${s.score.home}-${s.score.away}, ${time}.`, `${s.score.home}-${s.score.away} barabar, ${time}.`) + (leg === 1 ? ` ${next}` : "") };
  return { code: "chasing", leader, need, minutesLeft: left, next,
    line: T(lang, `${name(leader)} lead ${hi}-${lo}, ${time}.`, `${name(leader)} ${hi}-${lo} se aage, ${time}.`) + aggNote };
}

function shootout(mx: Match, s: MatchState, lang: Lang): Stakes {
  const name = mx.teamName, info = mx.info;
  const prize = info.isFinal && /world cup/i.test(info.competition ?? "")
    ? { won: (t: string) => T(lang, `${t} are world champions.`, `${t} world champion.`), kick: T(lang, "they win the World Cup", "toh World Cup unka") }
    : info.isFinal
      ? { won: (t: string) => T(lang, `${t} win the final.`, `${t} ne final jeeta.`), kick: T(lang, "they win the final", "toh final unka") }
      : { won: (t: string) => T(lang, `${t} go through.`, `${t} aage badh gaye.`), kick: T(lang, "they go through", "toh woh aage") };
  const done = { home: s.kicks.filter((k) => k.team === "home").length, away: s.kicks.filter((k) => k.team === "away").length };
  if (s.finished) {
    const w: Team = s.pens.home > s.pens.away ? "home" : "away";
    const hi = Math.max(s.pens.home, s.pens.away), lo = Math.min(s.pens.home, s.pens.away);
    return { code: "over", leader: w, need: 0, minutesLeft: 0, next: T(lang, "It's over", "Khatam"),
      line: `${prize.won(name(w))} ${T(lang, `They won the shootout ${hi}-${lo}.`, `Shootout ${hi}-${lo} se jeeta.`)}` };
  }
  // the team that went first is the one with more kicks, or either when level
  const first: Team = s.kicks[0]?.team ?? "away";
  const turn: Team = done.home === done.away ? first : done.home < done.away ? "home" : "away";
  const winsIt = wouldWin(mx, s.pens, done, turn, true), losesIt = wouldWin(mx, s.pens, done, turn, false);
  const line = winsIt
    ? T(lang, `${name(turn)} kick next. Score this and ${prize.kick}.`, `Ab ${name(turn)} ki kick. Yeh goal, ${prize.kick}.`)
    : losesIt
      ? T(lang, `${name(turn)} must score this one or they lose.`, `${name(turn)} ko yeh score karna hi hai, warna haar.`)
      : T(lang, `Shootout: ${name("home")} ${s.pens.home}, ${name("away")} ${s.pens.away}. Best of five kicks each.`, `Shootout: ${name("home")} ${s.pens.home}, ${name("away")} ${s.pens.away}. Dono ko paanch kicks.`);
  return { code: winsIt ? "kick_to_win" : losesIt ? "kick_to_survive" : "shootout", leader: s.pens.home === s.pens.away ? null : s.pens.home > s.pens.away ? "home" : "away", need: 0, minutesLeft: 0, next: T(lang, "Sudden death if level after five", "Paanch ke baad barabar toh sudden death"), line };
}

/** If `turn` scores (or misses) the next kick, does the shootout end there? */
function wouldWin(mx: Match, pens: Record<Team, number>, done: Record<Team, number>, turn: Team, scored: boolean): boolean {
  const opp = mx.other(turn);
  const mine = pens[turn] + (scored ? 1 : 0), myDone = done[turn] + 1;
  if (myDone > 5 || done[opp] > 5) return myDone === done[opp] && (scored ? mine > pens[opp] : mine < pens[opp]);
  return scored ? mine > pens[opp] + (5 - done[opp]) : pens[opp] > mine + (5 - myDone);
}

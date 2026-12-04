import type { Match } from "./match";
import { xgPlain } from "./moments";
import type { Frame, Lang, Level, Moment, Team, XY } from "./types";

/**
 * Telestrator scenes. Code owns the geometry, the model only picks which element to reveal when
 * and what to say. Pitch is 120 x 80 with the attacking team going left to right.
 *
 * Three qualities, never mixed in one scene:
 * - real: StatsBomb freeze frames (featured match)
 * - approx: positions Gemini read off the video. Same builders, no exact distances.
 * - schematic: no positions at all. A clean generic diagram with the real names. Labelled "illustration".
 */
export type El =
  | { kind: "players"; side: "att" | "def"; dots: Frame[] }
  | { kind: "dot"; at: XY; side: "att" | "def"; label?: string; pl?: number; ghost?: boolean; gk?: boolean }
  | { kind: "ball"; at: XY }
  | { kind: "arrow"; from: XY; to: XY; dashed?: boolean }
  | { kind: "chain"; legs: { from: XY; to: XY; label?: string }[] }
  | { kind: "vline"; x: number; label?: string }
  | { kind: "gap"; from: number; to: number; y: number; label: string }
  | { kind: "zone"; box: "penalty_area"; inside: boolean }
  | { kind: "ring"; at: XY; label?: string }
  | { kind: "meter"; value: number; label: string; tone: "xg" | "card" }
  | { kind: "goalmouth"; at: XY };

export type PositionsQuality = "real" | "approx" | "schematic";
export interface Scene { momentId: string; attack: Team; quality: PositionsQuality; elements: Record<string, El & { desc: string }>; facts: Record<string, string | number> }
export interface Step { say: string; show: string[]; focus: string | null }
export interface Script { title: string; steps: Step[]; takeaway: string; concept: string }

const M = 105 / 120; // StatsBomb units to metres (length)
const PEN_SPOT: XY = [108, 40];
const inBox = ([x, y]: XY) => x >= 102 && y >= 18 && y <= 62;
const d = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const clampXY = ([x, y]: XY): XY => [Math.max(0, Math.min(120, x)), Math.max(0, Math.min(80, y))];
/** Is p inside the triangle from the shooter to the two posts? */
const inCone = (p: XY, from: XY) => {
  const [a, b, c] = [from, [120, 36] as XY, [120, 44] as XY];
  const sgn = (p1: XY, p2: XY, p3: XY) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const d1 = sgn(p, a, b), d2 = sgn(p, b, c), d3 = sgn(p, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};
const nearest = (dots: Frame[], at: XY) => dots.reduce((b, f) => (d(f.at, at) < d(b.at, at) ? f : b), dots[0]);

export function qualityOf(mx: Match, m: Moment): PositionsQuality {
  if ((mx.b.frames[m.id]?.length ?? 0) > 0 || (m.source ?? "statsbomb") === "statsbomb") return "real";
  return m.positions && Object.keys(m.positions).length ? "approx" : "schematic";
}

export function buildScene(mx: Match, m: Moment): Scene | null {
  const attack: Team = (m.type === "card" && !m.dive && m.team ? mx.other(m.team) : m.team) ?? "home";
  const quality = qualityOf(mx, m);
  const scene = quality === "real" ? realScene(mx, m) : drawnScene(mx, m, quality);
  return scene ? { momentId: m.id, attack, quality, ...scene } : null;
}

type Body = Pick<Scene, "elements" | "facts">;

function realScene(mx: Match, m: Moment): Body | null {
  const short = mx.short, teamName = mx.teamName;
  const ff = mx.b.frames[m.id] ?? [];
  const att = ff.filter((f) => f.side === "att" && !f.actor), def = ff.filter((f) => f.side === "def");
  const E: Scene["elements"] = {};
  const facts: Scene["facts"] = {};
  const crowd = () => {
    if (att.length) E.attackers = { kind: "players", side: "att", dots: att, desc: `${teamName(m.team)} players around the ball` };
    if (def.length) E.defenders = { kind: "players", side: "def", dots: def, desc: "the defending team" };
  };

  switch (m.type) {
    case "offside": {
      const passer = ff.find((f) => f.actor);
      const mates = ff.filter((f) => f.side === "att" && !f.actor);
      if (!passer || !mates.length || !def.length) return null;
      const target = m.endLocation ? mates.filter((f) => f.at[0] > passer.at[0]).sort((a, b) => b.at[0] - a.at[0])[0] ?? nearest(mates, m.endLocation) : mates.sort((a, b) => b.at[0] - a.at[0])[0];
      const xs = def.map((f) => f.at[0]).sort((a, b) => b - a);
      const keeperSeen = def.some((f) => f.gk);
      const line = keeperSeen ? xs[1] : xs[0]; // second-last defender; if the keeper is off camera, the deepest visible defender is second-last
      const gap = (target.at[0] - line) * M;
      crowd();
      E.passer = { kind: "dot", at: passer.at, side: "att", label: short(m.passer), pl: m.passer, desc: `${short(m.passer)}, who plays the pass` };
      E.attacker = { kind: "dot", at: target.at, side: "att", label: short(m.player), pl: m.player ?? undefined, desc: `${short(m.player)}, the player the pass is meant for` };
      E.last_defender = { kind: "ring", at: def.find((f) => f.at[0] === line)!.at, label: "2nd-last defender", desc: "the second-last defender (the keeper usually counts as the last)" };
      E.offside_line = { kind: "vline", x: line, label: "Offside line", desc: "the offside line, level with the second-last defender" };
      E.ball_path = { kind: "arrow", from: passer.at, to: m.endLocation ?? target.at, dashed: true, desc: "the pass" };
      if (gap > 0.05) E.gap = { kind: "gap", from: line, to: target.at[0], y: target.at[1], label: `${gap.toFixed(1)} m`, desc: `the gap: ${gap.toFixed(1)} metres beyond the line (a 360 snapshot, so treat it as approximate)` };
      E.ghost_attacker = { kind: "dot", at: [line - 0.6, target.at[1]], side: "att", ghost: true, desc: "where he needed to be to stay onside" };
      facts.metres_offside = gap < 1.5 ? (gap < 0.5 ? "less than half a metre" : "about a metre") : `${gap.toFixed(1)} metres`;
      break;
    }
    case "goal": case "big_chance": case "big_save": {
      if (!m.location) return null;
      const keeper = def.find((f) => f.gk);
      const others = def.filter((f) => !f.gk);
      if (att.length) E.attackers = { kind: "players", side: "att", dots: att, desc: `${teamName(m.team)} teammates when the shot is hit` };
      if (others.length) E.defenders = { kind: "players", side: "def", dots: others, desc: "defenders between the ball and the goal" };
      if (keeper) E.keeper = { kind: "dot", at: keeper.at, side: "def", gk: true, label: "GK", pl: keeper.pl, desc: "the goalkeeper" };
      if (m.chain?.length) E.build_up = { kind: "chain", legs: m.chain.map((c) => ({ from: c.from, to: c.to, label: short(c.pl) })), desc: `the passes that built the move: ${m.chain.map((c) => short(c.pl)).join(", ")}` };
      E.shooter = { kind: "dot", at: m.location, side: "att", label: short(m.player), pl: m.player ?? undefined, desc: `${short(m.player)} at the moment of the shot` };
      E.shot = { kind: "arrow", from: m.location, to: m.endLocation ?? [120, 40], desc: `the shot (${m.outcome})` };
      const xg = m.xg ?? 0;
      E.xg_meter = { kind: "meter", value: xg, label: `xG ${xg.toFixed(2)}`, tone: "xg", desc: `xG ${xg.toFixed(2)}: a shot like this goes in about ${xgPlain(xg, "en")}` };
      const blockers = others.filter((f) => inCone(f.at, m.location!)).length;
      facts.xg = xg; facts.defenders_between_ball_and_goal = blockers; facts.distance_m = Math.round(d(m.location, [120, 40]) * M);
      if (m.assist) facts.assist = short(m.assist);
      break;
    }
    case "penalty_awarded": case "card": case "advantage": {
      if (!m.location) return null;
      crowd();
      foulElements(mx, m, m.location, E, facts, true);
      break;
    }
    case "free_kick": {
      if (!m.location) return null;
      crowd();
      freeKickElements(mx, m, m.location, m.endLocation, E, facts, true);
      break;
    }
    case "penalty_kick": case "shootout_kick": penaltyElements(m, E); break;
    default: return null;
  }
  return { elements: E, facts };
}

function foulElements(mx: Match, m: Moment, at: XY, E: Scene["elements"], facts: Scene["facts"], real: boolean) {
  const victim = m.type === "card" ? m.fouled : m.player;
  E.foul_spot = { kind: "ring", at, label: m.handball ? "Handball" : "Foul", desc: m.handball ? "where the ball hit the arm" : "where the foul happened" };
  if (real ? m.type !== "card" || at[0] > 96 : m.type === "penalty_awarded") {
    // a penalty is by definition a foul in the box, whatever a drawn spot says
    const inside = real ? inBox(at) : true;
    E.box = { kind: "zone", box: "penalty_area", inside, desc: inside ? "the penalty area: the foul is inside it" : "the penalty area: the foul is outside it" };
    facts.inside_box = inside ? "yes" : "no";
  }
  if (m.type === "penalty_awarded") E.penalty_spot = { kind: "dot", at: PEN_SPOT, side: "att", ghost: true, label: "11 m", desc: "the penalty spot, 11 metres out" };
  if (m.type === "card") {
    const red = m.card !== "yellow";
    E.severity = { kind: "meter", value: red ? 1 : 0.5, label: red ? "Red: sent off" : "Yellow: a warning", tone: "card", desc: "how serious it is" };
  }
  if (m.type === "advantage") E.play_on = { kind: "arrow", from: at, to: [Math.min(at[0] + 18, 116), at[1]], desc: "the attack carrying on" };
  if (victim) facts.fouled = mx.short(victim);
}

function penaltyElements(m: Moment, E: Scene["elements"]) {
  E.spot = { kind: "ball", at: PEN_SPOT, desc: "the ball on the penalty spot, 11 metres out" };
  E.keeper = { kind: "dot", at: [119.5, 40], side: "def", gk: true, label: "GK", desc: "the keeper, who must keep a foot on his line" };
  E.shot = { kind: "arrow", from: PEN_SPOT, to: m.endLocation ?? [120, m.outcome === "Goal" ? 37.5 : 33], desc: `the kick (${m.outcome ?? "taken"})` };
  E.goalmouth = { kind: "goalmouth", at: m.endLocation ?? [120, m.outcome === "Goal" ? 37.5 : 33], desc: "where the ball went" };
  E.odds = { kind: "meter", value: 0.78, label: "About 8 in 10 go in", tone: "xg", desc: "penalties go in about 8 times out of 10" };
}

function freeKickElements(mx: Match, m: Moment, at: XY, endAt: XY | null | undefined, E: Scene["elements"], facts: Scene["facts"], real: boolean) {
  const short = mx.short;
  const toGoal = [120 - at[0], 40 - at[1]] as const;
  const distUnits = Math.hypot(toGoal[0], toGoal[1]) || 1;
  // 9.15 metres = ~10.46 StatsBomb units along the line toward goal
  const step = Math.min(10.5, distUnits * 0.55);
  const ux = toGoal[0] / distUnits, uy = toGoal[1] / distUnits;
  const wx = at[0] + ux * step, wy = at[1] + uy * step;
  // Perpendicular vector for a 3-player defensive wall
  const px = -uy, py = ux;

  E.foul_spot = { kind: "ring", at, label: "Free kick", desc: "where the foul happened, outside the penalty area" };
  E.box = { kind: "zone", box: "penalty_area", inside: false, desc: "the penalty area: the foul is outside it, so it is a free kick and not a penalty" };
  E.taker = { kind: "dot", at, side: "att", label: m.player != null ? short(m.player) : "Taker", pl: m.player ?? undefined, desc: m.player != null ? `${short(m.player)}, who takes the free kick` : "the player taking the free kick" };
  if (!E.defenders) {
    E.defenders = {
      kind: "players",
      side: "def",
      dots: [
        { at: clampXY([wx - px * 2.2, wy - py * 2.2]), side: "def" },
        { at: clampXY([wx, wy]), side: "def" },
        { at: clampXY([wx + px * 2.2, wy + py * 2.2]), side: "def" },
        { at: [118.5, 40], side: "def", gk: true },
      ],
      desc: "defenders standing 9.15 metres away (often forming a wall) and the keeper",
    };
  }
  E.wall_line = { kind: "ring", at: clampXY([wx, wy]), label: "9.15 m away", desc: "the 9.15-metre distance defenders must keep before the kick is taken" };
  const target = clampXY(endAt ?? [115, 40]);
  E.kick = { kind: "arrow", from: at, to: target, dashed: target[0] < 119, desc: target[0] >= 119 ? "the free kick aimed straight at goal" : "the free kick whipped into the danger area for teammates" };
  facts.inside_box = "no";
  facts.required_defender_distance = "9.15 metres";
  if (real) facts.distance_m = Math.round(distUnits * M);
}

/**
 * Indexed matches: the same elements, placed from Gemini's approximate positions when it gave them,
 * otherwise from a fixed generic layout. Distances are never measured off these.
 */
function drawnScene(mx: Match, m: Moment, quality: PositionsQuality): Body | null {
  const short = mx.short, teamName = mx.teamName;
  const P = m.positions ?? {};
  const approx = quality === "approx";
  const E: Scene["elements"] = {};
  const facts: Scene["facts"] = { positions: approx ? "approximate, read off the video" : "an illustration, not real positions" };
  const who = m.player != null ? short(m.player) : "the attacker";
  switch (m.type) {
    case "offside": {
      const target = clampXY(P.attacker ?? [100, 42]);
      const lastDef = clampXY(P.lastDefender ?? [target[0] - 3, target[1] + 9]);
      const ball = clampXY(P.ball ?? [Math.max(40, lastDef[0] - 26), 52]);
      const line = Math.min(lastDef[0], target[0] - 0.8);
      E.defenders = { kind: "players", side: "def", desc: "the defending team", dots: [
        { at: [line + 0.4, Math.max(8, lastDef[1] - 18)], side: "def" }, { at: lastDef, side: "def" }, { at: [line - 2.5, Math.min(72, lastDef[1] + 14)], side: "def" }, { at: [118, 40], side: "def", gk: true }] };
      E.passer = { kind: "dot", at: ball, side: "att", label: m.passer ? short(m.passer) : "Pass", pl: m.passer, desc: m.passer ? `${short(m.passer)}, who plays the pass` : "where the pass is played from" };
      E.attacker = { kind: "dot", at: target, side: "att", label: m.player != null ? short(m.player) : undefined, pl: m.player ?? undefined, desc: `${who}, the player the pass is meant for` };
      E.last_defender = { kind: "ring", at: lastDef, label: "2nd-last defender", desc: "the second-last defender (the keeper usually counts as the last)" };
      E.offside_line = { kind: "vline", x: line, label: "Offside line", desc: "the offside line, level with the second-last defender" };
      E.ball_path = { kind: "arrow", from: ball, to: target, dashed: true, desc: "the pass" };
      E.ghost_attacker = { kind: "dot", at: [line - 0.6, target[1]], side: "att", ghost: true, desc: "where he needed to be to stay onside" };
      break;
    }
    case "goal": case "big_chance": case "big_save": {
      const shooter = clampXY(P.attacker ?? P.ball ?? [104, 33]);
      const target: XY = m.type === "goal" ? [120, 38] : m.type === "big_save" ? [119, 39] : [121, 31];
      E.defenders = { kind: "players", side: "def", desc: "defenders near the ball", dots: [
        { at: clampXY(P.lastDefender ?? [shooter[0] + 4, shooter[1] + 5]), side: "def" }, { at: [Math.min(116, shooter[0] + 7), shooter[1] - 6], side: "def" }] };
      E.keeper = { kind: "dot", at: [118, 40], side: "def", gk: true, label: "GK", desc: "the goalkeeper" };
      E.shooter = { kind: "dot", at: shooter, side: "att", label: m.player != null ? short(m.player) : undefined, pl: m.player ?? undefined, desc: `${who} at the moment of the shot` };
      E.shot = { kind: "arrow", from: shooter, to: target, desc: m.type === "goal" ? "the shot, into the net" : m.type === "big_save" ? "the shot, stopped by the keeper" : "the shot, off target" };
      if (m.xg != null) E.xg_meter = { kind: "meter", value: m.xg, label: `xG ${m.xg.toFixed(2)}`, tone: "xg", desc: `xG ${m.xg.toFixed(2)}` };
      if (m.assist) facts.assist = short(m.assist);
      break;
    }
    case "penalty_awarded": case "card": case "advantage": {
      const at = clampXY(P.attacker ?? P.ball ?? (m.type === "penalty_awarded" ? [110, 30] : [64, 42]));
      E.attackers = { kind: "players", side: "att", desc: `${teamName(m.type === "card" ? (m.team ? mx.other(m.team) : null) : m.team)} players near the foul`, dots: [{ at: [at[0] - 6, at[1] + 7], side: "att" }] };
      E.defenders = { kind: "players", side: "def", desc: "the defending team", dots: [{ at: [at[0] + 3, at[1] - 5], side: "def" }, { at: [at[0] + 6, at[1] + 6], side: "def" }] };
      foulElements(mx, m, at, E, facts, false);
      break;
    }
    case "free_kick": {
      const at = clampXY(P.ball ?? P.attacker ?? [96, 26]);
      E.attackers = { kind: "players", side: "att", desc: `${teamName(m.team)} teammates waiting in the box`, dots: [{ at: [108, 34], side: "att" }, { at: [110, 46], side: "att" }] };
      freeKickElements(mx, m, at, m.endLocation, E, facts, false);
      break;
    }
    case "penalty_kick": case "shootout_kick": penaltyElements(m, E); delete facts.positions; break;
    default: return null;
  }
  return { elements: E, facts };
}

/** Hand-written scripts, used when Groq is slow, down or returns something invalid. */
export function templateScript(mx: Match, m: Moment, s: Scene, level: Level, lang: Lang): Script {
  const hi = lang === "hi", pro = level === "pro", has = (id: string) => id in s.elements;
  const short = mx.short;
  const who = m.player != null ? short(m.player) : hi ? "attacker" : "the attacker";
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  const st = (say: string, show: string[], focus: string | null = null): Step => ({ say, show: show.filter(has), focus: focus && has(focus) ? focus : null });
  const T = (en: string, h: string) => (hi ? h : en);
  const looks = s.quality !== "real" && m.source === "gemini";
  let steps: Step[] = [], title = "", takeaway = "";
  switch (m.type) {
    case "offside": {
      const gap = s.facts.metres_offside;
      const passer = m.passer != null ? short(m.passer) : null;
      title = looks ? T(`Why ${who} looked offside`, `${Who} offside kyun laga`) : T(`Why ${who} was offside`, `${Who} offside kyun tha`);
      steps = [
        st(passer ? T(`${passer} is about to pass to ${who}.`, `${passer} ${who} ko pass dene wala hai.`) : T(`A teammate is about to pass to ${who}.`, `Ek teammate ${who} ko pass dene wala hai.`), ["attackers", "defenders", "passer", "attacker"], "passer"),
        st(T("Find the second-last defender. The keeper is usually the last one.", "Second-last defender dhoondo. Keeper aksar last hota hai."), ["last_defender"], "last_defender"),
        st(T("Draw a line from him across the pitch. That is the offside line.", "Usse pitch ke paar line kheecho. Yeh offside line hai."), ["offside_line"], "offside_line"),
        st(gap ? T(`When the ball is played, ${who} is ${gap} past that line.`, `Pass ke time ${who} us line se ${String(gap).replace("less than half a metre", "aadhe metre se kam").replace("about a metre", "kareeb ek metre").replace("metres", "metre")} aage hai.`)
          : looks ? T(`When the ball is played, ${who} looks to be past that line.`, `Pass ke time ${who} us line se aage lagta hai.`)
          : T(`When the ball is played, ${who} is past that line.`, `Pass ke time ${who} us line se aage hai.`), ["ball_path", "gap"], "attacker"),
        st(T("Level with the line would have been fine. Ahead of it, the flag goes up.", "Line ke barabar hota toh theek tha. Aage hai, toh flag upar."), ["ghost_attacker"], "ghost_attacker"),
      ];
      takeaway = T("When the pass is played, stay level with the second-last defender.", "Pass ke time second-last defender ke barabar raho.");
      break;
    }
    case "goal": case "big_chance": case "big_save": {
      const xg = m.xg, n = s.facts.defenders_between_ball_and_goal, dist = s.facts.distance_m;
      const result = m.type === "goal" ? T("And it goes in.", "Aur goal!") : m.type === "big_save" ? T("The keeper gets to it.", "Keeper ne rok liya.") : m.outcome === "Blocked" ? T("A defender blocks it.", "Defender ne block kar diya.") : T("It misses the target.", "Goal pe nahi laga.");
      title = m.type === "goal" ? T(`How ${who} scored`, `${Who} ka goal kaise hua`) : T(`${Who}'s chance`, `${Who} ka mauka`);
      steps = [
        ...(has("build_up") ? [st(T(`It starts with a passing move: ${m.chain!.map((c) => short(c.pl)).join(", ")}.`, `Shuru hota hai passes se: ${m.chain!.map((c) => short(c.pl)).join(", ")}.`), ["build_up"], "build_up")] : []),
        st(typeof dist === "number" ? T(`${Who} gets the ball here, ${dist} metres from goal.`, `${Who} ko ball yahan milti hai, goal se ${dist} metre door.`) : T(`${Who} gets the ball in a shooting spot.`, `${Who} ko shot lene ki jagah pe ball milti hai.`), ["shooter", "attackers", "defenders", "keeper"], "shooter"),
        ...(typeof n === "number" ? [st(n === 0 ? T("Nobody is between him and the goal except the keeper.", "Unke aur goal ke beech sirf keeper hai.") : T(`There are ${n} defender${n > 1 ? "s" : ""} between him and the goal.`, `Unke aur goal ke beech ${n} defender hain.`), ["defenders", "keeper"], "keeper")]
          : [st(T("Defenders and the keeper try to close the angle.", "Defenders aur keeper angle band karne ki koshish karte hain."), ["defenders", "keeper"], "keeper")]),
        st(T(`He shoots. ${result}`, `Shot! ${result}`), ["shot"], "shot"),
        ...(xg != null ? [st(pro ? T(`xG ${xg.toFixed(2)}. ${xg >= 0.3 ? "A chance you expect to be scored." : "Not a chance you expect to score."}`, `xG ${xg.toFixed(2)}. ${xg >= 0.3 ? "Aisa chance goal hona chahiye." : "Aisa chance aksar goal nahi hota."}`)
          : T(`A shot from there goes in about ${xgPlain(xg, "en")}.`, `Wahan se shot ${xgPlain(xg, "hi")} goal hota hai.`), ["xg_meter"], "xg_meter")] : []),
      ];
      takeaway = m.type === "goal" ? T("Good passing creates space. Space creates goals.", "Acche pass se jagah banti hai, jagah se goal.")
        : xg != null ? T("xG tells you how good a chance really was.", "xG batata hai chance kitna accha tha.") : T("Chances like this decide matches.", "Aise mauke hi match decide karte hain.");
      break;
    }
    case "penalty_awarded": case "card": case "advantage": {
      const inside = s.facts.inside_box === "yes", red = m.type === "card" && m.card !== "yellow";
      title = m.type === "penalty_awarded" ? T("Why it's a penalty", "Penalty kyun mili") : m.type === "card" ? (red ? T(`Why ${who} was sent off`, `${Who} ko bahar kyun bheja`) : T(`Why ${who} was booked`, `${Who} ko card kyun mila`)) : T("Why the ref played on", "Ref ne khel kyun chalne diya");
      steps = [
        st(m.handball ? T("Here the ball hits a defender's arm.", "Yahan ball defender ke arm pe lagti hai.") : m.dive ? T(`Here ${who} goes down, and the ref thinks he dived.`, `Yahan ${who} girta hai, aur ref ko lagta hai usne dive kiya.`) : T(`Here is the foul${s.facts.fouled ? ` on ${s.facts.fouled}` : ""}.`, `Yeh raha foul${s.facts.fouled ? `, ${s.facts.fouled} pe` : ""}.`), ["attackers", "defenders", "foul_spot"], "foul_spot"),
        ...(has("box") ? [st(inside ? T("It is inside the penalty area, the big box around the goal.", "Yeh penalty area ke andar hai, goal ke aas paas wala bada box.") : T("It is outside the penalty area.", "Yeh penalty area ke bahar hai."), ["box"], "box")] : []),
        ...(m.type === "penalty_awarded" ? [st(T("Fouls by defenders in there mean a penalty: one shot from 11 metres, only the keeper to beat.", "Wahan defender ka foul matlab penalty: 11 metre se ek shot, saamne sirf keeper."), ["penalty_spot"], "penalty_spot")] : []),
        ...(m.type === "card" ? [st(red ? T("A red card means he is off, and his team plays on with one player fewer.", "Red card matlab woh bahar, aur team ek player kam ke saath khelegi.") : T("A yellow card is a warning. Two in one game and you are sent off.", "Yellow card warning hai. Ek match mein do, toh bahar."), ["severity"], "severity")] : []),
        ...(m.type === "advantage" ? [st(T("Stopping play would have helped the team that fouled, so the ref lets the attack carry on.", "Rokne se foul karne wali team ka fayda hota, isliye ref ne attack chalne diya."), ["play_on"], "play_on")] : []),
      ];
      // drawn scenes are thin, so they always get a third beat; real scenes stay as they were
      if (s.quality !== "real" && steps.length < 3) steps.push(st(red ? T("Once sent off, a player can't be replaced.", "Bahar gaya player replace nahi hota.") : T("The ref decides how serious a foul is.", "Foul kitna serious hai, ref decide karta hai."), [], null));
      takeaway = m.type === "penalty_awarded" ? T("Defenders who foul inside their own box give away a penalty.", "Apne box mein foul matlab penalty.") : m.type === "card" ? (red ? T("Red means off, and the team is a player down.", "Red matlab bahar, team ek player kam.") : T("Yellow is a warning, a second one means off.", "Yellow warning hai, doosra matlab bahar.")) : T("Advantage means the ref lets play on to help the fouled team.", "Advantage matlab ref fouled team ke fayde ke liye khel chalne deta hai.");
      break;
    }
    case "free_kick": {
      const taker = m.player != null ? short(m.player) : T("the taker", "taker");
      const Taker = taker.charAt(0).toUpperCase() + taker.slice(1);
      const dist = s.facts.distance_m;
      title = T("How a free kick works", "Free kick kaise kaam karta hai");
      steps = [
        st(
          typeof dist === "number"
            ? T(`The foul happened here, ${dist} metres from goal, so ${taker} gets a free restart.`, `Foul yahan hua, goal se ${dist} metre door, toh ${taker} ko free restart mila.`)
            : T(`A foul happened here, so ${taker} gets an uncontested restart from this spot.`, `Yahan foul hua, toh ${taker} ko is jagah se free kick mili.`),
          ["foul_spot", "taker", "attackers"],
          "taker",
        ),
        st(
          T("It is outside the penalty box. Inside would be a penalty; outside means a free kick.", "Yeh penalty box ke bahar hai. Andar hota toh penalty milti, bahar hai toh free kick."),
          ["box"],
          "box",
        ),
        st(
          T("Defenders must stand 9.15 metres back, often lining up in a wall to block a direct shot.", "Defenders ko 9.15 metre peeche khada rehna hota hai, aksar wall banake shot rokne ke liye."),
          ["defenders", "wall_line"],
          "wall_line",
        ),
        st(
          T(`${Taker} can either curl a shot straight at goal or whip the ball into the box for teammates.`, `${Taker} seedha goal pe shot maar sakta hai ya teammates ke liye box mein ball daal sakta hai.`),
          ["kick"],
          "kick",
        ),
      ];
      takeaway = T("A foul outside the box gives a free kick, with opponents pushed 9.15 metres back.", "Box ke bahar foul matlab free kick, aur opponents 9.15 metre peeche.");
      break;
    }
    case "penalty_kick": case "shootout_kick": {
      title = T(`${Who}'s penalty`, `${Who} ki penalty`);
      steps = [
        st(T("The ball sits on the spot, 11 metres from goal.", "Ball spot pe hai, goal se 11 metre."), ["spot"], "spot"),
        st(T("The keeper must stay on his line until it is kicked.", "Kick tak keeper ko line pe rehna hota hai."), ["keeper"], "keeper"),
        st(m.outcome === "Goal" ? T(`${Who} picks his spot and scores.`, `${Who} ne jagah chuni aur goal.`) : m.outcome === "Saved" ? T(`The keeper saves it.`, `Keeper ne rok liya.`) : T(`${Who} doesn't score.`, `${Who} score nahi kar paaya.`), ["shot", "goalmouth"], "goalmouth"),
        st(T("Penalties go in about 8 times out of 10, so missing one really hurts.", "Penalty 10 mein se kareeb 8 baar goal hoti hai, isliye miss bahut chubhta hai."), ["odds"], "odds"),
      ];
      takeaway = T("A penalty is the best chance in football, and the most pressure.", "Penalty football ka sabse accha mauka hai, aur sabse zyada pressure.");
      break;
    }
  }
  return { title, steps: steps.filter((x) => x.show.length || x.say), takeaway, concept: m.concept };
}

/** Keep only steps that point at elements we actually built. Null if nothing useful is left. */
export function validateScript(raw: unknown, s: Scene): Script | null {
  const r = raw as Script;
  if (!r || typeof r.title !== "string" || !Array.isArray(r.steps)) return null;
  const ok = (id: unknown): id is string => typeof id === "string" && id in s.elements;
  const steps = r.steps
    .filter((x) => x && typeof x.say === "string" && x.say.trim())
    .map((x) => ({ say: clean(x.say), show: (Array.isArray(x.show) ? x.show : []).filter(ok), focus: ok(x.focus) ? x.focus : null }))
    .slice(0, 6);
  const used = new Set(steps.flatMap((x) => x.show));
  if (steps.length < 3 || used.size < Math.min(2, Object.keys(s.elements).length)) return null;
  // positions that aren't real must never come back as a measured distance
  if (s.quality !== "real" && steps.some((x) => /\d+(\.\d+)?\s*(m\b|metre|meter|yard)/i.test(x.say) && !/11\s*metre|11\s*m\b|9\.15/i.test(x.say))) return null;
  return { title: clean(r.title), steps, takeaway: clean(r.takeaway ?? ""), concept: r.concept };
}
export const clean = (t: string) => t.replace(/\s*[—–]\s*/g, ", ").replace(/\s+/g, " ").trim();

import type { ConceptId } from "@/config/concepts";
import type { Match } from "./match";
import type { Lang, Level, Moment } from "./types";

export type Depth = "full" | "short" | "headline";

/** How much to say. Shrinks as the viewer learns. `count` is how many times they have had this concept explained. */
export function depthFor(level: Level, count: number): Depth {
  if (count >= 2) return "headline";
  if (count === 1 || level === "pro") return "short";
  return "full";
}
export type KnownCounts = Partial<Record<ConceptId, number>>;

/** Gemini saw it, no data provider confirmed it: say it the way a careful friend would. */
export const aiDetected = (m: Moment) => m.source === "gemini";

const oneIn = (xg: number) => (xg >= 0.3 ? `${Math.round(xg * 10)} times out of 10` : `${Math.max(1, Math.round(xg * 100))} times out of 100`);
export const xgPlain = (xg: number, lang: Lang) => (lang === "hi"
  ? xg >= 0.3 ? `10 mein se ${Math.round(xg * 10)} baar` : `100 mein se ${Math.max(1, Math.round(xg * 100))} baar`
  : oneIn(xg));

export function headline(mx: Match, m: Moment, lang: Lang = "en"): string {
  const who = mx.short(m.player), t = mx.teamName(m.team), hi = lang === "hi";
  const ai = aiDetected(m);
  switch (m.type) {
    case "goal": return m.ownGoal ? (hi ? `Own goal! ${who}` : `Own goal by ${who}`) : hi ? `GOAL! ${who}` : `GOAL! ${who} scores`;
    case "penalty_awarded": return hi ? `${t} ko penalty` : `Penalty to ${t}`;
    case "penalty_kick": return m.outcome === "Goal" ? (hi ? `GOAL! ${who} ki penalty` : `GOAL! ${who} from the spot`) : m.outcome === "Saved" ? (hi ? `${who} ki penalty saved` : `${who}'s penalty is saved`) : `${who} misses the penalty`;
    case "shootout_kick": return m.outcome === "Goal" ? (hi ? `${who} ne score kiya` : `${who} scores`) : m.outcome === "Saved" ? (hi ? `${who} ki kick saved` : `${who} is denied`) : (hi ? `${who} ki kick bahar` : `${who} misses`);
    case "offside": return ai ? (hi ? `Offside lagta hai: ${who}` : `Looks offside: ${who}`) : `Offside: ${who}`;
    case "card": return m.card === "yellow" ? `Yellow card: ${who}` : `Red card: ${who}`;
    case "big_save": return hi ? `Save! ${who} ka shot ruka` : `Save! ${who} denied`;
    case "big_chance": return (m.xg ?? (ai ? 0.3 : 0)) >= 0.2 ? `Big chance: ${who}` : hi ? `${who} ka shot` : `${who} has a go`;
    case "advantage": return hi ? "Ref ne khel chalne diya" : "Ref plays advantage";
    case "free_kick": return `Free kick: ${t}`;
    case "handball": return `Handball: ${who}`;
    case "substitution": return m.on != null ? (hi ? `${mx.short(m.on)} andar, ${who} bahar` : `${mx.short(m.on)} on for ${who}`) : (hi ? `${who} bahar` : `${who} comes off`);
    case "added_time": return hi ? "Added time shuru" : "Into added time";
    case "extra_time": return "Extra time";
    case "var_check": return m.outcome === "Overturned" ? (hi ? "VAR: goal cancel" : "VAR rules the goal out")
      : m.outcome === "Penalty" ? (hi ? "VAR: penalty pakki" : "VAR: the penalty stands")
      : m.outcome === "Stands" && /goal|offside/i.test(m.note ?? "goal") ? (hi ? "Goal maana gaya" : "The goal stands")
      : hi ? "VAR check" : "VAR check";
  }
}

/** The plain line on a card: deterministic, always available, never wrong. */
export function cardLine(mx: Match, m: Moment, level: Level, lang: Lang, depth: Depth): string {
  if (depth === "headline") return lang === "hi" ? "Wahi rule, jaise pehle." : "Same as before.";
  const [first, second] = lines(mx, m, level, lang);
  return depth === "full" ? `${first} ${second}`.trim() : level === "pro" ? second || first : first;
}

/** [what happened, the rule or angle]. The second half is always hand-written, so rules are never paraphrased wrong. */
export function lines(mx: Match, m: Moment, level: Level, lang: Lang): [string, string] {
  const hi = lang === "hi", who = mx.short(m.player), t = mx.teamName(m.team), pro = level === "pro";
  const short = mx.short;
  const opp = mx.teamName(m.team ? mx.other(m.team) : null);
  const xg = m.xg ?? 0, hasXg = m.xg != null;
  const ai = aiDetected(m);
  const p = (en: [string, string], h: [string, string]) => (hi ? h : en);
  // what Gemini saw, in its own words, when no data provider has the moment
  const seen = !hi && ai && m.desc ? m.desc.replace(/\s*[—–]\s*/g, ", ").replace(/([^.!?])$/, "$1.") : null;
  const chance = (h: boolean): string => hasXg
    ? (pro ? `xG ${xg.toFixed(2)}.` : h ? `Wahan se shot ${xgPlain(xg, "hi")} goal hota hai.` : `A shot from there goes in about ${oneIn(xg)}.`)
    : h ? "Aise mauke hi match decide karte hain." : "Chances like this are what decide matches.";
  switch (m.type) {
    case "goal": {
      if (m.ownGoal) return p([`${who} turns it into his own net.`, `It counts for ${t}. An own goal is still a goal.`], [`${who} ne galti se apne hi goal mein daal di.`, `Goal ${t} ke naam. Own goal bhi goal hi hai.`]);
      const assist = m.assist ? short(m.assist) : null;
      const angle = hasXg
        ? [pro ? `An xG of ${xg.toFixed(2)}, at the end of a move with ${m.chain?.length ?? 0} completed passes before the shot.` : `A shot from there goes in about ${oneIn(xg)}.`,
           pro ? `xG ${xg.toFixed(2)} tha, shot se pehle ${m.chain?.length ?? 0} pass.` : `Wahan se shot ${xgPlain(xg, "hi")} goal hota hai.`]
        : [pro ? (assist ? `${assist} made it, ${who} finished it.` : "One moment of quality, one goal.") : "Every goal counts the same, however it goes in.",
           pro ? (assist ? `${assist} ne banaya, ${who} ne khatam kiya.` : "Ek pal ki quality, ek goal.") : "Goal kaisa bhi ho, ek hi count hota hai."];
      return p([assist ? `${who} finishes it off after ${assist}'s pass.` : `${who} puts it in.`, angle[0]],
        [assist ? `${assist} ke pass pe ${who} ne goal kiya.` : `${who} ne ball andar daal di.`, angle[1]]);
    }
    case "penalty_awarded": {
      const then: [string, string] = [`So ${t} get a free shot from 11 metres with only the keeper in the way.`, `Toh ${t} ko 11 metre se free shot, saamne sirf keeper.`];
      if (m.handball) return p([`The ball hit ${short(m.fouledBy)}'s arm inside his own box.`, then[0]], [`Ball ${short(m.fouledBy)} ke arm pe lagi, apne hi box mein.`, then[1]]);
      if (m.fouledBy != null) return p([`${short(m.fouledBy)} fouled ${who} inside the box.`, then[0]], [`${short(m.fouledBy)} ne box ke andar ${who} ko foul kiya.`, then[1]]);
      return p([seen ?? `${opp} gave away a foul inside their own box.`, then[0]], [`${opp} ne apne box ke andar foul kiya.`, then[1]]);
    }
    case "penalty_kick": return m.outcome === "Goal"
      ? p([`${who} beats the keeper from 11 metres.`, "Penalties like this go in roughly 8 times out of 10."], [`${who} ne 11 metre se keeper ko hara diya.`, "Aisi penalty 10 mein se kareeb 8 baar goal hoti hai."])
      : p([m.outcome === "Saved" ? `The keeper saves ${who}'s penalty.` : `${who} doesn't score from 11 metres.`, "That is a big let-off."], [m.outcome === "Saved" ? `Keeper ne ${who} ki penalty rok di.` : `${who} 11 metre se miss kar gaya.`, "Bahut bada bachaav."]);
    case "shootout_kick": return p([m.outcome === "Goal" ? `${who} scores for ${t}.` : `${who} doesn't score for ${t}.`, m.kickIndex ? `That was kick number ${m.kickIndex} of the shootout.` : "Every kick in a shootout can swing it."],
      [m.outcome === "Goal" ? `${who} ne ${t} ke liye score kiya.` : `${who} ${t} ke liye score nahi kar paaya.`, m.kickIndex ? `Yeh shootout ki kick number ${m.kickIndex} thi.` : "Shootout mein har kick palat sakti hai."]);
    case "offside": return ai
      ? p([`It looks like ${who === "a player" ? "the attacker" : who} was too far forward when the ball was played.`, "You can't wait behind the defence for a pass, so the attack is stopped."], [`Lagta hai pass ke time ${who === "a player" ? "attacker" : who} zyada aage tha.`, "Defence ke peeche khade hoke pass nahi le sakte, isliye attack ruk gaya."])
      : p([`${who} was too far forward when the ball was played.`, "You can't wait behind the defence for a pass, so the attack is stopped."], [`Pass ke time ${who} zyada aage tha.`, "Defence ke peeche khade hoke pass nahi le sakte, isliye attack ruk gaya."]);
    case "card": {
      const why = cardWhy(m.reason, lang) ?? (m.handball ? cardWhy("handball", lang) : null);
      if (m.card === "red" || m.card === "second_yellow") return p([m.card === "second_yellow" ? `A second yellow for ${who}${why ? `, ${why}` : ""}, so he is sent off.` : `${who} is sent off${why ? ` ${why}` : ""}.`, `${t} play the rest of the match with one player fewer.`],
        [m.card === "second_yellow" ? `${who} ko doosra yellow${why ? `, ${why}` : ""}, toh woh bahar.` : `${who} ko seedha bahar bhej diya${why ? `, ${why}` : ""}.`, `${t} ab baaki match ek player kam ke saath khelegi.`]);
      return m.dive
        ? p([`The ref says ${who} went down to win a foul that wasn't there.`, "That is called diving. One more yellow and he is off."], [`Ref ke hisaab se ${who} jaan ke gira.`, "Isko diving kehte hain. Ek aur yellow aur bahar."])
        : p([`${who} is officially warned${why ? ` ${why}` : ""}.`, "One more yellow and he is sent off, so he has to be careful now."], [`${who} ko official warning${why ? `, ${why}` : ""}.`, "Ek aur yellow aur woh bahar, toh ab sambhal ke."]);
    }
    case "big_save": return p([seen ?? `${who} shoots and the keeper keeps it out.`, chance(false)], [`${who} ne shot maara, keeper ne rok diya.`, chance(true)]);
    case "big_chance": {
      const how = m.outcome === "Blocked" ? (hi ? "defender ne block kar diya" : "a defender got in the way") : hi ? "goal pe nahi laga" : "it missed the target";
      return p([seen ?? `${who} took the shot, but ${how}.`, chance(false)], [`${who} ne shot liya, par ${how}.`, chance(true)]);
    }
    case "advantage": return p([`${t} were fouled, but they still had a good attack going.`, "So the ref let it run instead of blowing the whistle."], [`${t} pe foul hua, par unka attack accha chal raha tha.`, "Isliye ref ne seeti nahi bajayi."]);
    case "free_kick": {
      const dangerous = m.location != null && m.location[0] >= 88;
      const taker = m.player != null ? who : t;
      return p(
        [
          `${t} win a free kick after a foul outside the box${m.player != null ? `, and ${taker} steps up to take it` : ""}.`,
          dangerous
            ? `${opp} must stand 9.15 metres back (often forming a wall) while ${taker} can curl a shot or whip it into the box.`
            : `Because the foul was outside the penalty area it's a free kick, not a penalty, and ${opp} must stand 9.15 metres away.`,
        ],
        [
          `Box ke bahar foul pe ${t} ko free kick mili${m.player != null ? `, aur ${taker} lene aaya hai` : ""}.`,
          dangerous
            ? `${opp} ko 9.15 metre peeche rehna hoga (aksar wall banake) jabki ${taker} seedha shot ya box mein cross daal sakta hai.`
            : `Foul box ke bahar tha isliye penalty nahi, free kick mili, aur ${opp} ko 9.15 metre door rehna hoga.`,
        ],
      );
    }
    case "handball": return p([`The ball touched ${who}'s hand or arm.`, "The other team gets the ball."], [`Ball ${who} ke haath ya arm pe lagi.`, "Ball doosri team ko."]);
    case "substitution": {
      const on = m.on != null ? short(m.on) : null;
      return p([on ? `${t} bring on ${on} and take off ${who}.` : `${t} take off ${who}.`, m.reason === "Injury" ? "The change is because of an injury." : "Fresh legs, and once you are off you can't come back."],
        [on ? `${t} ne ${who} ki jagah ${on} ko bheja.` : `${t} ne ${who} ko bahar bulaya.`, m.reason === "Injury" ? "Injury ki wajah se change." : "Fresh player, aur jo bahar gaya woh wapas nahi aata."]);
    }
    case "added_time": return p([`The ${m.minute} minutes are up, but play goes on.`, "The ref adds back time lost to stoppages."], [`${m.minute} minute poore, par khel chalu hai.`, "Jo time ruka tha, ref woh wapas jodta hai."]);
    case "extra_time": return mx.info.isFinal
      ? p(["Still level after 90 minutes, and a final needs a winner.", "So they play two more halves of 15 minutes each."], ["90 minute baad bhi barabar, aur final mein winner chahiye.", "Toh 15-15 minute ke do aur half."])
      : p(["Still level after 90 minutes, and a knockout match needs a winner.", "So they play two more halves of 15 minutes each."], ["90 minute baad bhi barabar, aur knockout mein winner chahiye.", "Toh 15-15 minute ke do aur half."]);
    case "var_check":
      if (m.outcome === "Overturned") return p([seen ?? "The video referees found a problem with the goal.", "So it doesn't count, and the score stays as it was."], ["Video referees ko goal mein gadbad dikhi.", "Toh goal count nahi hoga, score wahi rahega."]);
      if (m.outcome === "Penalty") return p(["The video referees checked the penalty decision.", "They agreed with the ref, so the penalty stands."], ["Video referees ne penalty ka decision check kiya.", "Ref sahi tha, penalty milegi."]);
      if (m.outcome === "Stands") return p(["Some thought the offside flag was up.", "The ref gave the goal. Every goal is checked by video referees too."], ["Kuch logon ko laga offside ka flag upar hai.", "Ref ne goal diya. Har goal video referee bhi check karte hain."]);
      return p([seen ?? "The video referees are checking a big call.", "They look at goals, penalties, red cards and mistaken identity."], ["Video referees ek bada decision check kar rahe hain.", "Goal, penalty, red card aur galat player, yeh sab check hota hai."]);
  }
}

/** Why a card was shown, from the data provider's note, in words a new fan gets. Null when unknown. */
export function cardWhy(reason: string | undefined, lang: Lang): string | null {
  if (!reason) return null;
  const r = reason.toLowerCase(), hi = lang === "hi";
  if (/argu|dissent|protest/.test(r)) return hi ? "ref se behes karne ke liye" : "for arguing with the ref";
  if (/professional|last man|denying|dogso/.test(r)) return hi ? "goal ka saaf mauka foul se rokne ke liye" : "for a foul that stopped a clear chance to score";
  if (/time.?wast/.test(r)) return hi ? "time waste karne ke liye" : "for wasting time";
  if (/handball/.test(r)) return hi ? "handball ke liye" : "for handball";
  if (/simulat|div/.test(r)) return hi ? "jaan ke girne ke liye" : "for diving";
  if (/unsport|conduct/.test(r)) return hi ? "galat bartaav ke liye" : "for unsporting behaviour";
  if (/violent|elbow|head.?butt/.test(r)) return hi ? "violent conduct ke liye" : "for violent conduct";
  if (/serious|tackle|rough/.test(r)) return hi ? "khatarnak tackle ke liye" : "for a dangerous tackle";
  if (/foul/.test(r)) return hi ? "foul ke liye" : "for a foul";
  if (/delay|restart/.test(r)) return hi ? "restart rokne ke liye" : "for delaying the restart";
  return null;
}

/** Optional line to say out loud. Only for big moments. */
export function sayThis(mx: Match, m: Moment, level: Level, lang: Lang): string | null {
  const hi = lang === "hi", pro = level === "pro";
  if (m.type === "penalty_awarded") return hi ? "Ab sab keeper pe hai." : pro ? "Keeper has to hold his nerve and go late." : "It's all on the keeper now.";
  if (m.type === "goal" && !m.ownGoal) return m.assist ? (hi ? `${mx.short(m.assist)} ka pass dekha?` : `Did you see ${mx.short(m.assist)}'s pass?`) : hi ? "Sahi jagah, sahi time." : "Right place, right time.";
  if (m.type === "big_save" && m.importance >= 2) return hi ? "Kya save tha yaar." : "What a save that was.";
  if (m.type === "extra_time") return hi ? "Legs thak gaye honge ab." : "Their legs must be gone by now.";
  return null;
}

/** Referee signal shown on the card. */
export function refSignal(m: Moment): { icon: "advantage" | "spot" | "yellow" | "red" | "flag"; en: string; hi: string } | null {
  if (m.type === "advantage") return { icon: "advantage", en: "Both arms swept forward: play on", hi: "Dono haath aage: khelte raho" };
  if (m.type === "penalty_awarded") return { icon: "spot", en: "Points to the spot: penalty", hi: "Spot ki taraf ishaara: penalty" };
  if (m.type === "offside") return { icon: "flag", en: "Assistant raises the flag: offside", hi: "Assistant ka flag upar: offside" };
  if (m.type === "card") return m.card === "yellow" ? { icon: "yellow", en: "Yellow card held up: a warning", hi: "Yellow card upar: warning" } : { icon: "red", en: "Red card held up: sent off", hi: "Red card upar: bahar" };
  return null;
}

/** Only the facts. This is what Groq is allowed to talk about. */
export function facts(mx: Match, m: Moment): Record<string, unknown> {
  const n = (id?: number | null) => (id == null ? undefined : mx.player(id)?.name);
  const ai = aiDetected(m);
  return JSON.parse(JSON.stringify({
    what: m.type, when: mx.minuteOf(m) || undefined, team: m.team ? mx.teamName(m.team) : undefined, player: n(m.player),
    outcome: m.outcome ?? undefined, xg: m.xg ?? undefined, shot_goes_in_about: m.xg ? oneIn(m.xg) : undefined, card: m.card ?? undefined,
    own_goal: m.ownGoal || undefined,
    assist: n(m.assist), passer: n(m.passer), foul_by: n(m.fouledBy), player_fouled: n(m.fouled), handball: m.handball || undefined, dive: m.dive || undefined,
    player_on: n(m.on), substitution_reason: m.type === "substitution" ? m.reason : undefined,
    card_reason: m.type === "card" ? (cardWhy(m.reason, "en") ?? m.reason) : undefined, shootout_kick_number: m.kickIndex, note: m.note, passes_in_move: m.chain?.length || undefined,
    // The model must hedge these: nobody but an AI watching the video says it happened.
    detected_by_ai_from_video: ai || undefined,
    seen_on_video: ai ? m.desc : undefined,
  }));
}
export const SCENE_TYPES = new Set(["offside", "goal", "penalty_awarded", "penalty_kick", "card", "big_chance", "big_save", "shootout_kick", "advantage", "free_kick"]);
export const explainable = (m: Moment) => m.videoT != null && (m.importance >= 2 || m.type === "free_kick") && SCENE_TYPES.has(m.type);

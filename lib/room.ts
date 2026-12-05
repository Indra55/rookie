import type { Match } from "./match";
import type { Lang, Moment, Prefs, Team } from "./types";

/**
 * What to do when the room reacts: how people around you are taking the moment, and one line you can say
 * so you are part of it. Written for your side (us, them, or neutral), hand-written so it is never wrong,
 * with a few versions of each so a match full of goals doesn't repeat itself.
 */
export interface RoomCue { feel: "up" | "down" | "even"; react: string; say: string }

type Side = "us" | "them" | "neutral";
type L = [en: string, hi: string];

const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

export function roomCue(mx: Match, m: Moment, prefs: Prefs, score?: Record<Team, number>): RoomCue | null {
  const hi = prefs.lang === "hi";
  const pick = (opts: L[]) => { const o = opts[hash(m.id) % opts.length]; return hi ? o[1] : o[0]; };
  const sideOf = (t: Team | null): Side => (prefs.team === "NEU" || !t ? "neutral" : t === prefs.team ? "us" : "them");
  const who = mx.short(m.player), assist = m.assist != null ? mx.short(m.assist) : null;
  const side = sideOf(m.team);
  const cue = (feel: RoomCue["feel"], react: L[], say: L[]): RoomCue => ({ feel, react: pick(react), say: pick(say) });

  const scored = m.type === "goal" || (m.type === "penalty_kick" && m.outcome === "Goal");
  if (scored && m.team) {
    const s = score ?? { home: 0, away: 0 };
    const mine = prefs.team === "NEU" ? null : prefs.team;
    const lead = mine ? s[mine] - s[mx.other(mine)] : 0;
    if (m.ownGoal) return side === "us"
      ? cue("up", [["Cheers, then a laugh. Nobody minds how it went in.", "Pehle cheer, phir hasi. Kaise gaya kisi ko farak nahi."]], [["We'll take it. They all count.", "Le lenge. Sab count hota hai."]])
      : side === "them"
        ? cue("down", [["Hands on heads. That one hurts.", "Sab sir pakad ke baithe hain. Yeh dukhta hai."]], [["That's just unlucky.", "Bas kismat kharab thi."]])
        : cue("even", [["A wince for the defender.", "Defender ke liye sab ko bura laga."]], [["Poor guy, he'll want to forget that.", "Bechara, yeh bhoolna chahega."]]);
    if (side === "us") {
      const react: L[] = lead < 0 ? [["Big cheer. We're still behind, but right back in this!", "Zor ka cheer. Abhi peeche hain, par match mein wapas aa gaye!"]]
        : lead === 0 ? [["Up on your feet. We're level!", "Khade ho jao. Barabar ho gaye!"]]
          : lead === 1 ? [["Everyone is up. We're in front!", "Sab khade hain. Hum aage!"]]
            : [["Big cheer, then grins all round. This is comfortable now.", "Zor ka cheer, sab muskura rahe hain. Ab aaram hai."]];
      return cue("up", react, [
        ...(assist ? [[`Did you see ${assist}'s pass?`, `${assist} ka pass dekha?`] as L] : []),
        [`${who}! Knew he'd get one.`, `${who}! Pata tha yeh maarega.`],
        ["Right place, right time.", "Sahi jagah, sahi time."],
        ...(lead >= 3 ? [["That's game over, surely.", "Ab toh match khatam samjho."] as L] : []),
      ]);
    }
    if (side === "them") {
      return cue("down", lead < 0 ? [["Quiet groans. We're behind now.", "Sab chup. Ab hum peeche hain."]] : [["Groans all round. Give it a second, then back your team.", "Sab ki aah nikli. Ek second, phir team ko support karo."]], [
        ["We switched off there.", "Wahan dhyaan hat gaya."],
        ["Come on, there's time to hit back.", "Chalo, abhi time hai wapas aane ka."],
        [`${who} was given far too much space.`, `${who} ko bahut zyada jagah mili.`],
      ]);
    }
    return cue("even", [["A goal changes the whole match. Everyone looks at the score.", "Goal se poora match badal jaata hai. Sab score dekh rahe hain."]], [
      [`What a finish from ${who}.`, `${who} ka kya finish tha.`],
      ...(assist ? [[`${assist} made that.`, `Woh goal ${assist} ne banaya.`] as L] : []),
      ["Game on now.", "Ab maza aayega."],
    ]);
  }

  switch (m.type) {
    case "penalty_awarded": {
      // the team that won it is m.team
      return side === "us" ? cue("up", [["A huge cheer. A penalty is the best chance in football.", "Zor ka cheer. Penalty sabse accha mauka hai."]], [["Just put it away.", "Bas andar daal do."], ["Nobody miss this, please.", "Please koi miss mat karna."]])
        : side === "them" ? cue("down", [["Hands on heads. Some will shout at the ref.", "Sab sir pakad ke. Kuch log ref pe chillayenge."]], [["Come on keeper, guess right.", "Chalo keeper, sahi side jaana."], ["Was that even a foul?", "Yeh foul tha bhi?"]])
          : cue("even", [["Everyone leans in. It's all on the kick now.", "Sab aage jhuk gaye. Ab sab kick pe hai."]], [["It's all on the keeper now.", "Ab sab keeper pe hai."]]);
    }
    case "penalty_kick": // missed or saved: scored is handled above
      return side === "us" ? cue("down", [["A big groan. Then clap him, it happens.", "Badi aah. Phir taali, hota hai."]], [["Heads up, keep going.", "Sir upar, chalte raho."]])
        : side === "them" ? cue("up", [["Huge relief. People are jumping.", "Bahut badi rahat. Log uchhal rahe hain."]], [["What a let-off!", "Bach gaye!"], ["Get in!", "Yes!"]])
          : cue("even", [["A gasp. Penalties are meant to go in.", "Sab hairan. Penalty toh goal honi chahiye."]], [["He'll be gutted.", "Usko bahut bura lagega."]]);
    case "card":
      if (m.card !== "yellow") return side === "us"
        ? cue("down", [["Anger, then worry. We're down to ten.", "Gussa, phir tension. Hum das reh gaye."]], [["We need to dig in now.", "Ab jam ke defend karna hoga."], ["He's let the team down there.", "Usne team ko mushkil mein daal diya."]])
        : side === "them" ? cue("up", [["A big cheer. We have an extra player now.", "Zor ka cheer. Ab humare paas ek player zyada."]], [["Push on, they're down to ten.", "Ab dabao, woh das hain."]])
          : cue("even", [["A gasp. A red card changes everything.", "Sab chaunk gaye. Red card se sab badal jaata hai."]], [["That changes the game.", "Ab game badal gaya."]]);
      return side === "us" ? cue("down", [["Some grumbling at the ref.", "Ref pe thoda bhunbhunana."]], [["He has to be careful now.", "Ab usko sambhal ke khelna hoga."]])
        : side === "them" ? cue("up", [["A few cheers. Fans like seeing the other side booked.", "Thode cheers. Doosri team ka card dekh ke maza aata hai."]], [["One more and he's off.", "Ek aur aur woh bahar."]])
          : null;
    case "big_chance":
      return side === "us" ? cue("down", [["Hands on heads. So close!", "Sab sir pakad ke. Itna kareeb!"]], [["How did that not go in?", "Yeh andar kaise nahi gaya?"], ["Next time, next time.", "Agli baar pakka."]])
        : side === "them" ? cue("up", [["Relief. People breathe out.", "Rahat. Sab ne saans chhodi."]], [["We got lucky there.", "Wahan bach gaye."]])
          : cue("even", [["An 'ooh' around the room.", "Room mein sab ne 'ooh' kiya."]], [["That should have been a goal.", "Woh goal hona chahiye tha."]]);
    case "big_save": // m.team shot; the keeper is the other side's
      return side === "them" ? cue("up", [["Applause for our keeper.", "Humare keeper ke liye taaliyan."]], [["What a save!", "Kya save tha!"], ["He's keeping us in it.", "Wahi humein bacha raha hai."]])
        : side === "us" ? cue("down", [["Groans. Their keeper won that one.", "Aah. Unka keeper jeet gaya."]], [["Their keeper's having a day.", "Unka keeper aaj kamaal kar raha hai."]])
          : cue("even", [["Applause for the keeper.", "Keeper ke liye taaliyan."]], [["Great hands.", "Kya haath hain."]]);
    case "offside":
      return side === "us" ? cue("down", [["A groan as the flag goes up.", "Flag upar, sab ki aah."]], [["He went too early.", "Woh jaldi bhaag gaya."]])
        : side === "them" ? cue("up", [["Relief. The flag saved us.", "Rahat. Flag ne bacha liya."]], [["Good flag.", "Sahi flag."]])
          : null;
    case "var_check":
      if (m.outcome === "Overturned") return side === "us" ? cue("down", [["Silence, then anger. The goal is gone.", "Pehle sannata, phir gussa. Goal gaya."]], [["VAR's taken it off us.", "VAR ne cheen liya."]])
        : side === "them" ? cue("up", [["A roar of relief.", "Rahat ki dahaad."]], [["Thank you, VAR.", "Thank you VAR."]])
          : cue("even", [["Everyone waits, then groans or cheers.", "Sab ruke, phir koi aah, koi cheer."]], [["Football's all about the details now.", "Ab football mein har inch maayne rakhta hai."]]);
      return cue("even", [["Everyone stares at the screen and waits.", "Sab screen dekh ke wait kar rahe hain."]], [["Come on, just decide.", "Chalo, decide karo jaldi."]]);
    case "extra_time":
      return cue("even", [["Nervous energy. Nobody wants to look away.", "Tension wali energy. Koi nazar nahi hatana chahta."]], [["Their legs must be gone by now.", "Ab tak legs thak gaye honge."]]);
    default:
      return null;
  }
}

export const cueLang = (l: Lang) => (l === "hi" ? { title: "Room mein", react: "Sab kya kar rahe hain", say: "Aap bolo", hear: "Bol ke sunao" } : { title: "In the room", react: "What everyone's doing", say: "Say this", hear: "Hear how to say it" });

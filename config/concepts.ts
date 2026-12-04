export type ConceptId =
  | "goal" | "offside" | "yellow_card" | "red_card" | "penalty" | "var" | "big_chance" | "save"
  | "advantage" | "free_kick" | "handball" | "substitution" | "added_time" | "extra_time" | "shootout";

export const CONCEPTS: Record<ConceptId, { name: string; en: string; hi: string }> = {
  goal: { name: "Goal", en: "The whole ball crosses the line between the posts. One goal, one point.", hi: "Poori ball line ke paar, posts ke beech. Ek goal, ek point." },
  offside: { name: "Offside", en: "You can't wait behind the defence for a pass. When the ball is played, be level or behind the second-last defender.", hi: "Pass ke time defence ke peeche khade nahi reh sakte. Second-last defender ke barabar ya peeche raho." },
  yellow_card: { name: "Yellow card", en: "A formal warning. Two yellows in a match and you are sent off.", hi: "Official warning. Match mein do yellow, toh bahar." },
  red_card: { name: "Red card", en: "Sent off. The team plays on with one player fewer.", hi: "Player bahar. Team ek player kam ke saath khelti hai." },
  penalty: { name: "Penalty", en: "A foul by defenders inside their own box gives a free shot from 11 metres, only the keeper to beat.", hi: "Apne box mein foul kiya toh 11 metre se free shot, saamne sirf keeper." },
  var: { name: "VAR", en: "Video referees who check big calls: goals, penalties, red cards and mistaken identity.", hi: "Video referee jo bade decisions check karte hain: goal, penalty, red card, galat player." },
  big_chance: { name: "Chances and xG", en: "xG says how often a shot like that goes in. 0.10 means about 1 in 10.", hi: "xG batata hai aisa shot kitni baar goal hota hai. 0.10 matlab 10 mein se 1." },
  save: { name: "Save", en: "The keeper stops a shot that was heading in.", hi: "Keeper ne goal mein jaata shot rok liya." },
  advantage: { name: "Advantage", en: "There was a foul, but the ref lets play continue because stopping would help the team that fouled.", hi: "Foul hua, par ref khel chalne deta hai kyunki rokne se foul karne wali team ka fayda hota." },
  free_kick: { name: "Free kick", en: "A foul outside the penalty box gives the other team a free restart. Opponents must stand 9.15 metres away (often forming a wall) while the taker shoots at goal or crosses it in.", hi: "Box ke bahar foul hua toh doosri team ko free kick milti hai. Opponents 9.15 metre door khade hote hain (aksar wall banake), aur taker seedha shot ya cross le sakta hai." },
  handball: { name: "Handball", en: "Outfield players can't play the ball with a hand or an arm that makes their body bigger.", hi: "Outfield player haath se, ya body ko bada banane wale arm se ball nahi khel sakta." },
  substitution: { name: "Substitution", en: "One player goes off, a fresh one comes on. Once off, you can't return.", hi: "Ek player bahar, fresh player andar. Bahar gaye toh wapas nahi." },
  added_time: { name: "Added time", en: "Extra minutes at the end of a half to make up for stoppages.", hi: "Half ke end mein extra minutes, jo time ruka tha uske badle." },
  extra_time: { name: "Extra time", en: "Level after 90 minutes in a knockout? Play two more halves of 15 minutes.", hi: "Knockout mein 90 ke baad barabar? 15-15 minute ke do aur half." },
  shootout: { name: "Penalty shootout", en: "Still level after extra time? Five penalties each, then sudden death.", hi: "Extra time ke baad bhi barabar? Dono ko paanch penalties, phir sudden death." },
};
export const CONCEPT_IDS = Object.keys(CONCEPTS) as ConceptId[];

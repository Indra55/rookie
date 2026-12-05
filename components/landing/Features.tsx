"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { CONCEPTS, CONCEPT_IDS } from "@/config/concepts";
import { FANTASY } from "@/config/fantasy_points";
import { TONGUES } from "@/lib/tongues";
import { useSarvam } from "@/lib/voice";
import { SwipeRow } from "@/components/landing/SwipeRow";

// amount 0: a card peeking in from the side of the phone swipe row still counts as in view
const rise = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: 0 } };

export function Features() {
  const indic = useSarvam();
  return (
    <SwipeRow label="Features" className="md:grid-cols-2 md:gap-4 lg:grid-cols-6">
      <Card k="01" className="lg:col-span-4" title="Every moment, in plain words"
        body="Goals, cards, offsides, big chances, saves. As the video reaches each one, Rookie tells you what just happened in a sentence. The first time a rule shows up, it explains the rule too.">
        <MomentStack />
      </Card>
      <Card k="02" className="lg:col-span-2" title="Freeze it. Draw it."
        body="Tap “Explain it” and the play is rebuilt on a drawn pitch from real tracking data: the offside line, the gap, the passes that made the goal.">
        <Telestrator />
      </Card>
      <Card k="03" className="lg:col-span-2" title="Feel the room"
        body="A mood meter from your team's side: calm, nervous, euphoric, gutted. Plus what everyone around you is doing and one line to say.">
        <Room />
      </Card>
      <Card k="04" className="lg:col-span-2" title="Call it"
        body="Penalty coming? Guess what happens before you see it. Your hit rate lands on the recap card at full time.">
        <CallIt />
      </Card>
      <Card k="05" className="lg:col-span-2" title="Ask anything"
        body="Type or say any question about the match so far. Rookie answers like a friend, and never tells you what happens next.">
        <Ask />
      </Card>
      <Card k="06" className="lg:col-span-3" title="Your language"
        body={indic
          ? "English, Hinglish, or ten Indian languages in their own script. Rookie reads the big moments out loud, and you can talk back to it."
          : "Plain English, or Hinglish the way friends actually talk. Rookie can read the big moments out loud as they happen."}>
        <Langs indic={indic} />
      </Card>
      <Card k="07" className="lg:col-span-3" title="Fantasy, decoded"
        body="What fantasy football even is, in one line. Then a live points table, and who earned what at every moment.">
        <Fantasy />
      </Card>
      <Card k="08" className="lg:col-span-6" title="It learns you"
        body="Every rule you get the hang of unlocks a card in your Fan Dex, and the explanations get shorter. By the final whistle you'll need Rookie a lot less. That's the point.">
        <Dex />
      </Card>
    </SwipeRow>
  );
}

function Card({ k, title, body, children, className = "" }: { k: string; title: string; body: string; children: ReactNode; className?: string }) {
  return (
    <motion.article {...rise} transition={{ duration: 0.55 }}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border hair bg-turf p-6 transition-colors hover:border-white/25 ${className}`}>
      <span className="display pointer-events-none absolute -right-2 -top-6 text-[120px] font-black leading-none outline-text transition-transform duration-500 group-hover:-translate-y-1">{k}</span>
      <h3 className="display relative text-[28px] font-extrabold leading-none">{title}</h3>
      <p className="serif relative mt-2 max-w-[52ch] text-[15px] leading-snug text-mist">{body}</p>
      <div className="relative mt-6 flex flex-1 items-end">{children}</div>
    </motion.article>
  );
}

/* ---- the little pictures ---- */

function MomentStack() {
  const rows = [
    { min: "79'", tag: "Penalty", t: "France get a penalty", b: "A foul inside the box: one shot from 11 metres.", edge: "bg-fra" },
    { min: "52'", tag: "Yellow", t: "First booking of the game", b: "A formal warning. Two of these and you're off.", edge: "bg-arg" },
    { min: "36'", tag: "Goal", t: "Di María makes it 2–0", b: "A counter-attack from one end to the other.", edge: "bg-arg" },
  ];
  return (
    <div className="w-full space-y-2">
      {rows.map((r, i) => (
        <motion.div key={r.min} initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1 - i * 0.22, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.15 + i * 0.12 }}
          className="relative flex items-baseline gap-3 overflow-hidden rounded-xl border hair bg-turf-2 py-2.5 pl-4 pr-3">
          <i className={`absolute inset-y-0 left-0 w-[3px] ${r.edge}`} />
          <span className="label w-8 text-chalk">{r.min}</span>
          <span className="display text-lg font-bold leading-none">{r.t}</span>
          <span className="serif hidden truncate text-sm text-mist sm:inline">{r.b}</span>
          <span className="label ml-auto shrink-0">{r.tag}</span>
        </motion.div>
      ))}
    </div>
  );
}

function Telestrator() {
  return (
    <svg viewBox="0 0 200 120" className="w-full" aria-hidden>
      <rect x="1" y="1" width="198" height="118" rx="6" fill="#0b0b0c" stroke="#ffffff22" />
      <g fill="none" stroke="#f1efe955" strokeWidth=".8">
        <line x1="40" y1="1" x2="40" y2="119" /><rect x="150" y="25" width="49" height="70" /><rect x="180" y="45" width="19" height="30" />
      </g>
      <motion.line x1="128" x2="128" y1="6" y2="114" stroke="#ff6b3d" strokeWidth="1.6" strokeDasharray="4 3"
        initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1, delay: 0.3 }} />
      {[[120, 40], [124, 82], [104, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.5" fill="#5a78ff" stroke="#000" strokeWidth="1.5" />)}
      <circle cx="70" cy="70" r="4.5" fill="#75aadb" stroke="#000" strokeWidth="1.5" />
      <motion.circle cy="50" r="4.5" fill="#75aadb" stroke="#000" strokeWidth="1.5" initial={{ cx: 122 }} whileInView={{ cx: 136 }} viewport={{ once: true }} transition={{ duration: 1, delay: 1 }} />
      <motion.path d="M70 70 Q 100 40 136 50" fill="none" stroke="#f1efe9" strokeWidth="1.2" strokeDasharray="2 3"
        initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 1.6 }} />
      <motion.g initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 2.2 }}>
        <rect x="136" y="8" width="50" height="16" rx="8" fill="#ff6b3d" />
        <text x="161" y="19.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#000" fontFamily="var(--f-mono)">OFFSIDE</text>
      </motion.g>
    </svg>
  );
}

const MOODS = [["Calm", 2], ["Nervous", 5], ["Buzzing", 7], ["Euphoric", 10], ["Gutted", 1]] as const;
function Room() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % MOODS.length), 1800); return () => clearInterval(t); }, []);
  const [word, n] = MOODS[i];
  return (
    <div className="w-full">
      <AnimatePresence mode="wait">
        <motion.p key={word} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="display text-5xl font-black leading-none">{word}</motion.p>
      </AnimatePresence>
      <div className="mt-3 flex h-10 items-end gap-1">
        {Array.from({ length: 14 }, (_, k) => (
          <motion.i key={k} className="block flex-1 rounded-sm" animate={{ height: `${20 + k * 5.5}%`, backgroundColor: k < n * 1.4 ? (n >= 10 ? "#ff6b3d" : "#f1efe9") : "#ffffff1a" }} transition={{ duration: 0.4, delay: k * 0.02 }} />
        ))}
      </div>
    </div>
  );
}

function CallIt() {
  const [pick, setPick] = useState<number | null>(null);
  const opts = ["Left", "Middle", "Right"];
  return (
    <div className="w-full">
      <svg viewBox="0 0 200 70" className="w-full" aria-hidden>
        <rect x="30" y="8" width="140" height="56" fill="none" stroke="#f1efe9" strokeWidth="3" />
        <g stroke="#ffffff18">{Array.from({ length: 13 }, (_, k) => <line key={k} x1={30 + k * 11.6} y1="8" x2={30 + k * 11.6} y2="64" />)}{Array.from({ length: 5 }, (_, k) => <line key={k} x1="30" y1={8 + k * 14} x2="170" y2={8 + k * 14} />)}</g>
        {pick != null && <motion.circle r="6" fill="#f1efe9" initial={{ cx: 100, cy: 80 }} animate={{ cx: 55 + pick * 45, cy: 36 }} transition={{ type: "spring", stiffness: 120, damping: 12 }} />}
      </svg>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {opts.map((o, k) => (
          <button key={o} onClick={() => setPick(k)}
            className={`h-10 rounded-full border text-sm font-semibold transition ${pick === k ? "border-transparent bg-chalk text-black" : "border-white/20 hover:border-white/45"}`}>{o}</button>
        ))}
      </div>
      <p className="label mt-2 h-4">{pick == null ? "Go on, pick one" : "Locked in. Now watch."}</p>
    </div>
  );
}

function Ask() {
  return (
    <div className="w-full space-y-2 text-[14px]">
      <motion.p initial={{ opacity: 0, x: 16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.2 }}
        className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-chalk px-3.5 py-2 text-black">Why did they add more time?</motion.p>
      <motion.p initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.8 }}
        className="serif w-fit max-w-[90%] rounded-2xl rounded-bl-sm border hair bg-turf-2 px-3.5 py-2 leading-snug">{CONCEPTS.added_time.en} Injuries, subs and the VAR check all stopped the clock.</motion.p>
    </div>
  );
}

function Langs({ indic }: { indic: boolean }) {
  const lines = [
    { name: "English", t: CONCEPTS.offside.en },
    { name: "Hinglish", t: CONCEPTS.offside.hi },
  ];
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % lines.length), 3200); return () => clearInterval(t); }, [lines.length]);
  const chips = indic ? ["English", "Hinglish", ...TONGUES.map((x) => x.name)] : ["English", "Hinglish"];
  return (
    <div className="w-full">
      <div className="flex flex-wrap gap-1.5">
        {chips.map((c, k) => (
          <span key={c} className={`rounded-full border px-3 py-1 text-sm transition-colors ${k === i ? "border-transparent bg-chalk text-black" : "border-white/15 text-chalk/80"}`}>{c}</span>
        ))}
      </div>
      <div className="mt-4 rounded-xl border hair bg-turf-2 p-4">
        <p className="label">Offside, in {lines[i].name}</p>
        <AnimatePresence mode="wait">
          <motion.p key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="serif mt-1 text-[16px] leading-snug">{lines[i].t}</motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

function Fantasy() {
  const rows = [
    ["Goal by a forward", FANTASY.goal.FWD],
    ["Assist", FANTASY.assist],
    ["Shot on target", FANTASY.shotOnTarget],
    ["Save by the keeper", FANTASY.save],
    ["Yellow card", FANTASY.yellow],
  ] as const;
  return (
    <div className="w-full">
      <ul className="divide-y divide-white/10 rounded-xl border hair bg-turf-2 px-4">
        {rows.map(([what, pts], i) => (
          <motion.li key={what} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.1 + i * 0.1 }}
            className="flex items-center justify-between py-2 text-[15px]">
            <span>{what}</span>
            <span className={`display text-xl font-black tabular ${pts < 0 ? "text-heat" : ""}`}>{pts > 0 ? `+${pts}` : pts}</span>
          </motion.li>
        ))}
      </ul>
      <p className="label mt-2">Approx. points per action</p>
    </div>
  );
}

function Dex() {
  const unlocked = 6;
  return (
    <div className="w-full">
      <div className="flex flex-wrap gap-2">
        {CONCEPT_IDS.map((id, i) => {
          const on = i < unlocked;
          return (
            <motion.span key={id} initial={{ opacity: 0, scale: 0.8 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.04 }}
              className={`items-center gap-2 rounded-lg border px-3 py-2 text-sm ${on ? "border-transparent bg-chalk font-semibold text-black" : "border-dashed border-white/20 text-mist"} ${i >= unlocked + 3 ? "hidden md:flex" : "flex"}`}>
              {on ? "✓" : "?"} {on ? CONCEPTS[id].name : "Locked"}
            </motion.span>
          );
        })}
      </div>
      <p className="label mt-3">{unlocked} of {CONCEPT_IDS.length} rules learned</p>
    </div>
  );
}

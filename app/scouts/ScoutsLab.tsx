"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { speak, stopSpeech } from "@/lib/voice";
import { unlockAudio } from "@/lib/sfx";
import { Kicks, KICKS_CELS, type KicksMood } from "@/components/Kicks";
import { MascotAvatar, type MascotId, type MascotMood } from "./Mascots";

type ScenarioId = "offside" | "goal" | "booing" | "penalty";

interface Turn { who: "you" | "bot"; text: string }
interface Character {
  id: MascotId;
  name: string;
  role: string;
  tagline: string;
  voiceNote: string;
  traits: string[];
  /** What it sounds like across each scenario. */
  lines: Record<ScenarioId, { say: string; convo: Turn[] }>;
}

const MOODS: { id: MascotMood; label: string; hint: string }[] = [
  { id: "idle", label: "Watching", hint: "Tracking the play quietly" },
  { id: "listening", label: "Listening", hint: "Mic open, waiting for your question" },
  { id: "talking", label: "Talking", hint: "Reading an answer or commentary aloud" },
  { id: "goal", label: "Goal!", hint: "Big moment celebration" },
  { id: "var", label: "VAR / Offside", hint: "Skeptical review check" },
  { id: "card", label: "Card", hint: "Foul & booking reaction" },
];

const SCENARIOS: { id: ScenarioId; label: string; context: string; mood: MascotMood; oldRookie: string }[] = [
  {
    id: "offside",
    label: "1. Offside Q&A",
    context: 'Viewer asks: "Wait, why did the ref blow the whistle? Nobody even touched him."',
    mood: "var",
    oldRookie: "That was offside. The attacker was ahead of the last defender when the ball was passed. Play restarts with a free kick for the defending team.",
  },
  {
    id: "goal",
    label: "2. 80' Equalizer",
    context: "Live commentary as France scores out of nowhere to make it 2-2.",
    mood: "goal",
    oldRookie: "Goal for France. Mbappe scored from inside the box. The score is now 2-2 with ten minutes remaining.",
  },
  {
    id: "booing",
    label: "3. Crowd Booing",
    context: 'Viewer asks: "Why is everyone suddenly furious at #10?"',
    mood: "card",
    oldRookie: "The crowd is reacting because the player went down without clear contact. The referee decided it was not a foul.",
  },
  {
    id: "penalty",
    label: "4. Penalty Pause",
    context: 'Pre-kick "Call It" freeze just before the striker steps up.',
    mood: "listening",
    oldRookie: "A penalty has been awarded. The striker will take a shot from 12 yards against the goalkeeper. Pick what you think will happen.",
  },
];

const CHARACTERS: Character[] = [
  {
    id: "kicks",
    name: "Kicks",
    role: "The ball itself, printed in halftone",
    tagline: "Playful, zero-ego, brings instant watch-party warmth.",
    voiceNote: "Upbeat and expressive, turns confusing rules into quick mental pictures without ever feeling like a lecture.",
    traits: ["Halftone print", "Playful & warm", "Static poses"],
    lines: {
      offside: {
        say: "Aha, sneaky one! No foul at all — he sprinted behind the last defender a split second before the pass left. Gotta wait for the kick before you take off.",
        convo: [
          { who: "you", text: "Wait, why did the ref blow the whistle? Nobody touched him." },
          { who: "bot", text: "Aha, sneaky one! No foul at all — he took off behind the last defender a split second before the pass left. That's offside." },
          { who: "you", text: "So he basically left early?" },
          { who: "bot", text: "Spot on! Think of it like a false start in a sprint — time the run with the pass and you're golden." },
        ],
      },
      goal: {
        say: "BOOM! Did you see that bend?! Two goals in ninety seconds and suddenly the roof is coming off the stadium. Strap back in!",
        convo: [
          { who: "bot", text: "BOOM! Did you see that bend?! Two goals in ninety seconds and suddenly the roof is coming off the stadium. 2-2 — strap back in!" },
        ],
      },
      booing: {
        say: "Oooh, Oscar-worthy tumble right there. Barely a breeze on his ankles and he went flying — no wonder the whole stadium is letting him hear it.",
        convo: [
          { who: "you", text: "Why is everyone suddenly furious at #10?" },
          { who: "bot", text: "Oooh, Oscar-worthy tumble right there. Barely a breeze on his ankles and he hit the turf like a bowling pin — ref wasn't fooled for a second." },
        ],
      },
      penalty: {
        say: "Hold your breath! Keeper's bouncing on the line, striker's staring down the corner — call it right now before he runs up!",
        convo: [
          { who: "bot", text: "Hold your breath! Keeper's bouncing on the line trying to rattle him, striker's dead calm. Call it — tucked in, saved, or off the bar?" },
        ],
      },
    },
  },
  {
    id: "twelve",
    name: "#12",
    role: "The 12th man in the seat next to you",
    tagline: "Pure watch-party energy. On your side, never talks down.",
    voiceNote: "Feels like your favorite friend on the couch — reacts with genuine emotion first, then explains in plain everyday words.",
    traits: ["Mundial print art", "Reacts with you", "Zero ego"],
    lines: {
      offside: {
        say: "Haha fair question, it looks weird at first! He basically took off too early and snuck behind the defenders before his teammate passed. Ref says nope, start over.",
        convo: [
          { who: "you", text: "Wait, why did the ref blow the whistle? Nobody touched him." },
          { who: "bot", text: "Haha fair question, it always looks weird! He basically took off early and snuck behind the defenders before his teammate even kicked it. Offside." },
          { who: "you", text: "Okay that makes way more sense now." },
          { who: "bot", text: "Right? Once you see it twice, you'll start yelling offside at the TV before the ref even lifts the flag." },
        ],
      },
      goal: {
        say: "NO WAY! Are you kidding me?! Two goals out of thin air and suddenly the whole stadium is shaking. Take a breath, we've got a final again!",
        convo: [
          { who: "bot", text: "NO WAY! Are you kidding me?! Two goals out of nowhere and suddenly the entire stadium just woke up. Take a breath — this match is wide open." },
        ],
      },
      booing: {
        say: "Oh, the crowd thinks he totally faked that fall. Barely got clipped and hit the grass like he'd been tackled by a truck.",
        convo: [
          { who: "you", text: "Why is everyone suddenly furious at #10?" },
          { who: "bot", text: "Oh, the crowd thinks he totally faked it. Barely got clipped and hit the grass looking straight at the ref. Rival fans never let that slide." },
        ],
      },
      penalty: {
        say: "Okay, mute the room for five seconds — heart rate check! Striker looks ice cold, keeper's trying to get in his head. Who wins this?",
        convo: [
          { who: "bot", text: "Heart rate check! Striker looks ice cold, keeper's bouncing on the line trying to rattle him. Quick, call it before he runs up!" },
        ],
      },
    },
  },
  {
    id: "keep",
    name: "Keep",
    role: "The backup goalkeeper",
    tagline: "Calm, dry humor, sees the whole pitch from the back.",
    voiceNote: "Unflappable, slightly wry. Speaks like someone who spends 90 minutes watching patterns develop from the goal line.",
    traits: ["Calm narrator", "Dry wit", "Big-picture clarity"],
    lines: {
      offside: {
        say: "Yeah, confusing if you don't spot the flag. He got a head start behind the last defender before the pass was even kicked. You can't camp out back there.",
        convo: [
          { who: "you", text: "Wait, why did the ref blow the whistle? Nobody touched him." },
          { who: "bot", text: "Yeah, confusing if you miss the flag. He jumped the gun and stood behind the last defender before the pass even left the foot — that's offside." },
          { who: "you", text: "So he's just supposed to stand there and wait?" },
          { who: "bot", text: "Pretty much! Hold your run for half a second, let the pass happen, *then* sprint. Timing it is half the art." },
        ],
      },
      goal: {
        say: "Oh, from back here you could see that gap opening a mile off. Nobody tracked the runner, and you just cannot give Mbappe half a yard.",
        convo: [
          { who: "bot", text: "Oh, from back here you could see that gap opening a mile off. Nobody tracked the runner, and you just cannot give Mbappe half a yard. 2-2 — whole game just flipped." },
        ],
      },
      booing: {
        say: "Classic dive, honestly. Minimal touch on the boot, maximum drama on the landing. Even his own teammates aren't arguing too hard.",
        convo: [
          { who: "you", text: "Why is everyone suddenly furious at #10?" },
          { who: "bot", text: "Classic dive, honestly. Minimal touch on the boot, maximum drama on the landing. The crowd hates seeing someone fish for a free kick like that." },
        ],
      },
      penalty: {
        say: "Alright, watch the keeper's hips right before the whistle. He's already leaning left — if the striker spots it, he's going straight down the middle.",
        convo: [
          { who: "bot", text: "Watch the keeper's hips right before the run-up. He's already leaning left. What's your read — top corner, saved, or pure nerve down the middle?" },
        ],
      },
    },
  },
  {
    id: "scout",
    name: "Scout",
    role: "Your pitch-side race engineer",
    tagline: "Sharp, warm, drops tiny details nobody else noticed.",
    voiceNote: "Crisp like an F1 race engineer in your ear, minus the corporate stiffness. Makes you feel like you have insider intel.",
    traits: ["Insider details", "Crisp & warm", "Headset co-pilot"],
    lines: {
      offside: {
        say: "Good catch — no foul at all. Watch the moment the pass is hit: his shoulder is half a step past the last blue shirt. That trips the offside line.",
        convo: [
          { who: "you", text: "Wait, why did the ref blow the whistle? Nobody touched him." },
          { who: "bot", text: "Good catch — no foul at all. Freeze the moment the pass is struck: his shoulder is half a step past the last defender. That's offside." },
          { who: "you", text: "Wait, even just a shoulder counts?" },
          { who: "bot", text: "Yep, any body part you can legally score with. Arms don't count, shoulders do. Harsh, I know." },
        ],
      },
      goal: {
        say: "There it is! Watch the sequence before the shot — he dragged two defenders right, then peeled off into dead space. 2-2, ninety seconds of chaos.",
        convo: [
          { who: "bot", text: "There it is! Two goals in ninety seconds — he dragged both center-backs right, peeled into open space, and buried it. Completely new match now." },
        ],
      },
      booing: {
        say: "They think he bought that fall. Look at the replay — he starts going down a split second before the tackle even arrives. Ref waved it right away.",
        convo: [
          { who: "you", text: "Why is everyone suddenly furious at #10?" },
          { who: "bot", text: "They think he bought it. Watch his back foot — he starts falling before the defender's boot even gets there. Ref wasn't having it." },
        ],
      },
      penalty: {
        say: "Big moment. He's put his last three penalties low to the keeper's right — does he trust it again under pressure or switch sides?",
        convo: [
          { who: "bot", text: "Quick note before he kicks: he loves going low right under pressure. Keeper probably knows it too. Call it — does he stick or switch?" },
        ],
      },
    },
  },
  {
    id: "tally",
    name: "Tally",
    role: "The living stadium scoreboard",
    tagline: "Snappy, sharp-tongued, flips moods in a heartbeat.",
    voiceNote: "Punchy, rhythmic, energetic — never rambles. Every sentence lands like a clean split-flap clack.",
    traits: ["Ultra-snappy", "High rhythm", "Zero fluff"],
    lines: {
      offside: {
        say: "No foul — offside. He crossed behind the last defender a beat too early. Ball goes the other way, clean and simple.",
        convo: [
          { who: "you", text: "Wait, why did the ref blow the whistle? Nobody touched him." },
          { who: "bot", text: "No foul — offside. He stepped behind the last defender a beat before the pass left. Rule says you can't cherry-pick." },
          { who: "you", text: "So how close was it?" },
          { who: "bot", text: "About half a yard. Close enough to sting, clear enough that nobody's arguing." },
        ],
      },
      goal: {
        say: "FLIP THE BOARD! 2-2! Ninety seconds ago this match was over — now nobody's sitting down. Pure chaos.",
        convo: [
          { who: "bot", text: "FLIP THE BOARD! 2-2! Ninety seconds ago Argentina had one hand on the trophy — now the whole stadium is on its feet." },
        ],
      },
      booing: {
        say: "Soft fall, loud crowd. He went looking for a penalty, ref spotted it instantly, and the stands are letting him hear it.",
        convo: [
          { who: "you", text: "Why is everyone suddenly furious at #10?" },
          { who: "bot", text: "Soft fall, loud crowd. He went hunting for a foul, ref waved play on, and the stadium isn't forgiving him anytime soon." },
        ],
      },
      penalty: {
        say: "Twelve yards. One kick. Keeper versus striker, zero second chances. Lock your call in — goal, save, or woodwork?",
        convo: [
          { who: "bot", text: "Twelve yards. One kick. No walls, no help, just nerve. Lock your call in before the whistle." },
        ],
      },
    },
  },
  {
    id: "chalk",
    name: "Chalk",
    role: "The tactics-board sprite",
    tagline: "Visual thinker — makes complicated plays click instantly.",
    voiceNote: "Curious, clear, playful. Naturally paints mental pictures ('see that pocket?', 'draw an imaginary line') that match the telestrator.",
    traits: ["Visual clarity", "Curious & playful", "Telestrator native"],
    lines: {
      offside: {
        say: "Draw an imaginary line across the last defender. The second that pass was kicked, the attacker was already on the wrong side of it — that's all offside is.",
        convo: [
          { who: "you", text: "Wait, why did the ref blow the whistle? Nobody touched him." },
          { who: "bot", text: "Picture a chalk line right across the last defender. The instant the pass was kicked, the attacker was already over it — that's all offside is." },
          { who: "you", text: "Ohhh, so the line moves with the defender?" },
          { who: "bot", text: "Exactly! It slides up and down the pitch with them. Sometimes defenders step forward together on purpose just to trap strikers across it." },
        ],
      },
      goal: {
        say: "Look at the triangle they just carved out on the left! One quick wall-pass, the defender gets pulled out of shape, and boom — wide open net.",
        convo: [
          { who: "bot", text: "Look at the triangle they just carved out on the left! One quick pass, the defender gets pulled out of shape, and suddenly the whole corner is wide open. 2-2!" },
        ],
      },
      booing: {
        say: "See the gap between the two boots? Barely brushed him, yet he went flying. Fans can spot a theatrical dive from the top row.",
        convo: [
          { who: "you", text: "Why is everyone suddenly furious at #10?" },
          { who: "bot", text: "See the daylight between their boots? Barely brushed him, yet he went flying. Even without a replay, the whole stadium smelled a dive." },
        ],
      },
      penalty: {
        say: "Look at the two top corners — that's almost impossible for a keeper to reach, but miss by an inch and it's in row Z. Safe low shot or go for glory?",
        convo: [
          { who: "bot", text: "Picture the goal in thirds: low corners are safer, top corners are unstoppable if you don't sky it. Which angle does he pick?" },
        ],
      },
    },
  },
];

export default function ScoutsLab() {
  const [mood, setMood] = useState<MascotMood>("idle");
  const [scenario, setScenario] = useState<ScenarioId>("offside");
  const [speakingId, setSpeakingId] = useState<MascotId | null>(null);
  const [spotlight, setSpotlight] = useState<MascotId | null>(null);
  const [poked, setPoked] = useState<Partial<Record<MascotId, MascotMood>>>({});
  const [kicksPose, setKicksPose] = useState<KicksMood>("idle");
  const [celPlaying, setCelPlaying] = useState(true);
  const [celFrame, setCelFrame] = useState(0);
  const [celFps, setCelFps] = useState<number | undefined>(undefined);
  const [showOld, setShowOld] = useState(true);

  useEffect(() => () => stopSpeech(), []);

  const currentScenario = SCENARIOS.find((s) => s.id === scenario)!;

  function pickScenario(id: ScenarioId) {
    setScenario(id);
    const sc = SCENARIOS.find((s) => s.id === id)!;
    setMood(sc.mood);
    setPoked({});
  }

  function hear(c: Character) {
    unlockAudio();
    if (speakingId === c.id) {
      stopSpeech();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(c.id);
    void speak(c.lines[scenario].say, "en-IN", false).done.then(() => {
      setSpeakingId((cur) => (cur === c.id ? null : cur));
    });
  }

  function poke(id: MascotId) {
    const order: MascotMood[] = ["idle", "listening", "talking", "goal", "var", "card"];
    const cur = poked[id] ?? mood;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    setPoked((p) => ({ ...p, [id]: next }));
  }

  const moodOf = (id: MascotId): MascotMood => (speakingId === id ? "talking" : poked[id] ?? mood);
  const spotChar = spotlight ? CHARACTERS.find((c) => c.id === spotlight)! : null;

  return (
    <main className="mx-auto min-h-dvh max-w-[1440px] px-4 pb-16 pt-4 sm:px-6">
      {/* top bar */}
      <header className="sticky top-0 z-30 -mx-4 mb-6 flex flex-wrap items-center gap-3 border-b hair bg-black/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <Link href="/" className="display text-xl font-extrabold hover:text-white">← Home</Link>
        <span className="text-dim">/</span>
        <span className="display text-xl font-extrabold">Character Casting Studio</span>
        <span className="label hidden rounded-full border hair px-2.5 py-0.5 sm:inline">6 finalists · illustrated art + rubber-hose</span>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setShowOld((v) => !v)}
            className={`h-9 rounded-full border px-3.5 text-xs font-semibold transition ${showOld ? "border-heat/70 bg-heat/15 text-chalk" : "hair text-mist hover:text-chalk"}`}
          >
            {showOld ? "Comparing vs old Rookie" : "Compare vs old Rookie"}
          </button>
          <Link href="/watch" className="flex h-9 items-center rounded-full bg-white/10 px-3.5 text-xs font-semibold hover:bg-white/15">
            Watch page
          </Link>
        </div>
      </header>

      {/* Kicks Stop-Motion Cel Animation Studio */}
      <section className="panel mb-6 overflow-hidden">
        <div className="grid items-center gap-6 p-5 lg:grid-cols-[270px_1fr]">
          <div className="mx-auto flex flex-col items-center">
            <button
              type="button"
              onClick={() => setCelPlaying((p) => !p)}
              title="Click to pause or resume cel playback"
              className="rounded-2xl p-2 transition hover:bg-white/[0.03]"
            >
              <Kicks
                mood={speakingId === "kicks" ? "talking" : kicksPose}
                size={236}
                playing={celPlaying}
                frame={celPlaying ? undefined : celFrame}
                fps={celFps}
                onFrame={setCelFrame}
              />
            </button>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
              <span className="rounded-full border hair bg-black px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-chalk">
                F{celFrame + 1}/{KICKS_CELS[speakingId === "kicks" ? "talking" : kicksPose].frames.length} · {KICKS_CELS[speakingId === "kicks" ? "talking" : kicksPose].frames[celFrame % KICKS_CELS[speakingId === "kicks" ? "talking" : kicksPose].frames.length]?.label}
              </span>
              <button
                type="button"
                onClick={() => setCelPlaying((p) => !p)}
                className="rounded-full border hair bg-white/10 px-2.5 py-0.5 font-mono text-[10px] uppercase text-chalk hover:bg-white/15"
              >
                {celPlaying ? "Pause" : "Play"}
              </button>
              {([
                [undefined, "60fps"],
                [24, "24fps"],
                [12, "12fps"],
              ] as [number | undefined, string][]).map(([r, label]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setCelFps(r)}
                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${celFps === r ? "border-chalk bg-chalk text-black" : "hair text-mist hover:text-chalk"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label text-heat">Kicks · Smooth Rubber-Hose Animation</span>
              <span className="rounded-full border border-white/15 px-2.5 py-0.5 font-mono text-[10px] text-mist">60fps Catmull-Rom splines · 2-bone IK · anchored sockets</span>
            </div>
            <h1 className="display mt-1 text-4xl font-extrabold leading-none sm:text-5xl">Kicks, live in motion.</h1>
            <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-mist">
              Continuous 60fps rubber-hose animation driven by 2-bone constant-length IK limbs, ankle-locked sneakers, 3D spherical face parallax, and smooth cross-mood blending. Switch between silky 60fps, 24fps film, or 12fps classic 2s — or click any keyframe below to inspect it paused.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {([
                ["idle", "Idle (Stride)"],
                ["goal", "Goal! (Leap)"],
                ["red_card", "Red Card (Pocket→Send Off)"],
                ["yellow_card", "Yellow Card (Book+Wag)"],
                ["offside", "Offside (Flag Snap)"],
                ["var", "VAR (TV Box)"],
                ["listening", "Listening (Ear Cup)"],
                ["talking", "Talking (Lip-Sync)"],
              ] as [KicksMood, string][]).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => { setKicksPose(id); setCelFrame(0); setCelPlaying(true); setCelFps(undefined); }}
                  className={`h-9 rounded-full px-3.5 text-xs font-semibold transition ${kicksPose === id ? "bg-chalk text-black" : "border hair bg-black/60 text-mist hover:border-white/35 hover:text-chalk"}`}
                >
                  {label}
                </button>
              ))}
              <button
                onClick={() => hear(CHARACTERS[0])}
                className={`h-9 rounded-full px-4 text-xs font-semibold transition ${speakingId === "kicks" ? "bg-chalk text-black" : "bg-heat/90 text-black hover:bg-heat"}`}
              >
                {speakingId === "kicks" ? "Stop Kicks" : "Hear Kicks speak"}
              </button>
            </div>
            {/* Live filmstrip of ALL cels in the selected animation! */}
            <p className="label mt-4 mb-2">Cel sheet · {kicksPose.replace("_", " ")} (click any frame to freeze &amp; inspect)</p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {KICKS_CELS[kicksPose].frames.map((f, i) => (
                <button
                  key={`${kicksPose}-${i}`}
                  onClick={() => { setCelPlaying(false); setCelFrame(i); }}
                  className={`flex flex-col items-center rounded-xl border p-1.5 transition ${celFrame === i ? "border-heat bg-heat/10" : "hair bg-black/50 hover:border-white/30"}`}
                >
                  <Kicks mood={kicksPose} frame={i} size={68} />
                  <span className="mt-0.5 font-mono text-[9px] uppercase text-mist">F{i + 1} · {f.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* intro + global controls */}
      <section className="mb-6 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="panel p-5">
          <p className="label">1 · Puppeteer all 5 at once (or click any mascot to cycle its mood)</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {MOODS.map((m) => (
              <button
                key={m.id}
                onClick={() => { setMood(m.id); setPoked({}); }}
                title={m.hint}
                className={`h-9 rounded-full px-4 text-sm font-semibold transition ${mood === m.id && Object.keys(poked).length === 0 ? "bg-chalk text-black" : "border hair bg-black/50 text-mist hover:border-white/35 hover:text-chalk"}`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-xs text-mist">
            Active mood: <span className="text-chalk">{MOODS.find((m) => m.id === mood)?.hint}</span>. Hit <span className="text-chalk">Hear it</span> on any card to watch that mascot talk aloud with live TTS.
          </p>
        </div>

        <div className="panel p-5">
          <p className="label">2 · Pick a match moment to compare how they talk</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                onClick={() => pickScenario(sc.id)}
                className={`h-9 rounded-full px-3.5 text-sm font-semibold transition ${scenario === sc.id ? "bg-chalk text-black" : "border hair bg-black/50 text-mist hover:border-white/35 hover:text-chalk"}`}
              >
                {sc.label}
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-xs text-chalk/85">{currentScenario.context}</p>
        </div>
      </section>

      {/* Old Rookie baseline comparison */}
      <AnimatePresence initial={false}>
        {showOld && (
          <motion.section
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
            className="mb-6 overflow-hidden"
          >
            <div className="rounded-xl border border-heat/35 bg-heat/[0.06] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="label text-heat">Before · Old &ldquo;Rookie&rdquo; robotic tone</span>
                <span className="text-xs text-mist">(stiff pundit prompt + clipped sentences)</span>
              </div>
              <p className="serif mt-1 text-[16px] text-mist">&ldquo;{currentScenario.oldRookie}&rdquo;</p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* 5 mascot cards */}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CHARACTERS.map((c) => {
          const m = moodOf(c.id);
          const isTalking = speakingId === c.id;
          const scene = c.lines[scenario];
          return (
            <article key={c.id} className={`panel flex flex-col overflow-hidden transition-colors ${isTalking ? "border-heat/80" : ""}`}>
              {/* stage */}
              <div className="relative flex items-center gap-4 border-b hair bg-[radial-gradient(circle_at_25%_50%,rgba(255,255,255,0.06),transparent_65%)] p-5">
                <button
                  type="button"
                  onClick={() => poke(c.id)}
                  title="Click to cycle this mascot's expression"
                  className="group relative rounded-2xl p-1 transition hover:bg-white/[0.04]"
                >
                  <MascotAvatar id={c.id} mood={m} size={138} />
                  <span className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border hair bg-black/90 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-mist opacity-80 group-hover:text-chalk">
                    {m}
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="label">{c.role}</p>
                  <h2 className="display mt-0.5 text-4xl font-extrabold leading-none">{c.name}</h2>
                  <p className="mt-2 text-[13.5px] leading-snug text-chalk/85">{c.tagline}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {c.traits.map((t) => (
                      <span key={t} className="rounded-full border border-white/15 px-2 py-0.5 font-mono text-[10px] text-mist">{t}</span>
                    ))}
                  </div>
                </div>
              </div>

              {/* conversation preview */}
              <div className="flex flex-1 flex-col p-4">
                <p className="label mb-2">How {c.name} sounds · {currentScenario.label.slice(3)}</p>
                <div className="space-y-2">
                  {scene.convo.map((turn, idx) => (
                    <div
                      key={idx}
                      className={
                        turn.who === "you"
                          ? "ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-white/10 px-3 py-1.5 text-[13px] text-chalk"
                          : "max-w-[96%] rounded-2xl rounded-bl-sm border hair bg-black/60 px-3.5 py-2.5"
                      }
                    >
                      {turn.who === "bot" ? (
                        <p className="serif text-[15.5px] leading-snug text-chalk">{turn.text}</p>
                      ) : (
                        <span>{turn.text}</span>
                      )}
                    </div>
                  ))}
                </div>

                <p className="mt-3 text-xs leading-relaxed text-mist">{c.voiceNote}</p>

                {/* actions */}
                <div className="mt-auto flex items-center gap-2 pt-4">
                  <button
                    onClick={() => hear(c)}
                    className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-xs font-semibold transition ${isTalking ? "animate-pulse bg-heat text-black" : "bg-chalk text-black hover:bg-white"}`}
                  >
                    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
                      <path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor" />
                      <path d="M11.5 5.5a3.5 3.5 0 0 1 0 5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                    </svg>
                    {isTalking ? "Stop voice" : `Hear ${c.name}`}
                  </button>
                  <button
                    onClick={() => setSpotlight(c.id)}
                    className="h-9 rounded-full border hair px-3.5 text-xs font-semibold text-chalk hover:border-white/40"
                  >
                    Preview in watch UI
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* In-context Watch UI spotlight modal */}
      <AnimatePresence>
        {spotChar && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setSpotlight(null)}
            className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="panel w-full max-w-2xl overflow-hidden"
            >
              {/* mock watch header */}
              <div className="flex items-center gap-3 border-b hair bg-black px-4 py-3">
                <div className="flex items-center gap-2">
                  <MascotAvatar id={spotChar.id} mood={moodOf(spotChar.id)} size={36} />
                  <span className="display text-xl font-extrabold">{spotChar.name}</span>
                </div>
                <span className="label hidden sm:inline">· ARG 2 - 2 FRA · 81&apos;</span>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    onClick={() => hear(spotChar)}
                    className="h-8 rounded-full bg-chalk px-3 text-xs font-semibold text-black"
                  >
                    {speakingId === spotChar.id ? "Stop" : "Hear live line"}
                  </button>
                  <button onClick={() => setSpotlight(null)} className="grid size-8 place-items-center rounded-full bg-white/10 text-sm hover:bg-white/20" aria-label="Close">✕</button>
                </div>
              </div>

              {/* mock Ask panel with living companion header */}
              <div className="p-5">
                <div className="mb-4 flex items-center gap-4 rounded-xl border hair bg-black/70 p-4">
                  <MascotAvatar id={spotChar.id} mood={moodOf(spotChar.id)} size={82} />
                  <div className="min-w-0 flex-1">
                    <p className="label text-chalk">{spotChar.name} · {MOODS.find((x) => x.id === moodOf(spotChar.id))?.label}</p>
                    <p className="serif mt-1 text-[17px] leading-snug text-chalk">
                      &ldquo;{spotChar.lines[scenario].say}&rdquo;
                    </p>
                  </div>
                </div>

                {/* quick state test inside modal */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="label mr-1">Test reaction:</span>
                  {MOODS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setPoked((p) => ({ ...p, [spotChar.id]: m.id }))}
                      className={`h-8 rounded-full px-3 text-xs font-semibold ${moodOf(spotChar.id) === m.id ? "bg-chalk text-black" : "bg-white/10 text-mist hover:text-chalk"}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

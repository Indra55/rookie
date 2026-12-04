"use client";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { HT } from "@/components/Halftone";
import { setPrefs } from "@/lib/learn";
import { useSarvam } from "@/lib/voice";

/** Two real moments from the 2022 final, drawn as one halftone picture: the penalty, then the goal. */
const BEATS = [
  {
    min: "21'", tag: "Penalty",
    text: "Di María was tripped inside the box. That's a penalty: one free shot from 11 metres, with only the keeper to beat.",
    keeper: { x: 50, r: 0 }, ball: { x: 50, y: 84, s: 12 },
  },
  {
    min: "23'", tag: "Goal",
    text: "Messi sends the keeper the wrong way. 1–0 Argentina, and that's why the whole room is on its feet.",
    keeper: { x: 34, r: -58 }, ball: { x: 68, y: 36, s: 10 },
  },
];

export function Hero() {
  const reduce = useReducedMotion();
  const indic = useSarvam();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setI((x) => (x + 1) % BEATS.length), i === 0 ? 5200 : 4200);
    return () => clearTimeout(t);
  }, [i, reduce]);
  const b = BEATS[i];
  const ease = "1s cubic-bezier(.2,.8,.2,1)";

  return (
    <section className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-24 pt-14 sm:px-8 lg:grid-cols-[1.25fr_1fr] lg:gap-16 lg:pb-32 lg:pt-24">
      <div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="label">For people new to football</motion.p>
        <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          className="display mt-5 text-[46px] font-extrabold leading-[.9] sm:text-[80px]">
          The room went mad.
          <span className="block text-mist">Here&apos;s why.</span>
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}
          className="serif mt-7 max-w-[42ch] text-xl leading-snug text-chalk/85">
          Watch a match with a friend who explains every goal, card and offside in plain words, the moment it happens,
          and says less as you learn.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.25 }}
          className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
          <Link href="/watch" onClick={() => setPrefs({})}
            className="inline-flex h-13 items-center rounded-full bg-chalk px-7 text-base font-semibold text-black transition hover:bg-white">
            Watch the 2022 World Cup final
          </Link>
          <a href="#any" className="text-base text-chalk/80 underline decoration-white/25 underline-offset-4 transition hover:text-chalk hover:decoration-white/60">
            or bring your own match
          </a>
        </motion.div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-6 text-sm text-mist">
          No sign up. In English, Hinglish{indic ? " and ten Indian languages" : ""}.
        </motion.p>
      </div>

      <motion.figure initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }} className="mx-auto w-full max-w-[520px]">
        <HT cell={9} blur={14} tint="linear-gradient(160deg, #f1efe9 40%, #75aadb 100%)" className="aspect-[5/4] rounded-2xl">
          {/* floodlit grass in front of the goal */}
          <i className="absolute rounded-[50%]" style={{ left: "-10%", right: "-10%", top: "58%", height: "70%", background: "radial-gradient(closest-side, #8a8a8a, #000)" }} />
          {/* the net */}
          <i className="absolute bg-[#3c3c3c]" style={{ left: "16%", top: "14%", width: "68%", height: "50%" }} />
          {/* the goal frame */}
          <i className="absolute border-[24px] border-b-0 border-white" style={{ left: "16%", top: "14%", width: "68%", height: "50%" }} />
          {/* the keeper: stands in the middle, then dives */}
          <i className="absolute rounded-[40px] bg-[#e6e6e6]"
            style={{ left: `${b.keeper.x}%`, top: "42%", width: "12%", height: "38%", transform: `translate(-50%, -50%) rotate(${b.keeper.r}deg)`, transition: `left ${ease}, transform ${ease}` }} />
          {/* the ball: on the spot, then in the net */}
          <i className="spot" style={{ left: `${b.ball.x}%`, top: `${b.ball.y}%`, width: `${b.ball.s}%`, transition: `left ${ease}, top ${ease}, width ${ease}` }} />
        </HT>
        <figcaption className="mt-5 min-h-[92px] border-l-2 border-chalk pl-4">
          <AnimatePresence mode="wait">
            <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35 }}>
              <p className="label"><span className="text-chalk">{b.min} {b.tag}</span> · Rookie, Argentina v France</p>
              <p className="serif mt-1.5 text-[17px] leading-snug text-chalk/90">{b.text}</p>
            </motion.div>
          </AnimatePresence>
        </figcaption>
      </motion.figure>
    </section>
  );
}

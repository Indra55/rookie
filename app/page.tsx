"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { HT } from "@/components/Halftone";
import { IndexBox } from "@/components/IndexBox";
import { Setup } from "@/components/Setup";
import { setPrefs, useProfile } from "@/lib/learn";

export default function Landing() {
  const { prefs } = useProfile();
  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-5 pb-12 pt-6 sm:px-8">
      <header className="flex items-baseline gap-4 border-b hair pb-4">
        <span className="display text-2xl font-extrabold">Rookie</span>
        <span className="label">For people new to football</span>
      </header>
      <div className="mt-8 grid items-center gap-8 lg:mt-12 lg:grid-cols-[1.05fr_1fr]">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="order-2 lg:order-1">
          <p className="label">Your first football match, with a friend</p>
          <h1 className="display mt-3 max-w-[10ch] text-[56px] font-extrabold leading-[.88] sm:text-[88px]">Football, explained as it happens.</h1>
          <p className="serif mt-5 max-w-[44ch] text-lg leading-snug text-chalk/85">
            Watching football with fans and not sure what&apos;s going on? Watch a match with a friend who explains every moment,
            tells you why the room just went mad, and gets quieter as you learn.
          </p>
          <div className="mt-7"><Setup prefs={{ ...prefs, team: "NEU" }} onChange={(p) => setPrefs(p)} /></div>
        </motion.section>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }} className="order-1 mx-auto w-[64vw] max-w-[520px] lg:order-2 lg:w-full">
          <HT cell={12} blur={30} tint="linear-gradient(140deg, #f1efe9 30%, #75aadb 100%)" className="aspect-square">
            <i className="ht-ball" />
            <i className="spot" style={{ left: "33%", top: "29%", width: "22%" }} />
          </HT>
        </motion.div>
      </div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.15 }}
        className="mt-10 grid gap-4 lg:grid-cols-2">
        <section className="flex flex-col rounded-2xl border hair p-6">
          <p className="label">Featured</p>
          <h2 className="display mt-2 text-3xl font-extrabold leading-none">The 2022 World Cup final</h2>
          <p className="serif mt-2 text-[15px] text-mist">Argentina v France, the greatest final ever played. Full event data, so every feature works.</p>
          <div className="mt-auto flex flex-wrap items-center gap-4 pt-6">
            <Link href="/watch" onClick={() => setPrefs({})}
              className="inline-flex h-12 items-center rounded-full bg-chalk px-7 text-base font-semibold text-black transition hover:bg-white">
              Start the final
            </Link>
            <p className="text-xs text-mist">No sign up. Your choices stay on this device.</p>
          </div>
        </section>
        <section className="rounded-2xl border hair p-6">
          <p className="label">Any match</p>
          <h2 className="display mt-2 text-3xl font-extrabold leading-none">Pick your own match</h2>
          <p className="serif mt-2 mb-5 text-[15px] text-mist">Paste a YouTube highlight. An AI watches it once, finds the match, and lines up every moment.</p>
          <IndexBox />
        </section>
      </motion.div>
      <ul className="mt-12 grid gap-px border-t hair sm:grid-cols-3">
        {[
          ["Every moment", "explained at your level, as it happens."],
          ["Explain it", "rebuilds the play on a drawn pitch, step by step."],
          ["Learns you", "so the explanations get shorter as you go."],
        ].map(([a, b]) => (
          <li key={a} className="pt-4 sm:pr-6"><p className="display text-xl font-bold">{a}</p><p className="serif mt-1 text-[15px] text-mist">{b}</p></li>
        ))}
      </ul>
    </main>
  );
}

"use client";
import { motion } from "motion/react";

const EASE = [0.22, 1, 0.36, 1] as const;
const VIEW = { once: true, margin: "-80px" } as const;

const STEPS = [
  { n: "01", t: "Pick a match", b: "Start with the 2022 World Cup final, or paste any football highlight from YouTube." },
  { n: "02", t: "Tell Rookie about you", b: "Never watched, know the basics, or a regular? And which language do you want it in?" },
  { n: "03", t: "Press play", b: "As the video hits each goal, card or chance, Rookie explains it. Tap any moment to go deeper." },
];

/** Text that slides up out of a mask. */
function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    // The wrapper watches the viewport: the clipped child never counts as visible on its own.
    <motion.span className={`block overflow-hidden ${className}`} initial="hidden" whileInView="shown" viewport={VIEW}>
      <motion.span className="block" variants={{ hidden: { y: "105%" }, shown: { y: "0%" } }}
        transition={{ duration: 0.9, ease: EASE, delay }}>
        {children}
      </motion.span>
    </motion.span>
  );
}

/** How it works: three numbered steps on one line that draws itself left to right. */
export function HowItWorks() {
  return (
    <section id="how" className="relative scroll-mt-20 border-y hair bg-turf">
      <div className="mown absolute inset-0" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24 lg:py-32">
        <motion.p className="label" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={VIEW} transition={{ duration: 0.6 }}>
          How it works
        </motion.p>
        <h2 className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-7xl">
          <Reveal>Three steps to kick-off.</Reveal>
        </h2>

        <ol className="mt-10 grid gap-10 sm:mt-16 sm:gap-12 md:grid-cols-3 md:gap-8 lg:mt-20">
          {STEPS.map((s, i) => {
            const d = 0.25 + i * 0.35;
            return (
              <li key={s.n} className="group relative">
                {/* the track, and the line that runs along it */}
                <div className="relative h-px bg-white/10">
                  <motion.div className="absolute inset-0 origin-left bg-chalk" initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={VIEW}
                    transition={{ duration: 0.7, ease: EASE, delay: d }} />
                  <motion.i className="absolute -top-[3px] left-0 block size-[7px] rounded-full bg-heat" initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={VIEW}
                    transition={{ type: "spring", stiffness: 500, damping: 20, delay: d }} />
                </div>

                <div className="display mt-6 text-[64px] font-black leading-[.8] text-white/[.14] sm:mt-8 sm:text-[88px] transition-colors duration-500 group-hover:text-heat lg:text-[112px]">
                  <Reveal delay={d + 0.1}>{s.n}</Reveal>
                </div>
                <h3 className="display mt-4 text-3xl font-extrabold leading-none sm:mt-6">
                  <Reveal delay={d + 0.2}>{s.t}</Reveal>
                </h3>
                <motion.p className="serif mt-3 max-w-[32ch] text-[16px] leading-snug text-mist"
                  initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={VIEW} transition={{ duration: 0.7, ease: EASE, delay: d + 0.3 }}>
                  {s.b}
                </motion.p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

"use client";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { MomentTunnel } from "@/components/landing/MomentTunnel";
import { StadiumBackdrop } from "@/components/landing/StadiumBackdrop";
import { Sticker } from "@/components/landing/Sticker";
import { useSarvam } from "@/lib/voice";

/** Synonymous match-commentary verbs that rearrange into one another via shared letters. */
const MORPH_WORDS = ["EXPLAINED", "DECODED", "UNPACKED", "CLARIFIED", "TRANSLATED"] as const;

/** Gives each occurrence of a letter a stable key so shared letters glide to their new slots. */
function tokenize(word: string) {
  const seen = new Map<string, number>();
  return Array.from(word).map((ch) => {
    const n = seen.get(ch) ?? 0;
    seen.set(ch, n + 1);
    return { ch, key: `${ch}-${n}` };
  });
}

function MorphWord() {
  const reduce = useReducedMotion();
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setIdx((i) => (i + 1) % MORPH_WORDS.length);
    }, 3000);
    return () => window.clearInterval(id);
  }, [reduce]);

  const letters = tokenize(MORPH_WORDS[idx]);

  return (
    <motion.span
      layout
      transition={{ type: "spring", stiffness: 250, damping: 24 }}
      className="relative inline-flex items-baseline justify-center"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {letters.map(({ ch, key }, pos) => (
          <motion.span
            key={key}
            layout="position"
            initial={reduce ? false : { opacity: 0, y: 20, scale: 0.72, rotate: -6 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              rotate: 0,
              transition: {
                opacity: { duration: 0.22, delay: 0.11 + pos * 0.02 },
                y: { type: "spring", stiffness: 340, damping: 24, delay: 0.11 + pos * 0.02 },
                scale: { type: "spring", stiffness: 340, damping: 24, delay: 0.11 + pos * 0.02 },
                rotate: { type: "spring", stiffness: 300, damping: 22, delay: 0.11 + pos * 0.02 },
              },
            }}
            exit={
              reduce
                ? undefined
                : {
                    opacity: 0,
                    y: -22,
                    scale: 0.65,
                    rotate: 6,
                    transition: { duration: 0.15, ease: "easeIn" },
                  }
            }
            transition={{
              layout: { type: "spring", stiffness: 230, damping: 24 },
            }}
            className="ht-ink-heat inline-block"
          >
            {ch}
          </motion.span>
        ))}
      </AnimatePresence>
      <motion.svg
        layout
        transition={{ type: "spring", stiffness: 250, damping: 24 }}
        viewBox="0 0 220 16"
        preserveAspectRatio="none"
        aria-hidden
        className="pointer-events-none absolute -bottom-1.5 left-0 h-2.5 w-full text-heat/90 sm:-bottom-2 sm:h-3"
      >
        <path
          d="M3 12 C 62 3, 158 3, 217 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </motion.svg>
    </motion.span>
  );
}

/** Centred matchday-poster headline with halftone ink, morphing verb, vinyl stickers, and a curved wall of football's biggest moments in a live stadium. */
export function Hero({ onStartWatching }: { onStartWatching: () => void }) {
  const indic = useSarvam();

  return (
    // Pulled up under the see-through nav so the stadium runs to the top of the screen.
    <section className="relative -mt-[4.25rem] flex flex-col overflow-hidden pt-[4.25rem] sm:min-h-svh">
      <StadiumBackdrop className="absolute inset-0" />

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center px-5 pt-5 text-center sm:px-8 sm:pt-8">
        {/* Eyebrow with classic matchday rules */}
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="label flex items-center gap-3 text-chalk/85"
        >
          <i className="block h-px w-5 bg-heat" aria-hidden />
          For people new to football
          <i className="block h-px w-5 bg-heat" aria-hidden />
        </motion.p>

        {/* Expressive halftone display + editorial italic lockup with vinyl football stickers */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.06 }}
          className="relative mt-4 inline-flex flex-col items-center"
        >
          {/* Faint printed halftone dot aura tying the headline into the site's print language */}
          <div
            aria-hidden
            className="dot-field pointer-events-none absolute -inset-x-10 -inset-y-4 opacity-50"
            style={{
              maskImage: "radial-gradient(ellipse 68% 60% at 50% 48%, #000 10%, transparent 72%)",
              WebkitMaskImage: "radial-gradient(ellipse 68% 60% at 50% 48%, #000 10%, transparent 72%)",
            }}
          />

          <h1 aria-label="Every moment, explained as it happens." className="relative flex flex-col items-center">
            <LayoutGroup id="hero-headline">
              <span
                aria-hidden
                className="display inline-flex flex-wrap items-baseline justify-center gap-x-[0.24em] gap-y-1 text-[46px] font-black uppercase leading-[0.88] tracking-[-0.01em] sm:text-[66px] lg:flex-nowrap lg:text-[82px]"
              >
                <motion.span
                  layout="position"
                  transition={{ type: "spring", stiffness: 250, damping: 24 }}
                  className="relative inline-block"
                >
                  {/* Top-left UCL match ball decal anchored to "Every" */}
                  <Sticker
                    src="/stickers/ucl-ball.png"
                    size={52}
                    rotate={-14}
                    delay={0.22}
                    className="pointer-events-auto absolute -left-14 -top-5 hidden md:block"
                  />
                  <span className="ht-ink">Every moment,</span>
                </motion.span>
                <MorphWord />
              </span>
            </LayoutGroup>

            <span
              aria-hidden
              className="serif relative mt-2 inline-flex items-center justify-center gap-2.5 text-[34px] font-normal italic normal-case leading-[1.02] tracking-[-0.02em] text-arg drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)] sm:mt-2.5 sm:gap-3 sm:text-[48px] lg:text-[54px]"
            >
              <span>as it happens.</span>
              <Sticker
                src="/stickers/messi-cup.png"
                size={68}
                rotate={7}
                delay={0.34}
                className="pointer-events-auto -my-3 !w-12 sm:-my-5 sm:!w-[68px]"
              />
            </span>
          </h1>
        </motion.div>

        {/* Warm lead copy with highlighted moments */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.14 }}
          className="relative mt-3.5 max-w-[60ch]"
        >
          <Sticker
            src="/stickers/t90-ball.png"
            size={44}
            rotate={15}
            delay={0.44}
            className="pointer-events-auto absolute -left-16 top-0 hidden md:block"
          />
          <p className="serif text-balance text-[16px] leading-snug text-chalk/70 sm:text-[18px]">
            Watch any match with a friend who explains every{" "}
            <span className="text-chalk">goal</span>,{" "}
            <span className="text-chalk">card</span> and{" "}
            <span className="text-chalk">offside</span> the moment it happens
            {indic ? ", in English, Hinglish or ten Indian languages." : ", in plain words."}
          </p>
        </motion.div>

        {/* Primary CTA + secondary editorial link */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.22 }}
          className="mt-5 flex items-center gap-5"
        >
          <button
            type="button"
            onClick={onStartWatching}
            className="group inline-flex h-12 items-center gap-2.5 rounded-full bg-chalk px-6 text-[15px] font-bold text-black shadow-[0_12px_32px_-10px_rgba(241,239,233,0.4)] transition hover:scale-[1.02] hover:bg-white"
          >
            <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden>
              <path d="M3 1.5v11l9.5-5.5z" fill="currentColor" />
            </svg>
            Start watching
            <svg
              width="13"
              height="13"
              viewBox="0 0 14 14"
              aria-hidden
              className="transition-transform group-hover:translate-x-0.5"
            >
              <path d="M2 7h10M8 3l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <a
            href="#how"
            className="text-[15px] font-semibold text-chalk/90 underline decoration-heat/75 underline-offset-4 transition hover:text-chalk hover:decoration-heat"
          >
            How it works
          </a>
        </motion.div>
      </div>

      {/* The wall of moments fills whatever height is left, and never less than a decent strip */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, delay: 0.2 }}
        className="relative mt-6 h-[300px] sm:-mt-6 sm:h-auto sm:min-h-[380px] sm:flex-1"
      >
        <MomentTunnel className="absolute inset-0" />
      </motion.div>

      <div className="label pointer-events-none z-10 flex justify-between px-5 pb-4 pt-3 sm:absolute sm:inset-x-0 sm:bottom-0 sm:px-8 sm:pt-0">
        <span>
          <span className="sm:hidden">Swipe to explore</span>
          <span className="hidden sm:inline">Drag to explore</span>
        </span>
      </div>
    </section>
  );
}

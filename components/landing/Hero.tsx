"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { FaceMorph } from "@/components/landing/FaceMorph";
import { Sticker } from "@/components/landing/Sticker";
import { setPrefs } from "@/lib/learn";
import { useSarvam } from "@/lib/voice";

export function Hero({ onBringMatch }: { onBringMatch: () => void }) {
  const indic = useSarvam();

  return (
    <section className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-24 pt-12 sm:px-8 lg:grid-cols-[1.22fr_1fr] lg:gap-14 lg:pb-32 lg:pt-20">
      <div className="relative">
        {/* Eyebrow pill + iconic Champions League ball sticker */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="flex items-center gap-3.5"
        >
          <span className="flex items-center gap-3">
            <i className="block h-px w-6 bg-heat" aria-hidden />
            <span className="label text-chalk/90">For people new to football</span>
          </span>
          <Sticker
            src="/stickers/ucl-ball.png"
            size={48}
            rotate={-14}
            delay={0.2}
            className="hidden sm:block"
          />
        </motion.div>

        {/* Expressive multi-voice headline: condensed display + stadium heat accent + luminous editorial italic */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.06 }}
          className="relative mt-6"
        >
          <h1 className="display text-[54px] font-black uppercase leading-[.88] tracking-[-0.01em] sm:text-[84px] lg:text-[90px]">
            <span className="block text-chalk">The room</span>
            <span className="block">
              <span className="text-chalk">went </span>
              <span className="relative inline-block text-heat">
                mad.
                <svg
                  viewBox="0 0 180 18"
                  preserveAspectRatio="none"
                  aria-hidden
                  className="pointer-events-none absolute -bottom-1.5 left-0 h-3 w-full text-heat/85"
                >
                  <path
                    d="M3 13 C 48 4, 128 3, 177 11"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </span>
            <span className="serif mt-2 flex items-center gap-4 text-[40px] font-normal italic normal-case leading-[1.02] tracking-[-0.02em] text-arg sm:text-[62px] lg:text-[66px]">
              <span>Here&apos;s why.</span>
              <Sticker
                src="/stickers/messi-cup.png"
                size={84}
                rotate={7}
                delay={0.35}
                className="-my-3 hidden sm:inline-block"
              />
            </span>
          </h1>
        </motion.div>

        {/* Warm lead copy */}
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.16 }}
          className="serif mt-7 max-w-[44ch] text-xl leading-snug text-chalk/75 sm:text-[22px]"
        >
          Watch a match with a friend who explains every{" "}
          <span className="text-chalk">goal</span>,{" "}
          <span className="text-chalk">card</span> and{" "}
          <span className="text-chalk">offside</span> in plain words, the moment it happens—and says less as you learn.
        </motion.p>

        {/* Dual equal-importance primary CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.24 }}
          className="mt-9 flex flex-wrap items-center gap-3.5"
        >
          <Link
            href="/watch"
            onClick={() => setPrefs({})}
            className="inline-flex h-13.5 items-center justify-center gap-2.5 rounded-full bg-chalk px-6 text-[15px] font-bold text-black transition-colors hover:bg-white sm:px-7 sm:text-base"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
              <path d="M3 1.5v11l9.5-5.5z" fill="currentColor" />
            </svg>
            Watch the 2022 final
          </Link>

          <button
            type="button"
            onClick={onBringMatch}
            className="inline-flex h-13.5 items-center justify-center gap-2.5 rounded-full bg-heat px-6 text-[15px] font-bold text-black transition-colors hover:bg-[#ff8158] sm:px-7 sm:text-base"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            Bring your own match
          </button>
        </motion.div>

        {/* Small print under the buttons */}
        <motion.ul
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.36 }}
          className="label mt-7 flex flex-wrap items-center gap-x-3 gap-y-1"
        >
          {["No sign up", "Zero spoilers", indic ? "English, Hinglish + 10 Indian languages" : "English & Hinglish"].map((t, i) => (
            <li key={t} className="flex items-center gap-3">
              {i > 0 && <i className="block h-3 w-px bg-white/15" aria-hidden />}
              {t}
            </li>
          ))}
        </motion.ul>
      </div>

      {/* Right column: crisp floating halftone footballer morph + one subtle ball decal tucked below */}
      <motion.figure
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.1 }}
        className="relative mx-auto w-full max-w-[480px]"
      >
        <FaceMorph />
        <Sticker
          src="/stickers/t90-ball.png"
          size={58}
          rotate={15}
          delay={0.45}
          className="pointer-events-auto absolute -bottom-2 right-3 hidden sm:block"
        />
      </motion.figure>
    </section>
  );
}

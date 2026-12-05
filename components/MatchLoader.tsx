"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Kicks } from "@/components/Kicks";

const LINES = [
  "Kicks is warming up…",
  "Lining up the match clock…",
  "Locking spoilers out…",
  "Setting up the pitch…",
];

export interface MatchLoaderProps {
  title?: string;
  subtitle?: string;
  homeColor?: string;
  awayColor?: string;
  fullscreen?: boolean;
}

/** Full-screen Kicks keepy-uppy loader shown while opening a featured or indexed match. */
export function MatchLoader({
  title,
  subtitle,
  homeColor,
  awayColor,
  fullscreen = false,
}: MatchLoaderProps) {
  const [lineIdx, setLineIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setLineIdx((i) => (i + 1) % LINES.length), 1450);
    return () => clearInterval(id);
  }, []);

  const leftGlow = homeColor || "#ff6b3d";
  const rightGlow = awayColor || "#75aadb";

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={title ? `Loading ${title}` : "Loading match"}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className={`${
        fullscreen ? "fixed inset-0 z-[100]" : "relative min-h-dvh w-full"
      } grid place-items-center overflow-hidden bg-black px-6 text-chalk`}
    >
      {/* Ambient stadium spotlight glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 38% 44%, ${leftGlow}24, transparent 48%), radial-gradient(circle at 64% 52%, ${rightGlow}22, transparent 48%)`,
        }}
      />

      {/* Subtle chalk center-circle motif */}
      <svg
        aria-hidden
        viewBox="0 0 320 320"
        className="pointer-events-none absolute size-[340px] text-white/[.045] sm:size-[420px]"
      >
        <circle cx="160" cy="160" r="118" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 7" />
        <line x1="20" y1="160" x2="300" y2="160" stroke="currentColor" strokeWidth="1" />
        <circle cx="160" cy="160" r="5" fill="currentColor" />
      </svg>

      <div className="relative flex max-w-md flex-col items-center text-center">
        {/* Kicks juggling a football */}
        <motion.div
          initial={{ scale: 0.9, y: 8 }}
          animate={{ scale: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <Kicks mood="juggling" size={184} />
        </motion.div>

        <p className="label mt-2 text-heat">Opening match</p>

        {title && (
          <h1 className="display mt-2 text-3xl font-black uppercase leading-[0.95] text-chalk sm:text-4xl">
            {title}
          </h1>
        )}

        {subtitle && (
          <p className="label mt-2 max-w-xs truncate text-mist/85">{subtitle}</p>
        )}

        <div className="mt-3 h-5 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={lineIdx}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="text-sm text-mist"
            >
              {LINES[lineIdx]}
            </motion.p>
          </AnimatePresence>
        </div>

        {/* Sleek indeterminate chalk-to-heat runner */}
        <div className="relative mt-5 h-1 w-44 overflow-hidden rounded-full bg-white/10">
          <motion.div
            aria-hidden
            className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-heat to-chalk"
            initial={{ x: "-100%" }}
            animate={{ x: "220%" }}
            transition={{ duration: 1.15, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </div>
    </motion.div>
  );
}

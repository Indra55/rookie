"use client";
import Link from "next/link";
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { useRef, useState } from "react";

const LETTERS = [
  { ch: "R", color: "#75aadb", tilt: -4 },
  { ch: "O", color: "#ff6b3d", tilt: 3 },
  { ch: "O", color: "#f4c430", tilt: -3 },
  { ch: "K", color: "#3fbf6f", tilt: 4 },
  { ch: "I", color: "#6f8cff", tilt: -3 },
  { ch: "E", color: "#e0507a", tilt: 4 },
] as const;

/**
 * Final CTA right above the footer, over a sticker-wall collage that drifts slightly on scroll.
 */
export function StadiumCta({
  onWatchNow,
  onBringMatch,
}: {
  onWatchNow: () => void;
  onBringMatch: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const collageY = useTransform(scrollYProgress, [0, 1], ["-3%", "3%"]);

  return (
    <section
      ref={ref}
      className="relative overflow-hidden border-t hair"
    >
      {/* the sticker-wall collage, dimmed so the headline reads, fading into black at the edges */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <motion.img
          src="/stadium/collage.jpg" alt="" draggable={false}
          style={reduce ? undefined : { y: collageY }}
          className="absolute inset-x-0 -top-[16%] h-[118%] w-full select-none object-cover sm:-top-[4%] sm:h-[108%]"
        />
        <div className="absolute inset-0 bg-black/50" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_60%_at_50%_50%,rgba(0,0,0,.72),transparent)]" />
        <div className="absolute inset-0 bg-gradient-to-b from-black via-transparent to-black" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.6 }}
        className="relative mx-auto max-w-7xl px-5 py-20 text-center sm:px-8 sm:py-28"
      >

        <p className="label text-chalk/80">The stadium is waiting</p>
        <h2 className="display mx-auto mt-4 max-w-[12ch] text-6xl font-black uppercase leading-[.86] sm:text-8xl">
          Kick-off is whenever you are.
        </h2>
        <div className="mx-auto mt-10 flex max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:flex-wrap sm:justify-center sm:gap-3.5">
          <button
            type="button"
            onClick={onWatchNow}
            className="inline-flex h-14 items-center justify-center gap-3 rounded-full bg-chalk px-8 text-lg font-bold text-black transition hover:scale-[1.03] hover:bg-white"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
              <path d="M3 1.5v11l9.5-5.5z" fill="currentColor" />
            </svg>
            Watch now
          </button>
          <button
            type="button"
            onClick={onBringMatch}
            className="inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-heat px-8 text-lg font-bold text-black transition hover:scale-[1.03] hover:bg-[#ff8158]"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            Bring your own match
          </button>
        </div>
      </motion.div>
    </section>
  );
}

/**
 * Interactive animated footer:
 * - Scroll-driven staggered rise on columns and on the giant full-bleed ROOKIE wordmark
 * - Cursor-following soft radial ambient light across the footer
 * - Hover any letter of ROOKIE to pop, tilt, and fill it with a stadium player tint
 * - Hover the Rookie ball logo to spin it; hover links for kinetic arrow/slide feedback
 */
export function Footer({ onWatchNow }: { onWatchNow?: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end end"],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 24 });
  const wordY = useTransform(smooth, [0, 1], [72, 0]);
  const wordOpacity = useTransform(smooth, [0.1, 0.85], [0.2, 1]);

  // Subtle pointer glow across footer surface
  const gx = useMotionValue(-400);
  const gy = useMotionValue(-400);
  const glowX = useSpring(gx, { stiffness: 200, damping: 30 });
  const glowY = useSpring(gy, { stiffness: 200, damping: 30 });
  const [glowOn, setGlowOn] = useState(false);

  const onFooterMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    gx.set(e.clientX - r.left);
    gy.set(e.clientY - r.top);
    if (!glowOn) setGlowOn(true);
  };

  return (
    <footer
      ref={ref}
      onPointerMove={onFooterMove}
      onPointerLeave={() => setGlowOn(false)}
      className="relative overflow-hidden border-t hair bg-black"
    >
      {/* Subtle interactive cursor spotlight */}
      {!reduce && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-500"
          style={{
            left: glowX,
            top: glowY,
            width: 420,
            height: 420,
            opacity: glowOn ? 1 : 0,
            background: "radial-gradient(circle, rgba(255,107,61,0.11) 0%, rgba(117,170,219,0.06) 42%, transparent 72%)",
          }}
        />
      )}

      {/* Top 4-column grid with staggered scroll entrance */}
      <div className="relative mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-10 px-5 pb-10 pt-14 sm:px-8 sm:pt-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <motion.div
          className="col-span-2 md:col-span-1"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5 }}
        >
          <Link href="/" className="group inline-flex items-center gap-2.5" aria-label="Rookie home">
            <motion.span
              whileHover={reduce ? undefined : { rotate: 360, scale: 1.12 }}
              transition={{ type: "spring", stiffness: 200, damping: 14 }}
              className="inline-block"
            >
              <svg width={34} height={34} viewBox="0 0 24 24" aria-hidden>
                <circle cx="12" cy="12" r="11" fill="#f1efe9" />
                <path d="M12 7.2l4.2 3-1.6 5h-5.2l-1.6-5z" fill="#000" />
                <path d="M12 7.2V2M16.2 10.2l4.6-1.8M14.6 15.2l2.8 4.2M9.4 15.2l-2.8 4.2M7.8 10.2L3.2 8.4" stroke="#000" strokeWidth="1.3" />
              </svg>
            </motion.span>
            <span className="display text-4xl font-black uppercase tracking-tight transition-colors group-hover:text-heat">
              Rookie
            </span>
          </Link>
          <p className="serif mt-4 max-w-[34ch] text-[16px] leading-snug text-mist">
            Football, explained as it happens. Made for anyone watching with fans and wondering what&apos;s going on.
          </p>
        </motion.div>

        <FooterCol
          title="Watch"
          delay={0.08}
          links={[
            ["The 2022 final", "/watch"],
            ["All indexed matches", "#watch-modal"],
            ["Bring your own match", "#any"],
            ["How it works", "#how"],
          ]}
          onAction={onWatchNow}
        />

        <FooterCol
          title="Learn"
          delay={0.14}
          links={[
            ["What you get", "#features"],
            ["Penalty mini-game", "#play"],
            ["Questions", "#faq"],
            ["Your first match", "#final"],
          ]}
        />

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="col-span-2 md:col-span-1"
        >
          <p className="label text-chalk">Data from</p>
          <ul className="mt-4 space-y-2.5 text-sm text-mist">
            <li>
              <a
                className="group inline-flex items-center gap-1.5 transition-colors hover:text-chalk"
                href="https://github.com/statsbomb/open-data"
                target="_blank"
                rel="noreferrer"
              >
                <span className="transition-transform duration-200 group-hover:translate-x-1">StatsBomb Open Data</span>
                <span className="text-heat opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100">↗</span>
              </a>
            </li>
            <li>
              <a
                className="group inline-flex items-center gap-1.5 transition-colors hover:text-chalk"
                href="https://github.com/dcaribou/transfermarkt-datasets"
                target="_blank"
                rel="noreferrer"
              >
                <span className="transition-transform duration-200 group-hover:translate-x-1">Transfermarkt datasets</span>
                <span className="text-heat opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100">↗</span>
              </a>
            </li>
            <li className="text-mist/80">Player photos: API-Football</li>
          </ul>
        </motion.div>
      </div>

      {/* Meta strip */}
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5, delay: 0.22 }}
        className="relative mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 border-t hair px-5 py-6 text-xs text-mist sm:px-8"
      >
        <span>© {new Date().getFullYear()} Rookie</span>
        <span>An independent fan project, not affiliated with any league, club or federation.</span>
        <span className="ml-auto">Your choices stay on this device.</span>
      </motion.div>

      {/* Giant scroll-animated & per-letter hover-interactive ROOKIE wordmark */}
      <motion.div
        style={reduce ? undefined : { y: wordY, opacity: wordOpacity }}
        className="relative select-none overflow-hidden pt-2 text-center"
        aria-hidden
      >
        <div className="display inline-flex items-baseline justify-center whitespace-nowrap text-[24vw] font-black uppercase leading-[.78]">
          {LETTERS.map((item, idx) => {
            const active = hoveredIdx === idx;
            const neighbor = hoveredIdx !== null && Math.abs(hoveredIdx - idx) === 1;
            return (
              <motion.span
                key={`${item.ch}-${idx}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                animate={
                  reduce
                    ? undefined
                    : active
                      ? { y: -18, rotate: item.tilt, scale: 1.06 }
                      : neighbor
                        ? { y: -6, rotate: 0, scale: 1.01 }
                        : { y: 0, rotate: 0, scale: 1 }
                }
                transition={{ type: "spring", stiffness: 320, damping: 18 }}
                style={{
                  color: active ? item.color : "transparent",
                  WebkitTextStroke: active ? `2px ${item.color}` : neighbor ? "1.5px rgba(241,239,233,0.45)" : "1.5px rgba(255,255,255,0.22)",
                  textShadow: active ? `0 0 42px ${item.color}55` : "none",
                }}
                className="inline-block cursor-default px-[0.005em] transition-[color,text-shadow,-webkit-text-stroke] duration-200"
              >
                {item.ch}
              </motion.span>
            );
          })}
        </div>
      </motion.div>
    </footer>
  );
}

function FooterCol({
  title,
  links,
  delay = 0,
  onAction,
}: {
  title: string;
  links: string[][];
  delay?: number;
  onAction?: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.5, delay }}
    >
      <p className="label text-chalk">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map(([t, h]) => (
          <li key={t}>
            {h === "#watch-modal" && onAction ? (
              <button
                type="button"
                onClick={onAction}
                className="group relative inline-flex items-center text-sm text-mist transition-colors hover:text-chalk"
              >
                <span className="absolute -left-2.5 size-1 rounded-full bg-heat opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <span className="transition-transform duration-200 group-hover:translate-x-1">{t}</span>
              </button>
            ) : h.startsWith("/") ? (
              <Link
                href={h}
                className="group relative inline-flex items-center text-sm text-mist transition-colors hover:text-chalk"
              >
                <span className="absolute -left-2.5 size-1 rounded-full bg-heat opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <span className="transition-transform duration-200 group-hover:translate-x-1">{t}</span>
              </Link>
            ) : (
              <a
                href={h}
                className="group relative inline-flex items-center text-sm text-mist transition-colors hover:text-chalk"
              >
                <span className="absolute -left-2.5 size-1 rounded-full bg-heat opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <span className="transition-transform duration-200 group-hover:translate-x-1">{t}</span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

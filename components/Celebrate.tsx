"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { groan, roar, thud, whistle } from "@/lib/sfx";

/**
 * The page reacting to the match: halftone-dot confetti when your team scores, the dots falling flat when
 * they do, a flag sweeping across for offside, a card flicked up, VAR scan lines. Fired from the watch page
 * only on natural playback, so seeking never sets it off.
 */
export type Side = "us" | "them" | "neutral";
export type Burst =
  | { kind: "goal"; side: Side; team: "home" | "away"; who?: string }
  | { kind: "no_goal" | "penalty" | "saved" | "chance" | "offside" | "var"; side: Side; team: "home" | "away" | null }
  | { kind: "card"; side: Side; team: "home" | "away" | null; red: boolean; who?: string };

const subs = new Set<(b: Burst) => void>();
export const celebrate = (b: Burst) => subs.forEach((s) => s(b));
export const onCelebrate = (fn: (b: Burst) => void) => { subs.add(fn); return () => { subs.delete(fn); }; };

export function Celebrate({ sound }: { sound: boolean }) {
  const [now, setNow] = useState<(Burst & { at: number }) | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    const on = (b: Burst) => {
      const at = Date.now();
      setNow({ ...b, at });
      setTimeout(() => setNow((x) => (x?.at === at ? null : x)), b.kind === "goal" ? 2600 : 1900);
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const c = canvas.current;
      const color = (t: "home" | "away" | null) => (c && t ? getComputedStyle(c).getPropertyValue(`--color-${t}`).trim() : "") || "#f1efe9";
      if (c && !calm) {
        if (b.kind === "goal" && b.side !== "them") burst(c, [color(b.team), "#f1efe9", color(b.team)], b.side === "us" ? 220 : 110);
        else if (b.kind === "goal") rain(c, "#8e8d87");
        else if (b.kind === "saved" && b.side === "us") burst(c, ["#f1efe9"], 70);
      }
      if (soundRef.current) {
        if (b.kind === "goal") (b.side === "them" ? groan : () => roar(true))();
        else if (b.kind === "chance") b.side === "them" ? roar(false) : groan();
        else if (b.kind === "saved") roar(false);
        else if (b.kind === "card") whistle(b.red ? 3 : 1);
        else if (b.kind === "offside" || b.kind === "penalty") whistle(b.kind === "penalty" ? 2 : 1);
        else if (b.kind === "no_goal") thud();
      }
    };
    subs.add(on);
    return () => { subs.delete(on); };
  }, []);

  return (
    <>
      <canvas ref={canvas} className="pointer-events-none fixed inset-0 z-[75] size-full" aria-hidden />
      <AnimatePresence>{now && <Overlay key={now.at} b={now} />}</AnimatePresence>
    </>
  );
}

function Overlay({ b }: { b: Burst }) {
  const tone = b.team === "home" ? "var(--color-home)" : b.team === "away" ? "var(--color-away)" : "#f1efe9";
  const stamp = (text: string, color = tone, sub?: string) => (
    <motion.div className="pointer-events-none fixed inset-x-0 top-[26%] z-[76] grid place-items-center" aria-hidden
      initial={{ scale: 2.4, opacity: 0, rotate: -6 }} animate={{ scale: 1, opacity: 1, rotate: -3 }} exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: "spring", stiffness: 380, damping: 18 }}>
      <p className="display text-[clamp(72px,14vw,190px)] font-extrabold uppercase leading-none" style={{ color, textShadow: "6px 6px 0 #000, -2px -2px 0 #000" }}>{text}</p>
      {sub && <p className="label mt-1 rounded-full bg-black/80 px-3 py-1 text-chalk">{sub}</p>}
    </motion.div>
  );
  const flash = (color: string, strength = 0.35) => (
    <motion.div className="pointer-events-none fixed inset-0 z-[74]" aria-hidden style={{ boxShadow: `inset 0 0 180px 40px ${color}` }}
      initial={{ opacity: 0 }} animate={{ opacity: [0, strength * 2.6, strength, 0] }} transition={{ duration: 1.6, times: [0, 0.12, 0.5, 1] }} />
  );

  switch (b.kind) {
    case "goal":
      return b.side === "them"
        ? <>{flash("#000", 0.5)}{stamp("Goal", "#8e8d87", b.who)}</>
        : <>{flash(tone, b.side === "us" ? 0.4 : 0.25)}{stamp("Goal!", tone, b.who)}</>;
    case "card":
      return (
        <>
          {flash(b.red ? "#ff3b30" : "#ffd43b", b.red ? 0.45 : 0.2)}
          <motion.div className="pointer-events-none fixed right-[8%] top-[18%] z-[76] h-[180px] w-[124px] rounded-xl border-4 border-black shadow-2xl" aria-hidden
            style={{ background: b.red ? "#ff3b30" : "#ffd43b" }}
            initial={{ y: 260, rotate: 30, opacity: 0 }} animate={{ y: 0, rotate: 8, opacity: 1 }} exit={{ y: -40, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}>
            {b.who && <p className="display absolute inset-x-2 bottom-2 text-center text-lg font-extrabold leading-none text-black">{b.who}</p>}
          </motion.div>
        </>
      );
    case "offside":
      return (
        <>
          <motion.div className="pointer-events-none fixed inset-y-0 z-[76] w-1 bg-heat shadow-[0_0_24px_4px_var(--color-heat)]" aria-hidden
            initial={{ left: "-2%" }} animate={{ left: ["-2%", "62%", "58%"] }} exit={{ opacity: 0 }} transition={{ duration: 0.9, ease: "easeOut" }} />
          <motion.svg viewBox="0 0 60 60" className="pointer-events-none fixed left-[6%] top-[22%] z-[76] size-28" aria-hidden
            initial={{ rotate: -40, y: 80, opacity: 0 }} animate={{ rotate: [-40, 10, -6, 4, 0], y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
            <path d="M10 58 L22 6" stroke="#f1efe9" strokeWidth="3" strokeLinecap="round" />
            <path d="M22 6 L52 12 L36 26 L46 34 L18 30 Z" fill="var(--color-heat)" />
          </motion.svg>
          {stamp("Offside", "var(--color-heat)")}
        </>
      );
    case "var":
      return (
        <>
          <motion.div className="pointer-events-none fixed inset-0 z-[74]" aria-hidden
            style={{ background: "repeating-linear-gradient(0deg, #ffffff10 0 2px, transparent 2px 7px)" }}
            initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.6, 1, 0] }} transition={{ duration: 1.8 }} />
          {stamp("VAR check", "#f1efe9")}
        </>
      );
    case "no_goal": return <>{flash("#ff3b30", 0.3)}{stamp("No goal", "#ff3b30")}</>;
    case "penalty": return <>{flash(tone, 0.3)}{stamp("Penalty!", tone)}</>;
    case "saved": return stamp("Saved!", "#f1efe9");
    case "chance":
      return (
        <motion.div className="pointer-events-none fixed inset-x-0 top-[28%] z-[76] grid place-items-center" aria-hidden
          initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1, x: [0, -10, 9, -6, 4, 0] }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
          <p className="display text-[clamp(64px,11vw,150px)] font-extrabold uppercase leading-none text-chalk" style={{ textShadow: "5px 5px 0 #000" }}>Ooooh</p>
        </motion.div>
      );
  }
}

type Dot = { x: number; y: number; vx: number; vy: number; r: number; c: string; life: number; g: number };
let dots: Dot[] = [], raf = 0;

function run(c: HTMLCanvasElement) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const g = c.getContext("2d")!;
  cancelAnimationFrame(raf);
  let last = performance.now();
  const step = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    g.clearRect(0, 0, c.width, c.height);
    dots = dots.filter((d) => d.life > 0 && d.y < innerHeight + 40);
    for (const d of dots) {
      d.vy += d.g * dt; d.vx *= 0.985; d.vy *= 0.985;
      d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt;
      g.globalAlpha = Math.min(1, d.life * 1.5);
      g.fillStyle = d.c;
      g.beginPath(); g.arc(d.x * dpr, d.y * dpr, d.r * dpr, 0, Math.PI * 2); g.fill();
    }
    if (dots.length) raf = requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
  };
  raf = requestAnimationFrame(step);
}

/** Two cannons from the bottom corners, round dots like the rest of the halftone UI. */
function burst(c: HTMLCanvasElement, colors: string[], n: number) {
  for (let i = 0; i < n; i++) {
    const left = i % 2 === 0, a = (left ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.7, v = 900 + Math.random() * 700;
    dots.push({ x: left ? 0 : innerWidth, y: innerHeight, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 5, c: colors[i % colors.length], life: 2.2 + Math.random() * 1.2, g: 900 });
  }
  run(c);
}

/** Their goal: a few grey dots drifting down, the room going flat. */
function rain(c: HTMLCanvasElement, color: string) {
  for (let i = 0; i < 70; i++) dots.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * 200, vx: 0, vy: 40 + Math.random() * 60, r: 2 + Math.random() * 3, c: color, life: 2.6, g: 30 });
  run(c);
}

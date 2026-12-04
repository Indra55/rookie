"use client";
import { motion } from "motion/react";
import { Kicks, type KicksMood } from "@/components/Kicks";

export type MascotId = "kicks" | "twelve" | "keep" | "scout" | "tally" | "chalk";
export type MascotMood = "idle" | "listening" | "talking" | "goal" | "var" | "card";

const INK = "#101619";
const PANEL = "#16292e";
const CHALK = "#f1efe9";
const CREAM = "#ece8dd";
const HEAT = "#ff6b3d";
const HOME = "#75aadb";
const CARD_YELLOW = "#ffd43b";

/** Render any of the 6 mascots — bespoke illustrated art + hand-drawn 1930s rubber-hose cartoon SVGs. */
export function MascotAvatar({ id, mood, size = 156 }: {
  id: MascotId; mood: MascotMood; size?: number;
}) {
  const kicksMood: KicksMood = mood === "card" ? "red_card" : mood;
  return (
    <div style={{ width: size, height: size }} className="relative grid shrink-0 place-items-center select-none">
      {id === "kicks" && <Kicks mood={kicksMood} size={size} />}
      {id === "twelve" && <IllustratedArt src="/scouts/twelve.jpg" alt="#12" mood={mood} variant="editorial" />}
      {id === "keep" && <KeepRubberHose mood={mood} />}
      {id === "scout" && <ScoutRubberHose mood={mood} />}
      {id === "tally" && <TallyRubberHose mood={mood} />}
      {id === "chalk" && <ChalkSketchMascot mood={mood} />}
    </div>
  );
}

/* ============================================================================
   SHARED LIVING FRAME FOR GENERATED ILLUSTRATIONS (Kicks + #12)
   Pure #000 artwork blended seamlessly onto black + living motion & reaction art
   ============================================================================ */
function IllustratedArt({ src, alt, mood, variant }: { src: string; alt: string; mood: MascotMood; variant: "rubber" | "editorial" }) {
  const accent = mood === "goal" ? HOME : mood === "card" ? CARD_YELLOW : mood === "var" || mood === "listening" ? HEAT : CHALK;

  return (
    <div className="relative size-full overflow-visible">
      {/* reactive aura behind the illustration */}
      {(mood === "listening" || mood === "talking" || mood === "goal") && (
        <motion.div
          className="pointer-events-none absolute inset-2 rounded-full border"
          style={{ borderColor: accent }}
          animate={
            mood === "goal"
              ? { scale: [0.85, 1.18, 0.9], opacity: [0.85, 0, 0.85] }
              : mood === "listening"
                ? { scale: [0.9, 1.14], opacity: [0.75, 0] }
                : { scale: [0.94, 1.05, 0.94], opacity: [0.25, 0.65, 0.25] }
          }
          transition={{ repeat: Infinity, duration: mood === "talking" ? 0.65 : 1.15, ease: "easeOut" }}
        />
      )}

      {/* living artwork with squash-and-stretch / editorial breathing */}
      <motion.div
        className="relative size-full overflow-hidden rounded-2xl bg-black"
        animate={
          mood === "goal"
            ? { y: [0, -10, 0, -5, 0], rotate: [0, -4, 4, -2, 0], scale: [1, 1.06, 0.97, 1.03, 1] }
            : mood === "talking"
              ? { y: [0, -2.5, 0, -1.5, 0], rotate: [0, -1.5, 1.5, 0], scaleY: [1, 1.03, 0.98, 1.02, 1] }
              : mood === "listening"
                ? { scale: [1, 1.035, 1], rotate: -3, y: -2 }
                : mood === "var"
                  ? { rotate: [0, 3.5, 3.5, 0], scale: 0.98 }
                  : mood === "card"
                    ? { x: [0, -4, 4, -3, 2, 0] }
                    : variant === "rubber"
                      ? { y: [0, -3.5, 0], scaleY: [1, 1.025, 0.985, 1] }
                      : { y: [0, -2.5, 0], scale: [1, 1.015, 1] }
        }
        transition={{
          repeat: mood === "var" ? 0 : Infinity,
          duration: mood === "goal" ? 0.72 : mood === "talking" ? 0.52 : mood === "card" ? 0.45 : mood === "listening" ? 1.3 : 2.8,
          ease: "easeInOut",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="size-full object-contain mix-blend-lighten"
        />

        {/* VAR scan bar overlay */}
        {mood === "var" && (
          <motion.div
            className="pointer-events-none absolute inset-x-0 h-1 bg-heat/80 shadow-[0_0_12px_#ff6b3d]"
            animate={{ top: ["15%", "82%", "15%"] }}
            transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
          />
        )}
      </motion.div>

      {/* floating hand-drawn mood overlays (sparkles / card / speech lines) */}
      <svg viewBox="0 0 160 160" className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden>
        {mood === "goal" && <Sparkles active color={HEAT} />}
        {mood === "listening" && (
          <motion.g stroke={HEAT} fill="none" strokeWidth="2.4" strokeLinecap="round"
            animate={{ opacity: [0.3, 1, 0.3], scale: [0.95, 1.05, 0.95] }}
            transition={{ repeat: Infinity, duration: 0.9 }} style={{ transformOrigin: "80px 80px" }}>
            <path d="M 10 62 Q 2 80 10 98" />
            <path d="M 150 62 Q 158 80 150 98" />
          </motion.g>
        )}
        {mood === "talking" && (
          <g>
            {[0, 1, 2].map((i) => (
              <motion.path key={i} d={`M ${134 + i * 7} ${24 + i * 5} L ${142 + i * 7} ${18 + i * 5}`}
                stroke={i === 1 ? HEAT : CHALK} strokeWidth="2.6" strokeLinecap="round"
                animate={{ opacity: [0.2, 1, 0.2], scale: [0.7, 1.15, 0.7] }}
                transition={{ repeat: Infinity, duration: 0.55, delay: i * 0.1 }}
                style={{ transformOrigin: `${138 + i * 7}px ${21 + i * 5}px` }}
              />
            ))}
          </g>
        )}
        {mood === "card" && (
          <motion.g
            initial={{ y: 12, rotate: -18, opacity: 0 }}
            animate={{ y: 0, rotate: [8, 14, 8], opacity: 1 }}
            transition={{ y: { type: "spring", stiffness: 320, damping: 16 }, rotate: { repeat: Infinity, duration: 0.65 } }}
            style={{ transformOrigin: "136px 26px" }}
          >
            <rect x="124" y="10" width="22" height="30" rx="3.5" fill={CARD_YELLOW} stroke={INK} strokeWidth="2.2" />
          </motion.g>
        )}
      </svg>
    </div>
  );
}

/* ============================================================================
   SHARED 1930s RUBBER-HOSE CARTOON BUILDING BLOCKS
   Pie-cut eyes, dimpled mouths, white-rimmed rubber limbs, chunky gloves & boots
   ============================================================================ */
function InkFilterDefs({ id, rough = 1.05 }: { id: string; rough?: number }) {
  return (
    <defs>
      <filter id={id} x="-15%" y="-15%" width="130%" height="130%">
        <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" result="n" seed="7" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={rough} xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <pattern id={`${id}-ht`} width="5" height="5" patternUnits="userSpaceOnUse">
        <circle cx="2.5" cy="2.5" r="1.05" fill={INK} opacity="0.22" />
      </pattern>
    </defs>
  );
}

/** Rubber-hose arm or leg with crisp chalk rim so dark ink limbs pop on pure black. */
function RubberLimb({ d, width = 8.5 }: { d: string; width?: number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={CHALK} strokeWidth={width + 3} />
      <path d={d} stroke="#1a2124" strokeWidth={width} />
      <path d={d} stroke="rgba(255,255,255,0.22)" strokeWidth={1.6} strokeDasharray="1 0" />
    </g>
  );
}

/** Classic 1930s pie-cut eyes + upturned button nose + expressive dimpled cartoon mouth. */
function PieFace({ cx, cy, mood, scale = 1, eyeGap = 10.5 }: {
  cx: number; cy: number; mood: MascotMood; scale?: number; eyeGap?: number;
}) {
  const lx = cx - eyeGap;
  const rx = cx + eyeGap;
  const lookX = mood === "idle" ? [-1.8, 1.8, -1.8] : mood === "var" ? [2.2, 2.2, -2.2, -2.2] : 0;

  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})`}>
      {/* eyes */}
      {mood === "goal" ? (
        <g fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round">
          <path d={`M ${lx - 6.5} ${cy - 2} Q ${lx} ${cy - 11} ${lx + 6.5} ${cy - 2}`} />
          <path d={`M ${rx - 6.5} ${cy - 2} Q ${rx} ${cy - 11} ${rx + 6.5} ${cy - 2}`} />
        </g>
      ) : (
        <g>
          {[lx, rx].map((ex, i) => (
            <g key={i}>
              {/* white cartoon eye oval */}
              <motion.ellipse
                cx={ex} cy={cy - 4} rx="7.6" ry="10.2"
                fill={CHALK} stroke={INK} strokeWidth="2.3"
                animate={
                  mood === "idle"
                    ? { scaleY: [1, 1, 0.08, 1, 1] }
                    : mood === "var"
                      ? { scaleY: 0.62 }
                      : { scaleY: 1 }
                }
                transition={{ repeat: mood === "idle" ? Infinity : 0, duration: 3.9, times: [0, 0.9, 0.93, 0.96, 1] }}
                style={{ transformOrigin: `${ex}px ${cy - 4}px` }}
              />
              {/* pie-cut black pupil */}
              <motion.g
                animate={{ x: lookX }}
                transition={{ repeat: Infinity, duration: mood === "var" ? 2.4 : 4.2, ease: "easeInOut" }}
              >
                <ellipse cx={ex + 1.2} cy={cy - 3.2} rx="4.2" ry="6.2" fill={INK} />
                {/* classic 1930s triangular pie-slice highlight */}
                <polygon points={`${ex + 1.2},${cy - 3.6} ${ex + 6},${cy - 7.4} ${ex + 6},${cy - 0.5}`} fill={CHALK} />
              </motion.g>
              {/* skeptical / shocked eyelids */}
              {mood === "var" && (
                <line x1={ex - 8} y1={cy - 11} x2={ex + 8} y2={cy - 9} stroke={INK} strokeWidth="3" strokeLinecap="round" />
              )}
              {mood === "card" && (
                <path d={`M ${ex - 7} ${cy - 17} Q ${ex} ${cy - 21} ${ex + 7} ${cy - 16}`} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
              )}
              {/* cute lower cheek arc */}
              <path d={`M ${ex - 6.5} ${cy + 5.5} Q ${ex} ${cy + 2.5} ${ex + 6.5} ${cy + 5.5}`} fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}

      {/* tiny upturned cartoon nose */}
      <path d={`M ${cx - 2.6} ${cy + 7.5} Q ${cx} ${cy + 3.2} ${cx + 2.6} ${cy + 7.5}`} fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />

      {/* mouth */}
      {mood === "talking" ? (
        <motion.g
          animate={{ scaleY: [0.45, 1.15, 0.55, 1.05, 0.45] }}
          transition={{ repeat: Infinity, duration: 0.48 }}
          style={{ transformOrigin: `${cx}px ${cy + 13}px` }}
        >
          <path d={`M ${cx - 8} ${cy + 11.5} Q ${cx} ${cy + 23} ${cx + 8} ${cy + 11.5} Z`} fill={INK} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <ellipse cx={cx} cy={cy + 16.5} rx="4" ry="2.2" fill={HEAT} />
        </motion.g>
      ) : mood === "goal" ? (
        <g>
          <path d={`M ${cx - 10} ${cy + 10} Q ${cx} ${cy + 25} ${cx + 10} ${cy + 10} Z`} fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d={`M ${cx - 5.5} ${cy + 16.5} Q ${cx} ${cy + 13.5} ${cx + 5.5} ${cy + 16.5} Q ${cx} ${cy + 20.5} ${cx - 5.5} ${cy + 16.5} Z`} fill={HEAT} />
        </g>
      ) : mood === "var" ? (
        <path d={`M ${cx - 8} ${cy + 15} Q ${cx - 2} ${cy + 12} ${cx + 8} ${cy + 14.5}`} fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" />
      ) : mood === "card" ? (
        <ellipse cx={cx} cy={cy + 15} rx="4.8" ry="6" fill={INK} stroke={INK} strokeWidth="2" />
      ) : (
        <g fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round">
          <path d={`M ${cx - 8} ${cy + 12.5} Q ${cx} ${cy + 18.5} ${cx + 8} ${cy + 12.5}`} />
          {/* classic cheek dimples */}
          <path d={`M ${cx - 9.5} ${cy + 10.5} Q ${cx - 7.5} ${cy + 12.5} ${cx - 9} ${cy + 14.5}`} strokeWidth="1.7" />
          <path d={`M ${cx + 9.5} ${cy + 10.5} Q ${cx + 7.5} ${cy + 12.5} ${cx + 9} ${cy + 14.5}`} strokeWidth="1.7" />
        </g>
      )}
    </g>
  );
}

/** Chunky 1930s retro cartoon boot with colored cuff and floor shadow. */
function RetroBoot({ x, y, flip = false, cuff = HEAT }: { x: number; y: number; flip?: boolean; cuff?: string }) {
  return (
    <g transform={`translate(${x} ${y}) ${flip ? "scale(-1 1)" : ""}`}>
      <ellipse cx="3" cy="15" rx="16" ry="5" fill="#181c1f" />
      {/* boot body */}
      <path d="M -9 -3 C -11 8, -11 14, -4 15 L 12 15 C 18 15, 20 8, 14 4 C 10 1, 7 -1, 6 -4 Z" fill={CHALK} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      {/* retro cuff */}
      <path d="M -10 -4 Q -1 -8 7 -4 Q 9 1 5 2 Q -2 -1 -9 2 Z" fill={cuff} stroke={INK} strokeWidth="2.1" strokeLinejoin="round" />
      {/* toe highlight */}
      <path d="M 6 6 Q 11 7 13 10" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
    </g>
  );
}

/** Floating vintage 4-point sparkles + crosses. */
function Sparkles({ active = false, color = HEAT }: { active?: boolean; color?: string }) {
  const stars = [
    { x: 18, y: 26, s: 1, c: color, d: 0 },
    { x: 142, y: 22, s: 0.9, c: CHALK, d: 0.35 },
    { x: 14, y: 126, s: 0.85, c: HOME, d: 0.6 },
    { x: 144, y: 124, s: 1, c: color, d: 0.2 },
  ];
  return (
    <g>
      {stars.map((st, i) => (
        <motion.path
          key={i}
          d={`M ${st.x} ${st.y - 8 * st.s} Q ${st.x} ${st.y} ${st.x + 8 * st.s} ${st.y} Q ${st.x} ${st.y} ${st.x} ${st.y + 8 * st.s} Q ${st.x} ${st.y} ${st.x - 8 * st.s} ${st.y} Q ${st.x} ${st.y} ${st.x} ${st.y - 8 * st.s} Z`}
          fill={st.c}
          stroke={INK}
          strokeWidth="1.2"
          animate={active ? { scale: [0.7, 1.35, 0.7], rotate: [0, 18, 0], opacity: [0.65, 1, 0.65] } : { scale: [0.85, 1.1, 0.85], opacity: [0.45, 0.95, 0.45] }}
          transition={{ repeat: Infinity, duration: active ? 0.95 : 2.6, delay: st.d }}
          style={{ transformOrigin: `${st.x}px ${st.y}px` }}
        />
      ))}
      <path d="M 28 16 v 7 M 24.5 19.5 h 7" stroke={CHALK} strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
      <path d="M 131 35 v 6 M 128 38 h 6" stroke={HOME} strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
    </g>
  );
}

/* ============================================================================
   2. KEEP — Hand-Drawn 1930s Rubber-Hose Vintage Goalkeeper Glove Character!
   A soulful padded goalie glove with tilted cap, pie-cut eyes, boots & wave.
   ============================================================================ */
function KeepRubberHose({ mood }: { mood: MascotMood }) {
  const accent = mood === "card" ? CARD_YELLOW : mood === "var" ? HEAT : HOME;

  return (
    <svg viewBox="0 0 160 160" className="size-full overflow-visible" aria-hidden>
      <InkFilterDefs id="keep-ink" rough={1.1} />
      <Sparkles active={mood === "goal"} color={accent} />

      <g filter="url(#keep-ink)">
        {/* legs + retro goalie boots */}
        <motion.g
          animate={mood === "goal" ? { y: [0, -10, 0] } : { y: 0 }}
          transition={{ repeat: Infinity, duration: 0.58 }}
        >
          <RubberLimb d="M 68 106 Q 64 122 61 135" width={7.5} />
          <RubberLimb d="M 92 106 Q 96 122 99 135" width={7.5} />
          <RetroBoot x={58} y={135} flip cuff={HOME} />
          <RetroBoot x={101} y={135} cuff={HEAT} />
        </motion.g>

        {/* main padded vintage goalie-glove body */}
        <motion.g
          animate={
            mood === "goal" ? { y: [0, -11, 0], rotate: [0, -4, 4, 0] }
              : mood === "talking" ? { y: [0, -2.5, 0], rotate: [0, -1.5, 1.5, 0] }
                : mood === "listening" ? { rotate: -5, y: -2 }
                  : mood === "card" ? { x: [0, -4, 4, -2, 0] }
                    : { y: [0, -3, 0] }
          }
          transition={{ repeat: mood === "listening" ? 0 : Infinity, duration: mood === "goal" ? 0.58 : mood === "talking" ? 0.52 : mood === "card" ? 0.42 : 2.9, ease: "easeInOut" }}
          style={{ transformOrigin: "80px 78px" }}
        >
          {/* side waving arm (holding up a chill peace/wave) */}
          <motion.g
            animate={mood === "goal" ? { rotate: -30 } : mood === "talking" ? { rotate: [-8, 10, -8] } : { rotate: [-4, 4, -4] }}
            transition={{ repeat: mood === "goal" ? 0 : Infinity, duration: mood === "talking" ? 0.6 : 2.4 }}
            style={{ transformOrigin: "114px 82px" }}
          >
            <RubberLimb d="M 112 82 Q 130 78 134 58" width={7} />
            <circle cx="135" cy="54" r="9.5" fill={CHALK} stroke={INK} strokeWidth="2.3" />
            <path d="M 131 46 L 130 39 M 137 45 L 139 38" stroke={CHALK} strokeWidth="4.5" strokeLinecap="round" />
            <path d="M 131 46 L 130 39 M 137 45 L 139 38" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
          </motion.g>

          {/* thumb side on left */}
          <path d="M 46 80 C 31 74, 27 56, 38 52 C 47 49, 53 60, 52 70 Z" fill={CREAM} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />

          {/* plump vintage 4-finger padded glove torso */}
          <path
            d="M 48 56 C 46 38, 56 32, 62 42 C 64 28, 76 26, 79 40 C 83 27, 96 28, 97 43 C 103 34, 114 40, 112 58 L 112 92 C 112 106, 98 112, 80 112 C 62 112, 48 106, 48 92 Z"
            fill={CREAM}
            stroke={INK}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* subtle halftone grip shading on palm */}
          <ellipse cx="80" cy="84" rx="26" ry="22" fill="url(#keep-ink-ht)" />

          {/* classic velcro goalie wrist strap */}
          <rect x="52" y="99" width="56" height="14" rx="5" fill={accent} stroke={INK} strokeWidth="2.4" />
          <line x1="60" y1="106" x2="88" y2="106" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeDasharray="3 3" />
          <circle cx="98" cy="106" r="2.6" fill={CHALK} stroke={INK} strokeWidth="1.5" />

          {/* tilted retro goalkeeper flat cap perched on top */}
          <g transform="rotate(-7 80 34)">
            <path d="M 52 40 C 54 19, 106 19, 108 40 Z" fill={PANEL} stroke={CHALK} strokeWidth="2" />
            <path d="M 45 40 Q 82 32 120 43 Q 84 48 45 40 Z" fill={HOME} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
            <circle cx="80" cy="24" r="3" fill={HEAT} stroke={INK} strokeWidth="1.5" />
          </g>

          {/* expressive pie-cut cartoon face right on the glove palm */}
          <PieFace cx={80} cy={72} mood={mood} scale={0.94} />
        </motion.g>

        {/* listening motion lines */}
        {mood === "listening" && (
          <motion.g stroke={HEAT} fill="none" strokeWidth="2.3" strokeLinecap="round"
            animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 0.9 }}>
            <path d="M 18 62 Q 11 74 18 86" />
            <path d="M 11 56 Q 2 74 11 92" />
          </motion.g>
        )}
      </g>
    </svg>
  );
}

/* ============================================================================
   3. SCOUT — Hand-Drawn 1930s Rubber-Hose Vintage Binoculars Spotter!
   Twin vintage lenses as expressive pie-cut eyes, flat cap, pencil & notepad.
   ============================================================================ */
function ScoutRubberHose({ mood }: { mood: MascotMood }) {
  const accent = mood === "goal" ? HEAT : mood === "card" ? CARD_YELLOW : HOME;

  return (
    <svg viewBox="0 0 160 160" className="size-full overflow-visible" aria-hidden>
      <InkFilterDefs id="scout-ink" rough={1.05} />
      <Sparkles active={mood === "goal" || mood === "listening"} color={accent} />

      <g filter="url(#scout-ink)">
        {/* legs + chunky vintage boots */}
        <motion.g animate={mood === "goal" ? { y: [0, -9, 0] } : { y: 0 }} transition={{ repeat: Infinity, duration: 0.56 }}>
          <RubberLimb d="M 67 104 Q 65 121 62 135" width={7.5} />
          <RubberLimb d="M 93 104 Q 95 121 98 135" width={7.5} />
          <RetroBoot x={59} y={135} flip cuff={HOME} />
          <RetroBoot x={100} y={135} cuff={HEAT} />
        </motion.g>

        <motion.g
          animate={
            mood === "goal" ? { y: [0, -10, 0], rotate: [0, -3, 3, 0] }
              : mood === "var" ? { rotate: [-4, 4, -4] }
                : mood === "talking" ? { y: [0, -2.5, 0] }
                  : mood === "listening" ? { rotate: -4, y: -3 }
                    : mood === "card" ? { x: [0, -3, 3, 0] }
                      : { y: [0, -3, 0] }
          }
          transition={{ repeat: mood === "listening" ? 0 : Infinity, duration: mood === "goal" ? 0.56 : mood === "var" ? 1.8 : mood === "talking" ? 0.5 : 3.0, ease: "easeInOut" }}
          style={{ transformOrigin: "80px 74px" }}
        >
          {/* left rubber arm holding a little scout notebook */}
          <RubberLimb d="M 44 82 Q 25 88 28 102" width={7} />
          <g transform="rotate(-12 28 104)">
            <rect x="16" y="92" width="22" height="26" rx="3" fill={CREAM} stroke={INK} strokeWidth="2.2" />
            <path d="M 20 99 H 34 M 20 105 H 32 M 20 111 H 29" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="32" cy="111" r="2.2" fill={HEAT} />
          </g>

          {/* right rubber arm holding a wooden scout pencil */}
          <motion.g
            animate={mood === "talking" || mood === "goal" ? { rotate: [-12, 10, -12] } : { rotate: [0, -5, 0] }}
            transition={{ repeat: Infinity, duration: mood === "talking" ? 0.5 : 2.4 }}
            style={{ transformOrigin: "116px 82px" }}
          >
            <RubberLimb d="M 116 82 Q 134 78 134 62" width={7} />
            {/* little pencil */}
            <g transform="rotate(24 137 54)">
              <rect x="134" y="34" width="6.5" height="24" rx="1.5" fill={HEAT} stroke={INK} strokeWidth="1.8" />
              <polygon points="134,34 140.5,34 137.25,26" fill={CREAM} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
              <circle cx="137.25" cy="27" r="1.2" fill={INK} />
            </g>
            {/* gloved hand holding pencil */}
            <circle cx="134" cy="60" r="8" fill={CHALK} stroke={INK} strokeWidth="2.2" />
          </motion.g>

          {/* vintage binoculars body (two warm sculpted barrels + center bridge) */}
          <path d="M 44 54 C 44 38, 72 38, 74 52 L 86 52 C 88 38, 116 38, 116 54 L 122 86 C 122 104, 90 108, 84 96 L 76 96 C 70 108, 38 104, 38 86 Z" fill={PANEL} stroke={CHALK} strokeWidth="2.4" strokeLinejoin="round" />
          {/* focus wheel in center */}
          <rect x="75" y="47" width="10" height="14" rx="3" fill={HEAT} stroke={INK} strokeWidth="2" />
          {/* warm chalk highlight rims around the twin lenses */}
          <circle cx="59" cy="74" r="21" fill={CREAM} stroke={INK} strokeWidth="2.8" />
          <circle cx="101" cy="74" r="21" fill={CREAM} stroke={INK} strokeWidth="2.8" />

          {/* tweed/flat terrace cap sitting jauntily on top */}
          <g transform="rotate(5 80 34)">
            <path d="M 48 42 C 52 22, 108 22, 112 42 Z" fill={HOME} stroke={INK} strokeWidth="2.4" />
            <path d="M 43 42 Q 80 35 118 44 Q 80 49 43 42 Z" fill={CREAM} stroke={INK} strokeWidth="2.2" />
          </g>

          {/* giant expressive pie-cut eyes INSIDE the twin lenses! */}
          {mood === "goal" ? (
            <g fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round">
              <path d="M 50 75 Q 59 64 68 75" />
              <path d="M 92 75 Q 101 64 110 75" />
            </g>
          ) : (
            <g>
              {[59, 101].map((ex, i) => (
                <motion.g key={i}
                  animate={mood === "idle" ? { x: [-3, 3, -3] } : mood === "var" ? { x: [3, 3, -3, -3] } : { x: 0 }}
                  transition={{ repeat: Infinity, duration: mood === "var" ? 2.1 : 3.8, ease: "easeInOut" }}
                >
                  <motion.g
                    animate={mood === "idle" ? { scaleY: [1, 1, 0.1, 1, 1] } : mood === "var" ? { scaleY: 0.55 } : { scaleY: 1 }}
                    transition={{ repeat: mood === "idle" ? Infinity : 0, duration: 4.1, times: [0, 0.9, 0.93, 0.96, 1] }}
                    style={{ transformOrigin: `${ex}px 74px` }}
                  >
                    <ellipse cx={ex} cy="74" rx="9" ry="12" fill={INK} />
                    <polygon points={`${ex},73 ${ex + 10},65 ${ex + 10},78`} fill={CREAM} />
                  </motion.g>
                </motion.g>
              ))}
            </g>
          )}

          {/* cheeky little cartoon mouth tucked on the lower bridge */}
          <g>
            {mood === "talking" ? (
              <motion.ellipse cx="80" cy="95" rx="6" fill={HEAT} stroke={INK} strokeWidth="2"
                animate={{ ry: [2, 5.5, 2.5, 5, 2] }} transition={{ repeat: Infinity, duration: 0.45 }} />
            ) : mood === "goal" ? (
              <path d="M 72 91 Q 80 103 88 91 Z" fill={HEAT} stroke={INK} strokeWidth="2" />
            ) : (
              <path d="M 73 94 Q 80 99 87 93" fill="none" stroke={CHALK} strokeWidth="2.4" strokeLinecap="round" />
            )}
          </g>
        </motion.g>
      </g>
    </svg>
  );
}

/* ============================================================================
   4. TALLY — Hand-Drawn 1930s Vintage European Stadium Scoreboard Character!
   Ornate mid-century clock-arch frame, pie-cut eyes in flip windows, gloved arms.
   ============================================================================ */
function TallyRubberHose({ mood }: { mood: MascotMood }) {
  const accent = mood === "goal" ? HOME : mood === "card" ? CARD_YELLOW : mood === "var" || mood === "listening" ? HEAT : CHALK;
  const tag = mood === "goal" ? "GOAL!" : mood === "var" ? "VAR?" : mood === "card" ? "BOOK" : mood === "listening" ? "HEAR" : mood === "talking" ? "LIVE" : "90:00";

  return (
    <svg viewBox="0 0 160 160" className="size-full overflow-visible" aria-hidden>
      <InkFilterDefs id="tally-ink" rough={1.05} />
      <Sparkles active={mood === "goal" || mood === "talking"} color={accent} />

      <g filter="url(#tally-ink)">
        {/* tapping cartoon legs */}
        <motion.g animate={mood === "goal" ? { y: [0, -10, 0] } : { y: 0 }} transition={{ repeat: Infinity, duration: 0.55 }}>
          <RubberLimb d="M 66 106 Q 63 122 60 135" width={7.5} />
          <RubberLimb d="M 94 106 Q 97 122 100 135" width={7.5} />
          <RetroBoot x={57} y={135} flip cuff={HEAT} />
          <RetroBoot x={102} y={135} cuff={HOME} />
        </motion.g>

        <motion.g
          animate={
            mood === "goal" ? { y: [0, -11, 0], rotate: [0, -4, 4, 0] }
              : mood === "talking" ? { y: [0, -2.5, 0], scaleY: [1, 1.03, 0.98, 1] }
                : mood === "card" ? { x: [0, -4, 4, -2, 0] }
                  : mood === "listening" ? { rotate: -3, y: -2 }
                    : { y: [0, -3, 0] }
          }
          transition={{ repeat: mood === "listening" ? 0 : Infinity, duration: mood === "goal" ? 0.55 : mood === "talking" ? 0.48 : mood === "card" ? 0.4 : 2.7, ease: "easeInOut" }}
          style={{ transformOrigin: "80px 72px" }}
        >
          {/* left & right cheering rubber-hose arms */}
          <motion.g
            animate={mood === "goal" ? { rotate: 34, y: -6 } : mood === "talking" ? { rotate: [-6, 8, -6] } : { rotate: [-3, 3, -3] }}
            transition={{ repeat: mood === "goal" ? 0 : Infinity, duration: mood === "talking" ? 0.55 : 2.4 }}
            style={{ transformOrigin: "36px 76px" }}
          >
            <RubberLimb d="M 38 78 Q 20 74 22 54" width={7} />
            <circle cx="22" cy="50" r="8.5" fill={CHALK} stroke={INK} strokeWidth="2.2" />
            <path d="M 19 46 L 19 52 M 24 46 L 24 52" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          </motion.g>
          <motion.g
            animate={mood === "goal" ? { rotate: -34, y: -6 } : mood === "talking" ? { rotate: [6, -8, 6] } : { rotate: [3, -3, 3] }}
            transition={{ repeat: mood === "goal" ? 0 : Infinity, duration: mood === "talking" ? 0.55 : 2.4 }}
            style={{ transformOrigin: "124px 76px" }}
          >
            <RubberLimb d="M 122 78 Q 140 74 138 54" width={7} />
            <circle cx="138" cy="50" r="8.5" fill={CHALK} stroke={INK} strokeWidth="2.2" />
            <path d="M 136 46 L 136 52 M 141 46 L 141 52" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          </motion.g>

          {/* vintage arched enamel scoreboard body (curved, hand-crafted, NOT a rigid div box) */}
          <path
            d="M 42 40 Q 80 22 118 40 L 122 96 Q 80 112 38 96 Z"
            fill={CREAM}
            stroke={INK}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* ornate vintage crest / stadium clock crown */}
          <path d="M 64 31 Q 80 18 96 31 Z" fill={HEAT} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="80" cy="24" r="3.2" fill={CHALK} stroke={INK} strokeWidth="1.6" />

          {/* dark inner enamel bezel */}
          <path d="M 48 45 Q 80 35 112 45 L 114 82 Q 80 90 46 82 Z" fill={PANEL} stroke={INK} strokeWidth="2.2" />

          {/* two vintage split-flap eye windows with hinges */}
          <rect x="52" y="47" width="24" height="29" rx="5" fill={CHALK} stroke={INK} strokeWidth="2.1" />
          <rect x="84" y="47" width="24" height="29" rx="5" fill={CHALK} stroke={INK} strokeWidth="2.1" />
          <line x1="52" y1="61.5" x2="76" y2="61.5" stroke={INK} strokeWidth="1.1" opacity="0.35" />
          <line x1="84" y1="61.5" x2="108" y2="61.5" stroke={INK} strokeWidth="1.1" opacity="0.35" />

          {/* pie-cut cartoon eyes inside the two windows */}
          {mood === "goal" ? (
            <g fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round">
              <path d="M 57 63 Q 64 53 71 63" />
              <path d="M 89 63 Q 96 53 103 63" />
            </g>
          ) : (
            <g>
              {[64, 96].map((ex, i) => (
                <motion.g key={i}
                  animate={mood === "idle" ? { scaleY: [1, 1, 0.1, 1, 1] } : mood === "var" ? { scaleY: 0.45 } : { scaleY: 1 }}
                  transition={{ repeat: mood === "idle" ? Infinity : 0, duration: 3.7, times: [0, 0.9, 0.93, 0.96, 1] }}
                  style={{ transformOrigin: `${ex}px 61px` }}
                >
                  <ellipse cx={ex} cy="61" rx="5.2" ry="7.8" fill={INK} />
                  <polygon points={`${ex},60 ${ex + 6},55 ${ex + 6},64`} fill={CHALK} />
                </motion.g>
              ))}
            </g>
          )}

          {/* cheerful vintage readout strip + expressive grin */}
          <rect x="56" y="86" width="48" height="14" rx="4" fill={INK} />
          <text x="80" y="96.5" textAnchor="middle" fill={accent} fontFamily="var(--font-mono)" fontWeight="700" fontSize="9.5" letterSpacing="1.2">
            {tag}
          </text>
        </motion.g>
      </g>
    </svg>
  );
}

/* ============================================================================
   5. CHALK — Hand-Sketched Dusty Chalk Tactics-Board Cartoon Character!
   Saul Steinberg / vintage newspaper cartoon drawn right in dusty white & orange chalk.
   ============================================================================ */
function ChalkSketchMascot({ mood }: { mood: MascotMood }) {
  const accent = mood === "card" ? CARD_YELLOW : mood === "goal" ? HOME : HEAT;

  return (
    <svg viewBox="0 0 160 160" className="size-full overflow-visible" aria-hidden>
      {/* stronger displacement filter for genuine dusty chalk texture */}
      <InkFilterDefs id="chalk-dust" rough={2.1} />

      <g filter="url(#chalk-dust)">
        {/* loose sketchy blackboard chalk marks behind */}
        <path d="M 16 142 Q 80 135 144 143" fill="none" stroke={CHALK} strokeOpacity="0.35" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="8 6" />
        {/* curving vermilion tactical chalk arrow */}
        <motion.path
          d={mood === "var" ? "M 122 22 L 122 132" : "M 22 114 Q 32 34 128 28"}
          fill="none"
          stroke={accent}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray="6 6"
          animate={mood === "goal" || mood === "talking" ? { strokeDashoffset: [0, -24] } : { strokeDashoffset: 0 }}
          transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
        />
        {mood !== "var" && (
          <path d="M 119 22 L 131 28 L 121 36" fill="none" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        )}

        {/* chalk-drawn little footballer sprite */}
        <motion.g
          animate={
            mood === "goal" ? { y: [0, -13, 0], rotate: [0, -6, 6, 0] }
              : mood === "talking" ? { y: [0, -3, 0], rotate: [0, -2, 2, 0] }
                : mood === "listening" ? { rotate: -5, y: -2 }
                  : mood === "card" ? { x: [0, -4, 4, -2, 0] }
                    : { y: [0, -4, 0] }
          }
          transition={{ repeat: mood === "listening" ? 0 : Infinity, duration: mood === "goal" ? 0.55 : mood === "talking" ? 0.5 : mood === "card" ? 0.4 : 2.6, ease: "easeInOut" }}
          style={{ transformOrigin: "78px 82px" }}
        >
          {/* sketchy chalk legs + sneakers */}
          <path d="M 68 100 Q 62 118 56 132 M 86 100 Q 94 116 102 128" fill="none" stroke={CHALK} strokeWidth="4.2" strokeLinecap="round" />
          <path d="M 44 134 Q 53 126 63 134 Q 54 138 44 134 Z" fill={CHALK} stroke={CHALK} strokeWidth="2" />
          <path d="M 96 129 Q 107 122 116 130 Q 106 135 96 129 Z" fill={CHALK} stroke={CHALK} strokeWidth="2" />

          {/* sketchy chalk arms (one pointing along the play arrow) */}
          <path d="M 52 76 Q 34 78 30 62" fill="none" stroke={CHALK} strokeWidth="4" strokeLinecap="round" />
          <path d="M 102 74 Q 118 66 128 48" fill="none" stroke={CHALK} strokeWidth="4" strokeLinecap="round" />
          <circle cx="29" cy="59" r="5" fill={CHALK} />
          <circle cx="129" cy="46" r="5.5" fill={CHALK} />

          {/* hand-sketched chalk round body / head */}
          <path
            d="M 78 36 C 102 35, 114 54, 111 76 C 109 96, 94 106, 76 105 C 55 104, 44 90, 45 69 C 46 48, 59 37, 78 36 Z"
            fill="#0a0a0b"
            stroke={CHALK}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          {/* loose chalk scribble hair tuft on top */}
          <path d="M 70 36 Q 74 22 82 34 Q 87 24 91 37" fill="none" stroke={CHALK} strokeWidth="3.2" strokeLinecap="round" />

          {/* big expressive chalk cartoon eyes */}
          {mood === "goal" ? (
            <g fill="none" stroke={CHALK} strokeWidth="3.6" strokeLinecap="round">
              <path d="M 58 67 Q 65 56 72 67" />
              <path d="M 84 67 Q 91 56 98 67" />
            </g>
          ) : (
            <g>
              {[65, 91].map((ex, i) => (
                <g key={i}>
                  <motion.ellipse cx={ex} cy="66" rx="7" ry="9.5" fill={CHALK}
                    animate={mood === "idle" ? { scaleY: [1, 1, 0.1, 1, 1] } : mood === "var" ? { scaleY: 0.48 } : { scaleY: 1 }}
                    transition={{ repeat: mood === "idle" ? Infinity : 0, duration: 3.5, times: [0, 0.89, 0.93, 0.97, 1] }}
                    style={{ transformOrigin: `${ex}px 66px` }}
                  />
                  <ellipse cx={ex + 1.5} cy="67" rx="3.4" ry="5" fill="#000" />
                  <polygon points={`${ex + 1.5},66 ${ex + 6},62 ${ex + 6},69`} fill={CHALK} />
                </g>
              ))}
            </g>
          )}

          {/* chalk mouth */}
          {mood === "talking" ? (
            <motion.ellipse cx="78" cy="86" rx="7" fill={HEAT}
              animate={{ ry: [2.2, 6, 3, 5.5, 2.2] }} transition={{ repeat: Infinity, duration: 0.45 }} />
          ) : mood === "goal" ? (
            <path d="M 67 82 Q 78 96 89 82 Z" fill={HEAT} stroke={CHALK} strokeWidth="2.2" />
          ) : mood === "var" ? (
            <path d="M 69 87 Q 78 83 87 87" fill="none" stroke={CHALK} strokeWidth="3" strokeLinecap="round" />
          ) : mood === "card" ? (
            <circle cx="78" cy="87" r="5" fill="none" stroke={CARD_YELLOW} strokeWidth="3" />
          ) : (
            <path d="M 67 83 Q 78 92 89 82" fill="none" stroke={CHALK} strokeWidth="3.2" strokeLinecap="round" />
          )}

          {/* tiny hand-sketched chalk football at its feet */}
          <g transform="translate(122 124)">
            <circle cx="0" cy="0" r="10.5" fill="#000" stroke={CHALK} strokeWidth="2.6" />
            <polygon points="0,-4 4,-1 2.5,4 -2.5,4 -4,-1" fill={CHALK} />
          </g>
        </motion.g>

        {/* chalk doodle stars */}
        <motion.path d="M 24 34 L 27 42 L 35 45 L 27 48 L 24 56 L 21 48 L 13 45 L 21 42 Z" fill={accent}
          animate={{ rotate: [0, 15, 0], scale: [0.85, 1.15, 0.85] }} transition={{ repeat: Infinity, duration: 2.1 }} style={{ transformOrigin: "24px 45px" }} />
        <path d="M 136 96 L 138 102 L 144 104 L 138 106 L 136 112 L 134 106 L 128 104 L 134 102 Z" fill={HOME} />
      </g>
    </svg>
  );
}

"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCutout } from "@/lib/cutout";
import {
  aimSpread,
  BALL_R_GOAL,
  BAR,
  chargePowerAt,
  clampAim,
  CX,
  GOAL_H,
  GROUND,
  HALF_W,
  heartbeatSway,
  KEEPERS,
  KEEPER_PIVOT_Y,
  keeperGlovesLocal,
  KICKS_PER_ROUND,
  NET_Z,
  overhitLift,
  POST_L,
  POST_R,
  projectBall,
  projectPoint,
  resolveShot,
  sampleBallAt,
  sampleKeeperAt,
  SPOT_Y,
  SWEET_MAX,
  SWEET_MIN,
  VB_H,
  VB_W,
  zoneOfX,
  type KeeperProfile,
  type ShotOutcome,
  type ShotResult,
  type ShotTag,
  type Vec2,
} from "@/lib/penalty";
import { playGoal, playKick, playPost, playSave } from "@/lib/penaltyAudio";

/**
 * Five penalties: aim directly in the goal, hold to charge power, release in the sweet spot—or snap across
 * at the last moment to feint the keeper. Real 3D-projected ball arc, synced keeper dive hitboxes, and
 * five distinct keepers with cut-out sticker faces.
 */

type Phase = "idle" | "charge" | "fly" | "react";

const BANTER: Record<ShotResult | ShotTag, string[]> = {
  saved: ["Not today.", "All mine.", "Too slow.", "Had that covered."],
  fingertip: ["Got a fingernail to it!", "Just enough.", "Touch of class, that."],
  read: ["Read your hips a mile off.", "Waited too long. Easy."],
  again: ["Same corner again?", "You really love that side."],
  goal: ["…lucky.", "Fine. Good hit.", "Didn't even see it.", "Okay, fair enough."],
  "top-bins": ["Nobody's saving that.", "Postage stamp. Unfair.", "Right in the stanchion."],
  "in-off-post": ["In off the woodwork?!", "Millimetres…", "Oh come on."],
  panenka: ["The cheek of that.", "Panenka?! Really?", "Disrespectful."],
  feint: ["Sent me for a hot dog.", "Bought the dummy…", "Okay, you got me."],
  over: ["Row Z.", "Someone fetch that.", "Way too much on it."],
  blazed: ["Leant back on that one.", "Too hot! Calm down."],
  wide: ["Not even close.", "Wide! Breathe."],
  post: ["Woodwork's on my side.", "Ooh. Post.", "Thank you, post."],
};

function shoutFor(shot: ShotOutcome): string {
  if (shot.result === "goal") {
    if (shot.tag === "in-off-post") return "OFF THE POST!";
    if (shot.tag === "panenka") return "PANENKA!";
    if (shot.tag === "feint") return "SENT HIM!";
    if (shot.tag === "top-bins") return "TOP BINS!";
    return "GOAL!";
  }
  if (shot.result === "saved") return shot.tag === "fingertip" ? "FINGERTIP!" : "SAVED!";
  if (shot.result === "post") return "POST!";
  if (shot.result === "over") return "OVER!";
  return "WIDE!";
}

function noteFor(shot: ShotOutcome): string {
  if (shot.result === "goal") {
    if (shot.tag === "in-off-post") return "in off the woodwork";
    if (shot.tag === "panenka") return "cheeky Panenka right down the middle";
    if (shot.tag === "feint") return "keeper sent the wrong way";
    if (shot.tag === "top-bins") return "unstoppable top corner";
    return "tucked away";
  }
  if (shot.result === "saved") {
    if (shot.tag === "fingertip") return "fingertip save";
    if (shot.tag === "read") return "saved—you held your aim too long";
    if (shot.tag === "again") return "saved—he knew your favourite side";
    return "saved";
  }
  if (shot.result === "post") return "off the woodwork";
  if (shot.result === "over") return shot.tag === "blazed" ? "blazed over—too much power" : "over the bar";
  return "wide of the post";
}

const pickOf = <T,>(a: T[], n: number) => a[n % a.length];

function useFace(af: number) {
  return useCutout(`https://media.api-sports.io/football/players/${af}.png`);
}

/* --------------------------------- visuals ---------------------------------- */

const TORSO_PATH =
  "M-11.5 -37 L-13.5 -49 C-14.5 -53.5 -16 -55.5 -18 -56.5 C-12 -60.5 -6 -61.5 0 -61.5 C6 -61.5 12 -60.5 18 -56.5 C16 -55.5 14.5 -53.5 13.5 -49 L11.5 -37 Z";

function Glove({ fill, strap }: { fill: string; strap: string }) {
  const parts = (
    <>
      <rect x={-6.2} y={-12} width={3.3} height={10} rx={1.65} />
      <rect x={-2.9} y={-13.5} width={3.3} height={11.5} rx={1.65} />
      <rect x={0.4} y={-13} width={3.3} height={11} rx={1.65} />
      <rect x={3.5} y={-11} width={3} height={9} rx={1.5} />
      <rect x={-6.4} y={-5} width={12.9} height={12} rx={4} />
      <rect x={-11.5} y={-3.5} width={3.6} height={8.5} rx={1.8} transform="rotate(-38 -9.7 0.75)" />
    </>
  );
  return (
    <g>
      <g fill="#000" stroke="#000" strokeWidth={2.4} strokeLinejoin="round">
        {parts}
      </g>
      <g fill={fill}>{parts}</g>
      <rect x={-6.6} y={4.2} width={13.2} height={3.6} rx={1.2} fill={strap} />
      <path d="M-4.6 -1.5h9" stroke="#000" strokeOpacity={0.18} strokeWidth={0.8} strokeLinecap="round" />
    </g>
  );
}

/** Compute sleeve SVG paths and glove angle from shoulder to live glove coordinates. */
function armGeometry(side: -1 | 1, glove: Vec2) {
  const sx = 14.5 * side;
  const sy = -55;
  // Subtle natural elbow bend outward
  const ex = (sx + glove.x) * 0.5 + side * 6;
  const ey = (sy + glove.y) * 0.5 + 3;
  const c0x = ex + (glove.x - ex) * 0.62;
  const c0y = ey + (glove.y - ey) * 0.62;
  const c1x = ex + (glove.x - ex) * 0.84;
  const c1y = ey + (glove.y - ey) * 0.84;
  const ang = (Math.atan2(glove.y - ey, glove.x - ex) * 180) / Math.PI + 90;
  return {
    sleeve: `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${ex.toFixed(1)} ${ey.toFixed(1)} ${glove.x.toFixed(1)} ${glove.y.toFixed(1)}`,
    cuff: `M${c0x.toFixed(1)} ${c0y.toFixed(1)} L${c1x.toFixed(1)} ${c1y.toFixed(1)}`,
    ang,
  };
}

/** Football icon drawn at origin with radius = 1 (scaled dynamically by perspective). */
function BallArt() {
  return (
    <g>
      <circle r={1} fill="#f1efe9" stroke="#000" strokeOpacity={0.35} strokeWidth={0.07} />
      <path d="M0 -0.44 L0.42 -0.14 L0.26 0.36 L-0.26 0.36 L-0.42 -0.14 Z" fill="#121214" />
      <path
        d="M0 -0.44 V-0.96 M0.42 -0.14 L0.91 -0.32 M0.26 0.36 L0.56 0.82 M-0.26 0.36 L-0.56 0.82 M-0.42 -0.14 L-0.91 -0.32"
        stroke="#121214"
        strokeWidth={0.11}
        strokeLinecap="round"
      />
      {/* subtle paper highlight */}
      <circle cx={-0.32} cy={-0.34} r={0.22} fill="#fff" fillOpacity={0.55} />
    </g>
  );
}

/* ---------------------------------- chip ------------------------------------ */

function KeeperChip({
  k,
  on,
  best,
  onPick,
  i,
}: {
  k: KeeperProfile;
  on: boolean;
  best: number | undefined;
  onPick: () => void;
  i: number;
}) {
  const face = useFace(k.af);
  const tilt = [-3, 2, -1.5, 2.5, -2][i];
  return (
    <motion.button
      type="button"
      onClick={onPick}
      aria-pressed={on}
      aria-label={`Face ${k.name}`}
      animate={{ rotate: on ? 0 : tilt, y: on ? -4 : 0 }}
      whileHover={{ rotate: 0, y: -4 }}
      className={`relative w-[74px] shrink-0 rounded-[10px] bg-chalk p-1 pb-1.5 text-black shadow-[0_2px_0_rgba(0,0,0,.55)] ${
        on ? "ring-2 ring-heat ring-offset-2 ring-offset-black" : ""
      }`}
    >
      <span className="relative block aspect-square overflow-hidden rounded-md" style={{ background: k.kit }}>
        <span className="sticker-dots absolute inset-0" />
        {face && (
          <img
            src={face}
            alt=""
            draggable={false}
            className="absolute inset-x-0 bottom-0 mx-auto h-[92%] object-contain object-bottom"
          />
        )}
      </span>
      <span className="display mt-1 block text-center text-[13px] font-bold leading-none">{k.short}</span>
      {best != null && (
        <span className="absolute -right-2 -top-2 rounded-full bg-black px-1.5 py-0.5 font-mono text-[9px] font-bold text-chalk ring-2 ring-chalk tabular">
          {best}/{KICKS_PER_ROUND}
        </span>
      )}
    </motion.button>
  );
}

/* ---------------------------------- pitch geometry -------------------------- */

// Precomputed 3D goal net and penalty area lines
const NET_TL = projectPoint(-HALF_W, GOAL_H, NET_Z);
const NET_TR = projectPoint(HALF_W, GOAL_H, NET_Z);
const NET_BL = projectPoint(-HALF_W, 0, NET_Z);
const NET_BR = projectPoint(HALF_W, 0, NET_Z);
const BOX6_L0 = projectPoint(-HALF_W - 44, 0, 1);
const BOX6_L1 = projectPoint(-HALF_W - 44, 0, 0.45);
const BOX6_R0 = projectPoint(HALF_W + 44, 0, 1);
const BOX6_R1 = projectPoint(HALF_W + 44, 0, 0.45);
const SPOT_BALL = projectBall(0, 0, 0);

const POWER_ARC_R = 17;
// Side power bar: drawn on the right, mirrored to the left when you aim right so a thumb never covers it.
const METER_X = 336;
const METER_TOP = 54;
const METER_H = 84;
const METER_BOT = METER_TOP + METER_H;
const METER_FLIP = -(METER_X * 2 + 7 - VB_W); // shift that mirrors the bar to the left edge
const POWER_ARC_C = 2 * Math.PI * POWER_ARC_R;

/* ---------------------------------- game ------------------------------------ */

interface ActiveShot {
  n: number;
  outcome: ShotOutcome;
  startedAt: number;
  impacted: boolean;
}

export function PenaltyGame() {
  const reduce = useReducedMotion() ?? false;
  const [kid, setKid] = useState(KEEPERS[0].id);
  const k = KEEPERS.find((x) => x.id === kid)!;
  const face = useFace(k.af);

  const [kicks, setKicks] = useState<ShotResult[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [lastShot, setLastShot] = useState<{ n: number; outcome: ShotOutcome } | null>(null);
  const [best, setBest] = useState<Record<string, number>>({});
  const [muted, setMuted] = useState(false);
  const [keeperReading, setKeeperReading] = useState(false);
  const [chargeHint, setChargeHint] = useState<"none" | "sweet" | "hot" | "cancel">("none");

  const done = kicks.length >= KICKS_PER_ROUND;
  const goals = kicks.filter((r) => r === "goal").length;

  // Imperative refs for 60fps rAF rendering without React re-renders
  const svgRef = useRef<SVGSVGElement>(null);
  const pitchShakeRef = useRef<SVGGElement>(null);
  const netBackRef = useRef<SVGPolygonElement>(null);
  const netRippleRef = useRef<SVGCircleElement>(null);
  const impactRingRef = useRef<SVGCircleElement>(null);

  // Two ball layers for proper 3D depth sorting (front of keeper vs inside net behind keeper)
  const ballBackWrapRef = useRef<SVGGElement>(null);
  const ballFrontWrapRef = useRef<SVGGElement>(null);
  const ballBackPosRef = useRef<SVGGElement>(null);
  const ballFrontPosRef = useRef<SVGGElement>(null);
  const ballBackSpinRef = useRef<SVGGElement>(null);
  const ballFrontSpinRef = useRef<SVGGElement>(null);
  const ballShadowRef = useRef<SVGEllipseElement>(null);
  const ballTrailRef = useRef<SVGPathElement>(null);

  // Keeper imperative SVG refs
  const keeperRootRef = useRef<SVGGElement>(null);
  const keeperShadowRef = useRef<SVGEllipseElement>(null);
  const keeperHeadRef = useRef<SVGGElement>(null);
  const sleeveLRef = useRef<SVGPathElement>(null);
  const cuffLRef = useRef<SVGPathElement>(null);
  const sleeveRRef = useRef<SVGPathElement>(null);
  const cuffRRef = useRef<SVGPathElement>(null);
  const gloveLRef = useRef<SVGGElement>(null);
  const gloveRRef = useRef<SVGGElement>(null);

  // Aim reticle & power bar refs
  const aimLayerRef = useRef<SVGGElement>(null);
  const aimArcPathRef = useRef<SVGPathElement>(null);
  const aimCursorRef = useRef<SVGGElement>(null);
  const aimSpreadRef = useRef<SVGCircleElement>(null);
  const aimPowerArcRef = useRef<SVGCircleElement>(null);
  const aimDotRef = useRef<SVGCircleElement>(null);
  const aimLiftHintRef = useRef<SVGPathElement>(null);
  const aimCancelTextRef = useRef<SVGTextElement>(null);
  const meterWrapRef = useRef<SVGGElement>(null);
  const meterFillRef = useRef<SVGRectElement>(null);

  // Mutable simulation state read inside rAF
  const phaseRef = useRef<Phase>("idle");
  const keeperRef = useRef<KeeperProfile>(k);
  const kicksCountRef = useRef(0);
  const mutedRef = useRef(false);
  const reduceRef = useRef(reduce);
  const doneRef = useRef(false);

  const pointerHoverRef = useRef(false);
  const pointerActiveRef = useRef(false);
  const keyChargeRef = useRef(false);
  const rawAimRef = useRef<Vec2>({ x: CX + 72, y: BAR + 34 });
  const liveAimRef = useRef<Vec2>({ x: CX + 72, y: BAR + 34 });
  const chargeStartRef = useRef(0);
  const powerRef = useRef(0);
  const cancelRef = useRef(false);

  // Keeper live tracking & feint history
  const zoneCountsRef = useRef<[number, number, number]>([0, 0, 0]);
  const keeperLeanRef = useRef(0);
  const steadyZoneRef = useRef<{ zone: 0 | 1 | 2; since: number }>({ zone: 1, since: 0 });
  const aimHistoryRef = useRef<{ t: number; x: number }[]>([]);
  const activeShotRef = useRef<ActiveShot | null>(null);
  const reactStartedAtRef = useRef(0);
  const autoResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    keeperRef.current = k;
  }, [k]);
  useEffect(() => {
    kicksCountRef.current = kicks.length;
    doneRef.current = done;
  }, [kicks.length, done]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    reduceRef.current = reduce;
  }, [reduce]);

  useEffect(() => {
    try {
      setBest(JSON.parse(localStorage.getItem("rookie.pens") ?? "{}"));
    } catch {
      /* no stored best yet */
    }
  }, []);

  const clearAutoReset = useCallback(() => {
    if (autoResetTimerRef.current) {
      clearTimeout(autoResetTimerRef.current);
      autoResetTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearAutoReset(), [clearAutoReset]);

  const setPhaseSync = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  /** Render keeper pose into SVG refs without triggering React re-renders. */
  const applyKeeperPose = useCallback(
    (x: number, y: number, rot: number, dir: -1 | 0 | 1, stretch: number, high: boolean, headRot = 0, headY = 0) => {
      if (keeperRootRef.current) {
        keeperRootRef.current.setAttribute(
          "transform",
          `translate(${(CX + x).toFixed(2)} ${(GROUND + y).toFixed(2)}) rotate(${rot.toFixed(2)} 0 ${KEEPER_PIVOT_Y})`,
        );
      }
      if (keeperShadowRef.current) {
        const srx = 26 + Math.abs(rot) * 0.25;
        keeperShadowRef.current.setAttribute("cx", (CX + x * 0.92).toFixed(2));
        keeperShadowRef.current.setAttribute("rx", srx.toFixed(2));
        keeperShadowRef.current.setAttribute("fill-opacity", Math.max(0.18, 0.48 - Math.abs(y) * 0.01).toFixed(2));
      }
      if (keeperHeadRef.current) {
        keeperHeadRef.current.setAttribute("transform", `translate(0 ${headY.toFixed(2)}) rotate(${headRot.toFixed(2)} 0 -58)`);
      }

      const [gL, gR] = keeperGlovesLocal(dir, stretch, keeperRef.current.reach, high);
      const aL = armGeometry(-1, gL);
      const aR = armGeometry(1, gR);

      sleeveLRef.current?.setAttribute("d", aL.sleeve);
      cuffLRef.current?.setAttribute("d", aL.cuff);
      sleeveRRef.current?.setAttribute("d", aR.sleeve);
      cuffRRef.current?.setAttribute("d", aR.cuff);
      gloveLRef.current?.setAttribute("transform", `translate(${gL.x.toFixed(1)} ${gL.y.toFixed(1)}) rotate(${aL.ang.toFixed(1)})`);
      gloveRRef.current?.setAttribute("transform", `translate(${gR.x.toFixed(1)} ${gR.y.toFixed(1)}) rotate(${aR.ang.toFixed(1)})`);
    },
    [],
  );

  /** Place ball at a 3D world position, updating shadow, spin, depth layer, and optional speed trail. */
  const applyBallState = useCallback((wx: number, wy: number, wz: number, rotDeg: number, behindKeeper: boolean, trailD = "") => {
    const p = projectBall(wx, wy, wz);
    const sh = projectPoint(wx, 0, wz);
    const heightFade = Math.max(0.12, 1 - wy / 135);

    if (ballBackWrapRef.current) ballBackWrapRef.current.style.display = behindKeeper ? "inline" : "none";
    if (ballFrontWrapRef.current) ballFrontWrapRef.current.style.display = behindKeeper ? "none" : "inline";

    const posTf = `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${p.r.toFixed(2)})`;
    const spinTf = `rotate(${rotDeg.toFixed(1)})`;

    ballBackPosRef.current?.setAttribute("transform", posTf);
    ballFrontPosRef.current?.setAttribute("transform", posTf);
    ballBackSpinRef.current?.setAttribute("transform", spinTf);
    ballFrontSpinRef.current?.setAttribute("transform", spinTf);

    if (ballShadowRef.current) {
      const visible = wz <= NET_Z + 0.12 && wy < 170;
      ballShadowRef.current.style.opacity = visible ? (0.48 * heightFade).toFixed(2) : "0";
      ballShadowRef.current.setAttribute("cx", sh.x.toFixed(2));
      ballShadowRef.current.setAttribute("cy", (sh.y + 1).toFixed(2));
      ballShadowRef.current.setAttribute("rx", (p.r * (0.95 + wy * 0.004)).toFixed(2));
      ballShadowRef.current.setAttribute("ry", (p.r * 0.34).toFixed(2));
    }

    if (ballTrailRef.current) {
      ballTrailRef.current.setAttribute("d", trailD);
      ballTrailRef.current.style.opacity = trailD ? "1" : "0";
    }
  }, []);

  const hideImpactFx = useCallback(() => {
    if (impactRingRef.current) impactRingRef.current.style.opacity = "0";
    if (netRippleRef.current) netRippleRef.current.style.opacity = "0";
    if (pitchShakeRef.current) pitchShakeRef.current.setAttribute("transform", "");
    if (netBackRef.current) {
      netBackRef.current.setAttribute(
        "points",
        `${NET_TL.x},${NET_TL.y} ${NET_TR.x},${NET_TR.y} ${NET_BR.x},${NET_BR.y} ${NET_BL.x},${NET_BL.y}`,
      );
    }
  }, []);

  const resetSpot = useCallback(() => {
    clearAutoReset();
    activeShotRef.current = null;
    keeperLeanRef.current = 0;
    powerRef.current = 0;
    cancelRef.current = false;
    setKeeperReading(false);
    setChargeHint("none");
    hideImpactFx();
    applyBallState(0, 0, 0, 0, false, "");
    applyKeeperPose(0, 0, 0, 0, 0, false, 0, 0);
  }, [applyBallState, applyKeeperPose, clearAutoReset, hideImpactFx]);

  const resetRound = useCallback(() => {
    clearAutoReset();
    zoneCountsRef.current = [0, 0, 0];
    setKicks([]);
    setLastShot(null);
    setPhaseSync("idle");
    resetSpot();
  }, [clearAutoReset, resetSpot, setPhaseSync]);

  const chooseKeeper = (id: string) => {
    if (phaseRef.current === "fly") return;
    const next = KEEPERS.find((x) => x.id === id);
    if (next) keeperRef.current = next;
    setKid(id);
    resetRound();
  };

  /* --------------------------- strike execution ----------------------------- */

  const fireShot = useCallback(
    (forcedPower?: number) => {
      if (phaseRef.current !== "charge") return;
      if (cancelRef.current) {
        cancelRef.current = false;
        powerRef.current = 0;
        setKeeperReading(false);
        setChargeHint("none");
        setPhaseSync("idle");
        return;
      }

      const now = performance.now();
      const holdSec = (now - chargeStartRef.current) / 1000;
      // Quick click/tap (< 130ms) fires a deliberate calm placed shot instead of a weak dribble
      const pw = forcedPower ?? (holdSec < 0.13 ? 0.36 : Math.max(0.18, powerRef.current));
      const aim = liveAimRef.current;

      // Find aim X roughly 160-280ms ago for feint detection
      const hist = aimHistoryRef.current;
      let prevAimX: number | null = null;
      for (let i = hist.length - 1; i >= 0; i--) {
        const age = now - hist[i].t;
        if (age >= 150 && age <= 340) {
          prevAimX = hist[i].x;
          break;
        }
      }

      const steadyHoldSec = Math.max(0, (now - steadyZoneRef.current.since) / 1000);
      const outcome = resolveShot({
        aimSvg: aim,
        power: pw,
        kickIdx: kicksCountRef.current,
        keeper: keeperRef.current,
        steadyHoldSec,
        zoneCounts: [...zoneCountsRef.current] as [number, number, number],
        leanX: keeperLeanRef.current,
        prevAimX,
        reducedMotion: reduceRef.current,
      });

      const z = zoneOfX(outcome.impactSvg.x);
      zoneCountsRef.current[z] += 1;

      const n = kicksCountRef.current + 1;
      activeShotRef.current = { n, outcome, startedAt: now, impacted: false };
      setKeeperReading(false);
      setChargeHint("none");
      setLastShot({ n, outcome });
      setPhaseSync("fly");
      playKick(pw, mutedRef.current);
    },
    [setPhaseSync],
  );

  /* -------------------------- main 60fps rAF loop --------------------------- */

  useEffect(() => {
    let raf = 0;
    let lastHint: "none" | "sweet" | "hot" | "cancel" = "none";
    let lastReading = false;

    const tick = (now: number) => {
      const tSec = now / 1000;
      const ph = phaseRef.current;
      const kp = keeperRef.current;
      const reduced = reduceRef.current;

      // 1. IDLE / CHARGE: keeper line stance + live aiming reticle
      if (ph === "idle" || ph === "charge") {
        applyBallState(0, 0, 0, 0, false, "");

        let pw = 0;
        let readingNow = false;

        if (ph === "charge") {
          const holdSec = (now - chargeStartRef.current) / 1000;
          pw = chargePowerAt(holdSec);
          powerRef.current = pw;

          // Update sway-adjusted live aim
          const sway = heartbeatSway(tSec, kicksCountRef.current, pw, kp, reduced);
          liveAimRef.current = clampAim({ x: rawAimRef.current.x + sway.x, y: rawAimRef.current.y + sway.y });

          // Track steady zone duration & feint history
          const z = zoneOfX(liveAimRef.current.x);
          if (z !== steadyZoneRef.current.zone) {
            steadyZoneRef.current = { zone: z, since: now };
          }
          const steadySec = (now - steadyZoneRef.current.since) / 1000;
          readingNow = !cancelRef.current && steadySec >= kp.read * 0.68;

          aimHistoryRef.current.push({ t: now, x: liveAimRef.current.x });
          if (aimHistoryRef.current.length > 36) aimHistoryRef.current.shift();

          // Keeper tracks your hips while you charge
          const targetLean = cancelRef.current
            ? 0
            : Math.max(-16, Math.min(16, (liveAimRef.current.x - CX) * 0.14 * (steadySec >= kp.read * 0.6 ? 1.25 : 0.7)));
          keeperLeanRef.current += (targetLean - keeperLeanRef.current) * Math.min(1, 0.04 + kp.track * 0.06);

          const crouch = 2.5 + pw * 2.5;
          applyKeeperPose(keeperLeanRef.current, crouch, keeperLeanRef.current * 0.28, 0, 0.08, false, -keeperLeanRef.current * 0.3, 0);

          const nextHint = cancelRef.current ? "cancel" : pw > SWEET_MAX ? "hot" : pw >= SWEET_MIN ? "sweet" : "none";
          if (nextHint !== lastHint) {
            lastHint = nextHint;
            setChargeHint(nextHint);
          }
        } else {
          // Idle: relaxed sway / dance on the line
          liveAimRef.current = rawAimRef.current;
          const dance = reduced || doneRef.current ? 0 : Math.sin(tSec * (kp.id === "martinez" ? 3.8 : 2.3)) * kp.sway;
          const bob = reduced || doneRef.current ? 0 : Math.abs(Math.sin(tSec * 4.6)) * 1.8;
          keeperLeanRef.current += (dance - keeperLeanRef.current) * 0.14;
          applyKeeperPose(keeperLeanRef.current, bob, dance * 0.25, 0, 0, false, dance * 0.4, 0);
          if (lastHint !== "none") {
            lastHint = "none";
            setChargeHint("none");
          }
        }

        if (readingNow !== lastReading) {
          lastReading = readingNow;
          setKeeperReading(readingNow);
        }

        // Render aim reticle when hovering, charging, or keyboard-focused (and round not done)
        const showAim = !doneRef.current && (ph === "charge" || pointerHoverRef.current);
        if (aimLayerRef.current) aimLayerRef.current.style.opacity = showAim ? "1" : "0";
        if (meterWrapRef.current) meterWrapRef.current.style.opacity = ph === "charge" && !cancelRef.current ? "1" : "0";

        if (showAim) {
          const a = liveAimRef.current;
          const sp = aimSpread(pw, kicksCountRef.current, kp);
          const lift = ph === "charge" ? overhitLift(pw) : 0;
          const isCancel = ph === "charge" && cancelRef.current;
          const isHot = ph === "charge" && pw > SWEET_MAX && !isCancel;
          const isSweet = ph === "charge" && pw >= SWEET_MIN && pw <= SWEET_MAX && !isCancel;
          const strokeCol = isCancel ? "#8e8d87" : isHot ? "#ff6b3d" : isSweet ? "#f1efe9" : "#f1efe9";

          aimCursorRef.current?.setAttribute("transform", `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})`);
          if (aimSpreadRef.current) {
            aimSpreadRef.current.setAttribute("r", (isCancel ? 10 : sp).toFixed(1));
            aimSpreadRef.current.setAttribute("stroke", strokeCol);
            aimSpreadRef.current.setAttribute("stroke-opacity", ph === "charge" ? (isCancel ? "0.45" : "0.9") : "0.5");
          }
          if (aimDotRef.current) {
            aimDotRef.current.setAttribute("fill", strokeCol);
            aimDotRef.current.setAttribute("opacity", isCancel ? "0.35" : "1");
          }
          if (aimPowerArcRef.current) {
            const dashOffset = POWER_ARC_C * (1 - (ph === "charge" && !isCancel ? pw : 0));
            aimPowerArcRef.current.setAttribute("stroke-dashoffset", dashOffset.toFixed(1));
            aimPowerArcRef.current.setAttribute("stroke", isHot ? "#ff6b3d" : isSweet ? "#c6ff3d" : "#f1efe9");
            aimPowerArcRef.current.style.opacity = ph === "charge" && !isCancel ? "1" : "0";
          }
          if (aimLiftHintRef.current) {
            aimLiftHintRef.current.style.opacity = lift > 2 && !isCancel ? "0.9" : "0";
            aimLiftHintRef.current.setAttribute("transform", `translate(0 ${(-sp - 6 - lift * 0.25).toFixed(1)})`);
          }
          if (aimCancelTextRef.current) {
            aimCancelTextRef.current.style.opacity = isCancel ? "1" : "0";
          }
          if (aimArcPathRef.current) {
            if (isCancel) {
              aimArcPathRef.current.style.opacity = "0";
            } else {
              const mx = (SPOT_BALL.x + a.x) * 0.5;
              const my = Math.min(SPOT_BALL.y, a.y) - (ph === "charge" ? 26 - pw * 12 : 18);
              aimArcPathRef.current.setAttribute("d", `M${SPOT_BALL.x} ${SPOT_BALL.y} Q${mx.toFixed(1)} ${my.toFixed(1)} ${a.x.toFixed(1)} ${a.y.toFixed(1)}`);
              aimArcPathRef.current.style.opacity = ph === "charge" ? "0.55" : "0.22";
              aimArcPathRef.current.setAttribute("stroke", isHot ? "#ff6b3d" : "#f1efe9");
            }
          }
          if (meterWrapRef.current && ph === "charge") {
            meterWrapRef.current.setAttribute("transform", a.x > CX + 40 ? `translate(${METER_FLIP} 0)` : "");
          }
          if (meterFillRef.current && ph === "charge") {
            const h = METER_H * pw;
            meterFillRef.current.setAttribute("y", (METER_BOT - h).toFixed(1));
            meterFillRef.current.setAttribute("height", h.toFixed(1));
            meterFillRef.current.setAttribute("fill", isHot ? "#ff6b3d" : isSweet ? "#c6ff3d" : "#f1efe9");
          }
        }
      }

      // 2. FLY & REACT: real-time 3D ball physics + synced keeper dive + impact juice
      const shot = activeShotRef.current;
      if ((ph === "fly" || ph === "react") && shot) {
        if (aimLayerRef.current) aimLayerRef.current.style.opacity = "0";
        if (meterWrapRef.current) meterWrapRef.current.style.opacity = "0";

        const rawElapsed = (now - shot.startedAt) / 1000;
        const t = reduced ? Math.min(shot.outcome.flightTime + 0.12, rawElapsed * 2.4) : rawElapsed;
        const out = shot.outcome;
        const T = out.flightTime;

        // Sample ball 3D state
        const bs = sampleBallAt(out, t);

        // Speed trail while in pre-impact flight for high-power strikes
        let trailD = "";
        if (t < T && t > 0.03 && out.power > 0.45 && !reduced) {
          const prev = sampleBallAt(out, Math.max(0, t - 0.065));
          const p0 = projectBall(prev.wx, prev.wy, prev.wz);
          const p1 = projectBall(bs.wx, bs.wy, bs.wz);
          trailD = `M${p0.x.toFixed(1)} ${p0.y.toFixed(1)} L${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
        }

        const behindKeeper = (out.result === "goal" || out.result === "over" || out.result === "wide") && bs.wz >= 0.99;
        applyBallState(bs.wx, bs.wy, bs.wz, bs.rotDeg, behindKeeper, trailD);

        // Synced keeper pose during dive & reaction
        const postT = Math.max(0, t - T);
        if (t <= T + 0.24) {
          const kpPose = sampleKeeperAt(out.dive, t);
          applyKeeperPose(kpPose.x, kpPose.y, kpPose.rot, kpPose.dir, kpPose.stretch, out.dive.high, 0, 0);
        } else if (out.result === "saved") {
          // Spring up cleanly from dive into triumphant save fist-pump
          const u = Math.min(1, (postT - 0.24) / 0.35);
          const e = 1 - (1 - u) * (1 - u);
          const endPose = sampleKeeperAt(out.dive, T + 0.24);
          const sx = endPose.x + (endPose.x * 0.45 - endPose.x) * e;
          const hop = Math.sin(Math.min(1, Math.max(0, postT - 0.45) / 0.4) * Math.PI) * -10;
          const sy = endPose.y * (1 - e) + hop;
          const sr = endPose.rot * (1 - e);
          applyKeeperPose(sx, sy, sr, 0, 0.72 * e + (1 - e) * endPose.stretch, true, 0, 0);
        } else if (out.result === "goal") {
          // Slump on the grass where he landed
          const endPose = sampleKeeperAt(out.dive, T + 0.24);
          const u = Math.min(1, (postT - 0.24) / 0.35);
          const slumpRot = endPose.rot + (endPose.dir === 0 ? 0 : endPose.dir * 8 * u);
          applyKeeperPose(endPose.x, endPose.y + 4 * u, slumpRot, endPose.dir, Math.max(0.25, endPose.stretch * (1 - 0.4 * u)), out.dive.high, 16 * u, 4 * u);
        } else {
          // Miss (over / wide / post): recovers upright and laughs/shrugs
          const endPose = sampleKeeperAt(out.dive, T + 0.24);
          const u = Math.min(1, (postT - 0.24) / 0.35);
          const e = 1 - (1 - u) * (1 - u);
          const laugh = reduced ? 0 : Math.sin(postT * 18) * 7 * u;
          applyKeeperPose(endPose.x * (1 - e * 0.65), endPose.y * (1 - e), endPose.rot * (1 - e), 0, 0, false, laugh, 0);
        }

        // Trigger exact impact moment when ball reaches goal line (t >= T)
        if (!shot.impacted && t >= T) {
          shot.impacted = true;
          reactStartedAtRef.current = now;
          setPhaseSync("react");

          if (out.inOffWoodwork) {
            playPost(mutedRef.current);
            setTimeout(() => playGoal(mutedRef.current), 95);
          } else if (out.result === "goal") {
            playGoal(mutedRef.current);
          } else if (out.result === "post") {
            playPost(mutedRef.current);
          } else if (out.result === "saved") {
            playSave(mutedRef.current);
          }

          setKicks((prev) => {
            if (prev.length >= KICKS_PER_ROUND) return prev;
            const next = [...prev, out.result];
            if (next.length === KICKS_PER_ROUND) {
              const g = next.filter((r) => r === "goal").length;
              setBest((b) => {
                const nb = { ...b, [keeperRef.current.id]: Math.max(b[keeperRef.current.id] ?? 0, g) };
                try {
                  localStorage.setItem("rookie.pens", JSON.stringify(nb));
                } catch {
                  /* ignore storage errors */
                }
                return nb;
              });
            }
            return next;
          });

          // Schedule smooth auto-reset to next kick unless round is finished
          if (shot.n < KICKS_PER_ROUND) {
            clearAutoReset();
            autoResetTimerRef.current = setTimeout(() => {
              if (phaseRef.current === "react" && activeShotRef.current?.n === shot.n) {
                resetSpot();
                setPhaseSync("idle");
              }
            }, reduced ? 700 : 1600);
          }
        }

        // Visual impact FX (micro-shake, clang/save ring, net bulge)
        if (shot.impacted && !reduced) {
          const age = (now - reactStartedAtRef.current) / 1000;

          // Subtle micro-shake on post clang or fingertip/hard save
          if (pitchShakeRef.current) {
            if ((out.result === "post" || out.inOffWoodwork || out.result === "saved") && age < 0.18) {
              const mag = (1 - age / 0.18) * (out.result === "post" || out.inOffWoodwork ? 3.8 : 2.1);
              const sx = Math.sin(age * 95) * mag;
              const sy = Math.cos(age * 78) * mag * 0.7;
              pitchShakeRef.current.setAttribute("transform", `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
            } else {
              pitchShakeRef.current.setAttribute("transform", "");
            }
          }

          // Expanding impact ring at exact contact point (post / save)
          const ringPt = out.woodworkPoint ?? out.saveContact;
          if (impactRingRef.current && ringPt && age < 0.34) {
            const u = age / 0.34;
            impactRingRef.current.setAttribute("cx", ringPt.x.toFixed(1));
            impactRingRef.current.setAttribute("cy", ringPt.y.toFixed(1));
            impactRingRef.current.setAttribute("r", (6 + u * 26).toFixed(1));
            impactRingRef.current.setAttribute("stroke", out.result === "saved" ? "#ff6b3d" : "#f1efe9");
            impactRingRef.current.style.opacity = ((1 - u) * 0.85).toFixed(2);
          } else if (impactRingRef.current) {
            impactRingRef.current.style.opacity = "0";
          }

          // Dynamic net ripple on goal
          if (out.result === "goal" && age < 0.55) {
            const wave = Math.sin(age * 24) * Math.exp(-age * 5.2) * (4.5 + out.power * 4.5);
            if (netBackRef.current) {
              const sidePull = Math.sign(out.targetWx) * wave * 0.5;
              const topPull = out.targetWy > GOAL_H * 0.5 ? -wave * 0.65 : wave * 0.2;
              netBackRef.current.setAttribute(
                "points",
                `${(NET_TL.x + sidePull).toFixed(1)},${(NET_TL.y + topPull).toFixed(1)} ${(NET_TR.x + sidePull).toFixed(1)},${(NET_TR.y + topPull).toFixed(1)} ${NET_BR.x},${NET_BR.y} ${NET_BL.x},${NET_BL.y}`,
              );
            }
            if (netRippleRef.current) {
              const u = Math.min(1, age / 0.42);
              const np = projectPoint(out.targetWx, out.targetWy, NET_Z);
              netRippleRef.current.setAttribute("cx", np.x.toFixed(1));
              netRippleRef.current.setAttribute("cy", np.y.toFixed(1));
              netRippleRef.current.setAttribute("r", (5 + u * 30).toFixed(1));
              netRippleRef.current.style.opacity = ((1 - u) * 0.5).toFixed(2);
            }
          } else if (netRippleRef.current) {
            netRippleRef.current.style.opacity = "0";
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [applyBallState, applyKeeperPose, clearAutoReset, resetSpot, setPhaseSync]);

  /* ---------------------------- pointer & keyboard -------------------------- */

  const toSvg = (e: { clientX: number; clientY: number }, pointerType?: string): Vec2 | null => {
    const el = svgRef.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    // Smart upward offset on touch so your thumb doesn't block the reticle without lifting crossbar taps over the bar
    const touchLift = pointerType === "touch" ? Math.min(18, Math.max(0, (p.y - BAR) * 0.22)) : 0;
    return { x: p.x, y: p.y - touchLift };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const raw = toSvg(e, e.pointerType);
    if (!raw) return;
    if (e.pointerType === "mouse") pointerHoverRef.current = true;

    if (phaseRef.current === "charge" && pointerActiveRef.current) {
      // Dragging down onto the penalty spot cancels the shot cleanly
      const rawNoLift = toSvg(e, "mouse");
      cancelRef.current = (rawNoLift?.y ?? 0) > 214;
      rawAimRef.current = clampAim(raw);
    } else if (phaseRef.current === "idle" && !doneRef.current) {
      rawAimRef.current = clampAim(raw);
    }
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 2) {
      // Right-click cancels charge
      if (phaseRef.current === "charge") {
        cancelRef.current = true;
        fireShot();
      }
      return;
    }
    if (doneRef.current || phaseRef.current === "fly") return;

    // Allow rapid-fire players to skip the tail end of reaction straight into the next kick
    if (phaseRef.current === "react") {
      if (performance.now() - reactStartedAtRef.current < 420) return;
      resetSpot();
    }

    const raw = toSvg(e, e.pointerType);
    if (!raw) return;

    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    pointerActiveRef.current = true;
    pointerHoverRef.current = true;
    cancelRef.current = false;
    rawAimRef.current = clampAim(raw);
    liveAimRef.current = rawAimRef.current;
    chargeStartRef.current = performance.now();
    powerRef.current = 0;
    steadyZoneRef.current = { zone: zoneOfX(rawAimRef.current.x), since: chargeStartRef.current };
    aimHistoryRef.current = [{ t: chargeStartRef.current, x: rawAimRef.current.x }];
    setPhaseSync("charge");
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointerActiveRef.current) return;
    pointerActiveRef.current = false;
    if (e.pointerType !== "mouse") pointerHoverRef.current = false;
    if (phaseRef.current === "charge") fireShot();
  };

  const onPointerCancel = () => {
    pointerActiveRef.current = false;
    if (phaseRef.current === "charge") {
      cancelRef.current = true;
      fireShot();
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (doneRef.current || phaseRef.current === "fly") return;

    const step = 10;
    const moves: Record<string, Vec2> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
      a: { x: -step, y: 0 },
      d: { x: step, y: 0 },
      w: { x: 0, y: -step },
      s: { x: 0, y: step },
    };

    if (moves[e.key]) {
      e.preventDefault();
      if (phaseRef.current === "react") resetSpot();
      pointerHoverRef.current = true;
      rawAimRef.current = clampAim({
        x: rawAimRef.current.x + moves[e.key].x,
        y: rawAimRef.current.y + moves[e.key].y,
      });
      if (phaseRef.current !== "charge") setPhaseSync("idle");
      return;
    }

    if (e.key === "Escape" && phaseRef.current === "charge") {
      e.preventDefault();
      keyChargeRef.current = false;
      cancelRef.current = true;
      fireShot();
      return;
    }

    if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      if (phaseRef.current === "react") {
        if (performance.now() - reactStartedAtRef.current < 350) return;
        resetSpot();
      }
      if (phaseRef.current === "idle") {
        pointerHoverRef.current = true;
        keyChargeRef.current = true;
        cancelRef.current = false;
        chargeStartRef.current = performance.now();
        powerRef.current = 0;
        steadyZoneRef.current = { zone: zoneOfX(rawAimRef.current.x), since: chargeStartRef.current };
        aimHistoryRef.current = [{ t: chargeStartRef.current, x: rawAimRef.current.x }];
        setPhaseSync("charge");
      }
    }
  };

  const onKeyUp = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if ((e.key === " " || e.key === "Enter") && keyChargeRef.current) {
      e.preventDefault();
      keyChargeRef.current = false;
      if (phaseRef.current === "charge") fireShot();
    }
  };

  /* ------------------------------- banter & copy ---------------------------- */

  const said = (() => {
    if (phase === "charge") {
      if (chargeHint === "cancel") return "Changed your mind?";
      if (keeperReading) return "I can see where you're looking…";
      if (chargeHint === "hot") return "Easy now—keep it down.";
      return null;
    }
    if (phase === "fly") return null;
    if (phase === "react" && lastShot) {
      const key = lastShot.outcome.tag ?? lastShot.outcome.result;
      return pickOf(BANTER[key] ?? BANTER[lastShot.outcome.result], lastShot.n);
    }
    return kicks.length === 0 ? k.hello : null;
  })();

  const verdict =
    goals >= 5
      ? `Perfect. ${k.short} is still looking for the ball.`
      : goals >= 4
        ? "Brilliant. You'd take one in a final."
        : goals >= 3
          ? "Solid. Most teams would take that."
          : goals >= 1
            ? `Tough day. ${k.short} had you figured out.`
            : `Ouch. ${k.short} owned you.`;

  // Initial ready-stance arm geometry for SSR / first frame
  const [initGL, initGR] = keeperGlovesLocal(0, 0, k.reach, false);
  const initAL = armGeometry(-1, initGL);
  const initAR = armGeometry(1, initGR);

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1fr_1.3fr] lg:gap-10">
      <div className="min-w-0">
        <p className="label">Your turn</p>
        <h2 className="display mt-3 text-[44px] font-black uppercase leading-[.9] sm:text-6xl">
          Pick your corner. Hold to strike.
        </h2>
        <p className="serif mt-4 max-w-[44ch] text-lg leading-snug text-chalk/85">
          Aim inside the goal, hold to build power, and let go in the sweet spot—or snap across late to send the keeper the wrong way.
        </p>

        <p className="label mt-7">Pick your keeper</p>
        <div className="-mx-5 mt-3 flex gap-3 overflow-x-auto px-5 pb-2 pt-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {KEEPERS.map((x, i) => (
            <KeeperChip key={x.id} k={x} i={i} on={x.id === kid} best={best[x.id]} onPick={() => chooseKeeper(x.id)} />
          ))}
        </div>
        <p className="mt-2 min-h-10 text-[14px] leading-snug text-mist">
          <b className="text-chalk">{k.name}.</b> {k.trait}
        </p>

        <div className="mt-5 flex items-center gap-4">
          <div className="flex gap-2" aria-label={`${goals} goals from ${kicks.length} kicks`}>
            {Array.from({ length: KICKS_PER_ROUND }, (_, i) => {
              const r = kicks[i];
              return (
                <motion.span
                  key={i}
                  animate={r ? { scale: [1.35, 1] } : {}}
                  transition={{ duration: 0.25 }}
                  className={`grid size-8 place-items-center rounded-full border text-sm font-bold ${
                    r === "goal" ? "border-transparent bg-chalk text-black" : r ? "border-heat text-heat" : "border-white/20 text-mist"
                  }`}
                >
                  {r === "goal" ? "✓" : r ? "✕" : i + 1}
                </motion.span>
              );
            })}
          </div>
          <span className="display text-3xl font-black tabular">
            {goals}
            <span className="text-mist">/{KICKS_PER_ROUND}</span>
          </span>
        </div>

        <div className="mt-4 min-h-[76px]" aria-live="polite">
          <AnimatePresence mode="wait">
            {done && phase === "react" ? (
              <motion.div key="done" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                <p className="display text-2xl font-extrabold leading-tight">{verdict}</p>
                <button
                  type="button"
                  onClick={resetRound}
                  className="label mt-3 rounded-full border hair px-3.5 py-2 text-chalk transition hover:border-white/40 hover:bg-white/[.04]"
                >
                  Take five more
                </button>
              </motion.div>
            ) : (
              <motion.p
                key={phase === "react" ? `r${lastShot?.n}` : phase === "charge" ? `c${chargeHint}` : "hint"}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="serif text-[15px] text-mist"
              >
                {phase === "react" && lastShot
                  ? `Kick ${lastShot.n}: ${noteFor(lastShot.outcome)}.`
                  : phase === "charge"
                    ? chargeHint === "cancel"
                      ? "Release down here to cancel your kick."
                      : chargeHint === "hot"
                        ? "Careful—overhitting lifts the ball over the bar."
                        : chargeHint === "sweet"
                          ? "Sweet spot—release to rifle it!"
                          : "Hold for more pace, or drag across to feint."
                    : kicks.length
                      ? `Kick ${kicks.length + 1} of ${KICKS_PER_ROUND}. Click or hold in the goal to shoot.`
                      : "Point anywhere in the goal, hold to charge, release to shoot."}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="relative min-w-0 overflow-hidden rounded-3xl border hair bg-turf">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="block w-full cursor-crosshair touch-none select-none outline-none"
          tabIndex={0}
          role="application"
          aria-label={`Penalty shootout against ${k.name}. Aim in the goal and hold to strike, or use arrow keys and hold Space.`}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={() => {
            if (!pointerActiveRef.current) pointerHoverRef.current = false;
          }}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
        >
          <defs>
            <pattern id="pg-net" width="7" height="7" patternUnits="userSpaceOnUse">
              <path d="M0 0 H7 M0 0 V7" stroke="#f1efe9" strokeOpacity="0.14" strokeWidth="0.7" fill="none" />
            </pattern>
            <pattern id="pg-dots" width="3" height="3" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r=".7" fill="#000" fillOpacity=".25" />
            </pattern>
            <clipPath id="pg-head" clipPathUnits="objectBoundingBox">
              <ellipse cx=".5" cy=".42" rx=".36" ry=".44" />
            </clipPath>
            <clipPath id="pg-torso">
              <path d={TORSO_PATH} />
            </clipPath>
            <filter id="pg-sticker" x="-25%" y="-25%" width="150%" height="150%">
              <feMorphology in="SourceAlpha" operator="dilate" radius="1.8" result="fat" />
              <feFlood floodColor="#f1efe9" />
              <feComposite in2="fat" operator="in" result="edge" />
              <feOffset in="fat" dy="1.6" result="drop" />
              <feFlood floodColor="#000" floodOpacity=".5" />
              <feComposite in2="drop" operator="in" result="shadow" />
              <feMerge>
                <feMergeNode in="shadow" />
                <feMergeNode in="edge" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <g ref={pitchShakeRef}>
            {/* Subtle stadium backdrop & mown pitch stripes */}
            <rect x={0} y={0} width={VB_W} height={GROUND} fill="#070708" />
            <rect x={0} y={GROUND} width={VB_W} height={VB_H - GROUND} fill="#0c0c0e" />
            <polygon points={`0,${GROUND} ${VB_W},${GROUND} ${VB_W},184 0,184`} fill="#ffffff" fillOpacity="0.018" />
            <polygon points={`0,214 ${VB_W},214 ${VB_W},${VB_H} 0,${VB_H}`} fill="#ffffff" fillOpacity="0.018" />

            {/* Perspective 6-yard box, goal line & penalty spot */}
            <line x1={0} y1={GROUND} x2={VB_W} y2={GROUND} stroke="#f1efe9" strokeOpacity="0.22" strokeWidth="1.2" />
            <path
              d={`M${BOX6_L0.x.toFixed(1)} ${BOX6_L0.y.toFixed(1)} L${BOX6_L1.x.toFixed(1)} ${BOX6_L1.y.toFixed(1)} H${BOX6_R1.x.toFixed(1)} L${BOX6_R0.x.toFixed(1)} ${BOX6_R0.y.toFixed(1)}`}
              fill="none"
              stroke="#f1efe9"
              strokeOpacity="0.14"
              strokeWidth="1.1"
            />
            <ellipse cx={CX} cy={SPOT_Y + 1} rx="4.5" ry="1.6" fill="#f1efe9" fillOpacity="0.45" />

            {/* 3D goal net depth (back, top roof, side stanchions) */}
            <polygon
              ref={netBackRef}
              points={`${NET_TL.x},${NET_TL.y} ${NET_TR.x},${NET_TR.y} ${NET_BR.x},${NET_BR.y} ${NET_BL.x},${NET_BL.y}`}
              fill="url(#pg-net)"
              stroke="#f1efe9"
              strokeOpacity="0.12"
              strokeWidth="0.9"
            />
            <polygon
              points={`${POST_L},${BAR} ${NET_TL.x},${NET_TL.y} ${NET_BL.x},${NET_BL.y} ${POST_L},${GROUND}`}
              fill="url(#pg-net)"
              opacity="0.72"
            />
            <polygon
              points={`${POST_R},${BAR} ${NET_TR.x},${NET_TR.y} ${NET_BR.x},${NET_BR.y} ${POST_R},${GROUND}`}
              fill="url(#pg-net)"
              opacity="0.72"
            />
            {/* Back stanchion lines */}
            <line x1={POST_L} y1={BAR} x2={NET_TL.x} y2={NET_TL.y} stroke="#f1efe9" strokeOpacity="0.22" strokeWidth="1" />
            <line x1={POST_R} y1={BAR} x2={NET_TR.x} y2={NET_TR.y} stroke="#f1efe9" strokeOpacity="0.22" strokeWidth="1" />
            <line x1={POST_L} y1={GROUND} x2={NET_BL.x} y2={NET_BL.y} stroke="#f1efe9" strokeOpacity="0.16" strokeWidth="1" />
            <line x1={POST_R} y1={GROUND} x2={NET_BR.x} y2={NET_BR.y} stroke="#f1efe9" strokeOpacity="0.16" strokeWidth="1" />

            {/* Subtle top-corner target brackets (visible while idle) */}
            {phase === "idle" && !done && (
              <g stroke="#f1efe9" strokeOpacity="0.13" strokeWidth="1.2" fill="none" pointerEvents="none">
                <path d={`M${POST_L + 10} ${BAR + 20} V${BAR + 10} H${POST_L + 20}`} />
                <path d={`M${POST_R - 10} ${BAR + 20} V${BAR + 10} H${POST_R - 20}`} />
                <path d={`M${POST_L + 10} ${GROUND - 20} V${GROUND - 10} H${POST_L + 20}`} />
                <path d={`M${POST_R - 10} ${GROUND - 20} V${GROUND - 10} H${POST_R - 20}`} />
              </g>
            )}

            {/* Net impact ripple ring */}
            <circle
              ref={netRippleRef}
              cx={CX}
              cy={90}
              r={10}
              fill="none"
              stroke="#f1efe9"
              strokeWidth="1.4"
              strokeDasharray="2.5 2.5"
              style={{ opacity: 0 }}
              pointerEvents="none"
            />

            {/* Ball ground shadow */}
            <ellipse
              ref={ballShadowRef}
              cx={SPOT_BALL.x}
              cy={SPOT_Y + 1}
              rx={SPOT_BALL.r}
              ry={SPOT_BALL.r * 0.34}
              fill="#000"
              opacity={0.48}
              pointerEvents="none"
            />

            {/* Ball BACK layer (when ball has crossed goal line into the net, behind keeper & posts) */}
            <g ref={ballBackWrapRef} style={{ display: "none" }} pointerEvents="none">
              <g ref={ballBackPosRef} transform={`translate(${SPOT_BALL.x} ${SPOT_BALL.y}) scale(${SPOT_BALL.r})`}>
                <g ref={ballBackSpinRef}>
                  <BallArt />
                </g>
              </g>
            </g>

            {/* Keeper ground shadow */}
            <ellipse ref={keeperShadowRef} cx={CX} cy={GROUND + 1} rx={26} ry={3.2} fill="#000" fillOpacity={0.48} pointerEvents="none" />

            {/* Keeper figure — driven directly by exact physics pose */}
            <g ref={keeperRootRef} transform={`translate(${CX} ${GROUND})`} pointerEvents="none">
              {/* boots, socks, shorts */}
              {([1, -1] as const).map((s) => (
                <g key={s} transform={`scale(${s} 1)`}>
                  <path d="M6.5 -24.5 L14.5 -24.5 L17.5 -5.5 L11.5 -5.5 Z" fill={k.dark} />
                  <path d="M6.9 -22 L14.9 -22 L15.25 -19.8 L7.25 -19.8 Z" fill="#f1efe9" fillOpacity={0.85} />
                  <path d="M10.5 -6 L17.5 -6 C20.5 -6 23.5 -4.5 23.5 -2 L23.5 0 L10.5 0 Z" fill="#0d0d0d" />
                  <path d="M13 -3.2 L21 -3.2" stroke="#f1efe9" strokeOpacity={0.5} strokeWidth={0.9} strokeLinecap="round" />
                </g>
              ))}
              <path d="M-13 -38.5 L13 -38.5 L17.5 -24 L2.5 -22.5 L0 -28.5 L-2.5 -22.5 L-17.5 -24 Z" fill={k.dark} />

              {/* Left & right sleeves */}
              <path ref={sleeveLRef} d={initAL.sleeve} stroke={k.kit} strokeWidth={8.5} strokeLinecap="round" fill="none" />
              <path ref={cuffLRef} d={initAL.cuff} stroke={k.dark} strokeWidth={8.7} fill="none" />
              <path ref={sleeveRRef} d={initAR.sleeve} stroke={k.kit} strokeWidth={8.5} strokeLinecap="round" fill="none" />
              <path ref={cuffRRef} d={initAR.cuff} stroke={k.dark} strokeWidth={8.7} fill="none" />

              {/* Shirt */}
              <path d={TORSO_PATH} fill={k.kit} />
              <g clipPath="url(#pg-torso)">
                <rect x={2} y={-62} width={17} height={26} fill="url(#pg-dots)" />
                <path d="M-15 -52 L-9 -37 M15 -52 L9 -37" stroke={k.dark} strokeOpacity={0.55} strokeWidth={2.6} />
                <rect x={-14} y={-40} width={28} height={3} fill={k.dark} fillOpacity={0.6} />
              </g>
              <path d="M-6.5 -61 Q0 -54.5 6.5 -61" fill="none" stroke={k.dark} strokeWidth={2.4} strokeLinecap="round" />
              <text x={0} y={-43} textAnchor="middle" className="display" fontSize={11} fontWeight={800} fill="#f1efe9" fillOpacity={0.92}>
                1
              </text>

              {/* Gloves (thumbs point inward toward the body) */}
              <g ref={gloveLRef} transform={`translate(${initGL.x} ${initGL.y}) rotate(${initAL.ang})`}>
                <g transform="scale(-1 1)">
                  <Glove fill={k.glove} strap={k.dark} />
                </g>
              </g>
              <g ref={gloveRRef} transform={`translate(${initGR.x} ${initGR.y}) rotate(${initAR.ang})`}>
                <Glove fill={k.glove} strap={k.dark} />
              </g>

              {/* Bobblehead sticker */}
              <g ref={keeperHeadRef}>
                {face ? (
                  <g filter="url(#pg-sticker)">
                    <image
                      href={face}
                      x={-27}
                      y={-106}
                      width={54}
                      height={54}
                      clipPath="url(#pg-head)"
                      preserveAspectRatio="xMidYMin slice"
                    />
                  </g>
                ) : (
                  <g filter="url(#pg-sticker)">
                    <circle cx={0} cy={-77} r={16} fill="#c98f66" />
                    <path d="M-16 -80a16 16 0 0 1 32 0z" fill="#1b1b1b" />
                  </g>
                )}
              </g>
            </g>

            {/* Front goal frame (posts & crossbar drawn over the net/back-ball so corner goals fly cleanly inside!) */}
            <path
              d={`M${POST_L} ${GROUND} V${BAR} H${POST_R} V${GROUND}`}
              fill="none"
              stroke="#f1efe9"
              strokeWidth={6}
              strokeLinejoin="round"
            />

            {/* Speed streak trail for fast strikes */}
            <path
              ref={ballTrailRef}
              d=""
              fill="none"
              stroke="#f1efe9"
              strokeOpacity="0.32"
              strokeWidth={BALL_R_GOAL * 1.15}
              strokeLinecap="round"
              style={{ opacity: 0 }}
              pointerEvents="none"
            />

            {/* Ball FRONT layer (approaching goal, deflected saves, post ricochets) */}
            <g ref={ballFrontWrapRef} pointerEvents="none">
              <g ref={ballFrontPosRef} transform={`translate(${SPOT_BALL.x} ${SPOT_BALL.y}) scale(${SPOT_BALL.r})`}>
                <g ref={ballFrontSpinRef}>
                  <BallArt />
                </g>
              </g>
            </g>

            {/* Impact clang / save burst ring */}
            <circle
              ref={impactRingRef}
              cx={CX}
              cy={90}
              r={8}
              fill="none"
              stroke="#f1efe9"
              strokeWidth="2.2"
              style={{ opacity: 0 }}
              pointerEvents="none"
            />

            {/* Aiming reticle + trajectory preview */}
            <g ref={aimLayerRef} style={{ opacity: 0 }} pointerEvents="none">
              <path
                ref={aimArcPathRef}
                d=""
                fill="none"
                stroke="#f1efe9"
                strokeWidth="1.3"
                strokeDasharray="2 4.5"
                strokeLinecap="round"
              />
              <g ref={aimCursorRef} transform={`translate(${CX + 72} ${BAR + 34})`}>
                {/* Live accuracy dispersion ring */}
                <circle
                  ref={aimSpreadRef}
                  r={6}
                  fill="none"
                  stroke="#f1efe9"
                  strokeWidth="1.3"
                  strokeDasharray="3 2.5"
                />
                {/* Radial power charge ring */}
                <circle
                  ref={aimPowerArcRef}
                  r={POWER_ARC_R}
                  fill="none"
                  stroke="#f1efe9"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray={POWER_ARC_C}
                  strokeDashoffset={POWER_ARC_C}
                  transform="rotate(-90)"
                  style={{ opacity: 0 }}
                />
                <circle ref={aimDotRef} r={2.2} fill="#f1efe9" />
                {/* Upward lift chevron when overhitting */}
                <path
                  ref={aimLiftHintRef}
                  d="M-4 2 L0 -3 L4 2"
                  fill="none"
                  stroke="#ff6b3d"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ opacity: 0 }}
                />
                <text
                  ref={aimCancelTextRef}
                  y={-15}
                  textAnchor="middle"
                  className="font-mono"
                  fontSize="8"
                  fontWeight="600"
                  fill="#8e8d87"
                  style={{ opacity: 0 }}
                >
                  CANCEL
                </text>
              </g>
            </g>

            {/* Side power bar with clear sweet-spot bracket (visible while charging) */}
            <g ref={meterWrapRef} style={{ opacity: 0 }} pointerEvents="none">
              <rect x={METER_X} y={METER_TOP} width={7} height={METER_H} rx={3.5} fill="#ffffff18" />
              {/* Sweet spot target window: [54%..84%] */}
              <rect
                x={METER_X - 2}
                y={METER_BOT - METER_H * SWEET_MAX}
                width={11}
                height={METER_H * (SWEET_MAX - SWEET_MIN)}
                rx={2}
                fill="#c6ff3d"
                fillOpacity="0.16"
                stroke="#c6ff3d"
                strokeOpacity="0.55"
                strokeWidth="0.9"
              />
              {/* Overhit top cap */}
              <rect x={METER_X} y={METER_TOP} width={7} height={METER_H * (1 - SWEET_MAX)} rx={2} fill="#ff6b3d" fillOpacity="0.22" />
              <rect ref={meterFillRef} x={METER_X} y={METER_BOT} width={7} height={0} rx={3.5} fill="#f1efe9" />
              <text x={METER_X + 3.5} y={METER_BOT + 10} textAnchor="middle" className="font-mono" fontSize="6.5" fill="#8e8d87">
                PWR
              </text>
            </g>

            {/* First-time subtle pulse cue in the top-right corner before any kick */}
            {phase === "idle" && kicks.length === 0 && !reduce && (
              <motion.g
                pointerEvents="none"
                animate={{ opacity: [0.65, 0.2, 0.65], scale: [1, 1.08, 1] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                style={{ originX: `${POST_R - 36}px`, originY: `${BAR + 32}px` }}
              >
                <circle
                  cx={POST_R - 36}
                  cy={BAR + 32}
                  r={11}
                  fill="none"
                  stroke="#f1efe9"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <circle cx={POST_R - 36} cy={BAR + 32} r={2} fill="#f1efe9" />
              </motion.g>
            )}
          </g>
        </svg>

        {/* Sound toggle button */}
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? "Unmute game sounds" : "Mute game sounds"}
          title={muted ? "Sound off" : "Sound on"}
          className="absolute right-3 top-3 grid size-8 place-items-center rounded-full border border-white/15 bg-black/60 text-chalk/80 backdrop-blur-sm transition hover:border-white/35 hover:text-chalk"
        >
          {muted ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>

        {/* Keeper speech bubble */}
        <AnimatePresence mode="wait">
          {said && (
            <motion.div
              key={said}
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute left-4 top-3 max-w-[66%] rounded-2xl rounded-bl-sm bg-chalk px-3.5 py-1.5 text-[13px] font-semibold text-black shadow-[0_2px_0_rgba(0,0,0,.5)]"
            >
              <span className="mr-1.5 font-mono text-[10px] uppercase tracking-wider text-black/50">{k.short}</span>
              {said}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Outcome shout banner */}
        <AnimatePresence>
          {lastShot && phase === "react" && (
            <motion.p
              key={`s${lastShot.n}`}
              className={`display pointer-events-none absolute inset-x-0 top-[70%] text-center text-5xl font-black italic sm:text-6xl ${
                lastShot.outcome.result === "goal" ? "text-chalk" : "text-heat"
              }`}
              initial={{ scale: 0.55, opacity: 0 }}
              animate={{ scale: 1, opacity: [0, 1, 1, 0] }}
              transition={{ duration: 1.25, times: [0, 0.14, 0.72, 1] }}
            >
              {shoutFor(lastShot.outcome)}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

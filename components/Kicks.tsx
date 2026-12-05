"use client";
import { useEffect, useId, useRef, useState } from "react";

export type KicksMood =
  | "idle"
  | "juggling"
  | "goal"
  | "red_card"
  | "yellow_card"
  | "offside"
  | "var"
  | "listening"
  | "talking";

type XY = [number, number];
type GloveKind = "fist" | "open" | "point" | "wag" | "hold" | "cup" | "finger";
type PropKind = "red" | "yellow" | "flag";
type EyeKind = "normal" | "happy" | "squint" | "angry" | "wide";
type BrowKind = "normal" | "up" | "angry" | "stern" | "squint";
type MouthKind = "grin" | "laugh" | "talk" | "whistle" | "frown" | "line" | "crooked" | "smile";

export interface CelFrame {
  label: string;
  body: { x: number; y: number; sx: number; sy: number; rot: number };
  /** Target ankle positions + shoe rotation (deg, + = heel up / toe down, - = toe up). */
  backLeg: { foot: XY; rot: number; kneePull?: number };
  frontLeg: { foot: XY; rot: number; kneePull?: number };
  /** Target wrist positions + glove orientation & shape; elbows solved smoothly via 2-bone rubber-hose IK. */
  backArm: { hand: XY; rot: number; glove: GloveKind; elbowSide?: number; alignToArm?: boolean; inFront?: boolean };
  frontArm: {
    hand: XY;
    rot: number;
    glove: GloveKind;
    elbowSide?: number;
    alignToArm?: boolean;
    prop?: PropKind;
    propRot?: number;
  };
  face: {
    eyes: EyeKind;
    lookX: number;
    lookY?: number;
    brows: BrowKind;
    browLift?: number;
    mouth: MouthKind;
    mouthOpen?: number;
    mouthWide?: number;
  };
  fx?: {
    varProgress?: number;
    varOpacity?: number;
    sparkles?: number;
    soundWaves?: number;
    whistlePulse?: number;
    juggleBall?: { x: number; y: number; rot: number; sx: number; sy: number; tap: number };
  };
}

interface KicksPose extends Omit<CelFrame, "label"> {
  blink: number; // 0 = open, 1 = fully closed
  flagPhase: number; // continuous cloth wave phase
  time: number;
}

const INK = "#0f1c24";
const PANEL = "#142630";
const CHALK = "#f1efe9";
const SHADE = "#d8d3c6";
const SHOE = "#75aadb";
const SHOE_DARK = "#4c7ea8";
const HEAT = "#ff6b3d";
const RED = "#ff3b30";
const YELLOW = "#ffd43b";

const GROUND_Y = 183;
const LEG_LEN = 44;
const ARM_LEN = 40;

/* ============================================================================
   CONTINUOUS PARAMETRIC IDLE GAIT (180°-out-of-phase 1930s rubber-hose jog!)
   Evaluated cleanly at any phase ∈ [0, 1) — zero teleporting, silky elliptical arcs.
   ============================================================================ */
function sampleIdleLeg(phi: number, centerX: number): { foot: XY; rot: number; kneePull: number } {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  // Stance (s >= 0): foot glides smoothly rightward along ground pushing Kicks left.
  // Swing  (s <  0): foot lifts cleanly in a smooth arc forward-left, knee driving ahead!
  const footX = centerX - 22 * c;
  const lift = s < 0 ? Math.pow(-s, 0.82) * 23 : 0;
  const footY = GROUND_Y - lift;

  let rot: number;
  if (s >= 0) {
    // Contact (c=1): slight heel-first (-9°) -> flat plant (0°) -> toe push-off (c=-1: +28°)
    const heelStrike = Math.max(0, c);
    const toePush = Math.max(0, -c);
    rot = -9 * heelStrike * heelStrike + 28 * Math.pow(toePush, 1.35);
  } else {
    // Swing: relaxed ankle trailing behind driving shin (+28° -> +14° at peak -> -9° preparing to plant)
    const u = (c + 1) * 0.5; // 0 at back push-off -> 1 at front strike
    rot = 28 * (1 - u) * (1 - u) + 12 * 2 * u * (1 - u) - 9 * u * u;
  }

  return { foot: [footX, footY], rot, kneePull: s < 0 ? 1.08 : 0.96 };
}

function sampleIdlePose(phase: number): CelFrame {
  const th = phase * Math.PI * 2;
  // Double-beat classic 1930s rubber-hose bounce (two joyful dips per full 2-step stride)
  const bounce = Math.sin(2 * th + 0.35);
  const squashPhase = Math.sin(2 * th + 0.05); // trails position slightly for authentic weight!
  const sy = 1 - 0.052 * squashPhase;
  const sx = 1 / Math.sqrt(sy);

  const bodyX = 110 + 2.2 * Math.sin(th);
  const bodyY = 97.5 + 5.2 * bounce;
  const bodyRot = -3.2 + 2.8 * Math.sin(th - 0.35);

  // Opposite-phase legs: front leg at th, back leg at th + π
  const frontLeg = sampleIdleLeg(th, 114);
  const backLeg = sampleIdleLeg(th + Math.PI, 102);

  // Joyful counter-phase rubber-hose arm swing with 0.32 rad overlapping follow-through!
  const armTh = th - 0.32;
  const backArmHand: XY = [
    48 - 13 * Math.cos(armTh),
    115 + 10 * Math.sin(armTh) - 3 * Math.cos(2 * armTh),
  ];
  const frontArmHand: XY = [
    162 + 14 * Math.cos(armTh),
    118 - 10 * Math.sin(armTh) - 3 * Math.cos(2 * armTh),
  ];

  const labels = ["Strike 1", "Plant 1", "Push 1", "Lift 1", "Strike 2", "Plant 2", "Push 2", "Lift 2"];
  const idx = Math.floor(((phase % 1) + 1) % 1 * 8) % 8;

  return {
    label: labels[idx],
    body: { x: bodyX, y: bodyY, sx, sy, rot: bodyRot },
    backLeg,
    frontLeg,
    backArm: {
      hand: backArmHand,
      rot: 12 + 18 * Math.cos(armTh - 0.28),
      glove: "fist",
      elbowSide: -1,
    },
    frontArm: {
      hand: frontArmHand,
      rot: -10 - 18 * Math.cos(armTh - 0.28),
      glove: "fist",
      elbowSide: 1,
    },
    face: {
      eyes: "normal",
      lookX: -1.4 + 1.1 * Math.sin(th - 0.2),
      lookY: -0.9 * Math.sin(2 * th - 0.45),
      brows: "normal",
      browLift: 1.5 * Math.sin(2 * th - 0.55),
      mouth: "grin",
      mouthOpen: 0.45 + 0.08 * Math.max(0, -bounce),
      mouthWide: 1.0,
    },
  };
}

/** Pre-sampled 8 key poses for the ScoutsLab cel filmstrip of Idle. */
const IDLE_KEYFRAMES: CelFrame[] = Array.from({ length: 8 }, (_, i) => sampleIdlePose(i / 8));

/* ============================================================================
   CONTINUOUS PARAMETRIC JUGGLING (Keepy-uppies with alternating boots!)
   True parabolic gravity arc, squash-and-stretch on boot impact, eyes tracking
   the ball up and down, grounded weight transfer on the standing leg.
   ============================================================================ */
function sampleJuggleLeg(localPhase: number, restX: number, kickX: number, kickY: number): { foot: XY; rot: number; kneePull: number } {
  // Smooth periodic bell centered at t = 0.03 (contact at t = 0, slight follow-through after)
  const d = ((localPhase - 0.03 + 1.5) % 1) - 0.5;
  const w = Math.abs(d) < 0.28 ? 0.5 * (1 + Math.cos((d / 0.28) * Math.PI)) : 0;
  // Crisp upward flick right at contact
  const flick = Math.exp(-Math.pow(d / 0.09, 2));
  const lift = clamp(w + flick * 0.12, 0, 1.06);

  return {
    foot: [
      lerp(restX, kickX, Math.pow(w, 0.85)),
      Math.min(GROUND_Y, lerp(GROUND_Y, kickY, lift)),
    ],
    rot: lerp(0, 18, w) + flick * 4,
    kneePull: lerp(0.95, 1.18, w),
  };
}

function sampleJugglingPose(phase: number): CelFrame {
  const p = ((phase % 1) + 1) % 1;
  const half = p < 0.5 ? 0 : 1; // 0 = front foot popped it, 1 = back foot popped it
  const u = (p * 2) % 1; // [0, 1) within this bounce; 0 = impact, 0.5 = apex
  const th = p * Math.PI * 2;
  const beat = p * Math.PI * 4;

  // Parabolic gravity arc alternating cleanly between front boot (68, 141) and back boot (56, 142)
  const fromX = half === 0 ? 68 : 56;
  const toX = half === 0 ? 56 : 68;
  const fromY = half === 0 ? 141 : 142;
  const toY = half === 0 ? 142 : 141;
  const arc = 4 * u * (1 - u); // 0 at impact, 1 at apex
  const ballX = lerp(fromX, toX, u);
  const ballY = lerp(fromY, toY, u) - 66 * arc;

  // Rubbery squash right on boot contact + subtle vertical stretch on launch
  const nearImpact = Math.min(u, 1 - u);
  const impact = Math.exp(-Math.pow(nearImpact / 0.085, 2));
  const launch = Math.exp(-Math.pow((u - 0.16) / 0.11, 2)) * 0.075;
  const ballSy = clamp(1 - 0.17 * impact + launch, 0.82, 1.1);
  const ballSx = 1 / Math.sqrt(ballSy);
  const ballRot = p * 360;
  const tap = u < 0.2 ? Math.pow(1 - u / 0.2, 1.6) : 0;

  // Grounded athletic hop & subtle lean-back as Kicks pops each touch
  const sy = 1 - 0.042 * Math.sin(beat - 0.75);
  const sx = 1 / Math.sqrt(sy);
  const bodyX = 124 + 2.4 * Math.sin(th);
  const bodyY = 99.5 + 3.6 * Math.sin(beat - 0.45);
  const bodyRot = 5.2 + 2.8 * Math.cos(beat - 0.25);

  const frontLeg = sampleJuggleLeg(p, 128, 91, 156);
  const backLeg = sampleJuggleLeg((p + 0.5) % 1, 113, 76, 157);

  // Outstretched counterbalance arms pumping gently with the rhythm
  const backArmHand: XY = [
    66 + 4.5 * Math.sin(th),
    114 + 6.5 * Math.cos(beat - 0.4),
  ];
  const frontArmHand: XY = [
    182 + 5.5 * Math.sin(beat - 0.35),
    102 - 8.5 * Math.cos(beat - 0.35),
  ];

  const labels = ["Right Tap", "Rise", "Apex", "Drop", "Left Tap", "Rise", "Apex", "Drop"];
  const idx = Math.floor(p * 8) % 8;

  return {
    label: labels[idx],
    body: { x: bodyX, y: bodyY, sx, sy, rot: bodyRot },
    backLeg,
    frontLeg,
    backArm: {
      hand: backArmHand,
      rot: -18 - 10 * Math.cos(beat - 0.4),
      glove: "open",
      elbowSide: -1,
      alignToArm: true,
    },
    frontArm: {
      hand: frontArmHand,
      rot: 14 + 12 * Math.cos(beat - 0.35),
      glove: "open",
      elbowSide: 1,
      alignToArm: true,
    },
    face: {
      eyes: "normal",
      lookX: -3.6 - 0.6 * (1 - arc),
      lookY: 2.8 - 6.2 * arc,
      brows: "normal",
      browLift: 1.8 * arc,
      mouth: "grin",
      mouthOpen: 0.42 + 0.14 * arc,
      mouthWide: 1.0,
    },
    fx: {
      juggleBall: { x: ballX, y: ballY, rot: ballRot, sx: ballSx, sy: ballSy, tap },
    },
  };
}

/** Pre-sampled 8 key poses for the cel filmstrip of Juggling. */
const JUGGLING_KEYFRAMES: CelFrame[] = Array.from({ length: 8 }, (_, i) => sampleJugglingPose(i / 8));

/* ============================================================================
   ALL MOOD KEYFRAME SEQUENCES
   Every sequence loops seamlessly with C¹ continuity (no hard cut-back snaps!),
   grounded weight transfer (never frozen statue legs!), and natural proportions.
   ============================================================================ */
export const KICKS_CELS: Record<KicksMood, { fps: number; duration: number; frames: CelFrame[] }> = {
  /* 1. IDLE — 8-keyframe continuous rubber-hose jog (evaluated parametrically!) */
  idle: {
    fps: 12,
    duration: 0.88,
    frames: IDLE_KEYFRAMES,
  },

  /* 1b. JUGGLING — Alternating keepy-uppies with parabolic ball physics! */
  juggling: {
    fps: 12,
    duration: 1.04,
    frames: JUGGLING_KEYFRAMES,
  },

  /* 2. GOAL — Parabolic crouch → explosive leap → mid-air kick & fist pump → cushioned land */
  goal: {
    fps: 12,
    duration: 1.12,
    frames: [
      {
        label: "Crouch",
        body: { x: 110, y: 112, sx: 1.08, sy: 0.87, rot: -4 },
        backLeg: { foot: [91, 183], rot: 0, kneePull: 1.12 },
        frontLeg: { foot: [129, 183], rot: 0, kneePull: 1.12 },
        backArm: { hand: [52, 134], rot: 14, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [164, 134], rot: -14, glove: "fist", elbowSide: 1, alignToArm: true },
        face: { eyes: "wide", lookX: 0, lookY: 1.5, brows: "up", browLift: -1, mouth: "grin", mouthOpen: 0.55, mouthWide: 1.05 },
        fx: { sparkles: 0.1 },
      },
      {
        label: "Launch",
        body: { x: 110, y: 86, sx: 0.94, sy: 1.1, rot: 2 },
        backLeg: { foot: [94, 174], rot: 24, kneePull: 0.9 },
        frontLeg: { foot: [127, 173], rot: 26, kneePull: 0.9 },
        backArm: { hand: [48, 76], rot: -18, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [168, 76], rot: 18, glove: "fist", elbowSide: 1, alignToArm: true },
        face: { eyes: "happy", lookX: 0, lookY: -2, brows: "up", browLift: 2.5, mouth: "laugh", mouthOpen: 0.9, mouthWide: 1.1 },
        fx: { sparkles: 0.65 },
      },
      {
        label: "Soar!",
        body: { x: 110, y: 66, sx: 0.97, sy: 1.05, rot: -5 },
        backLeg: { foot: [84, 144], rot: 28, kneePull: 1.1 },
        frontLeg: { foot: [138, 139], rot: 36, kneePull: 1.08 },
        backArm: { hand: [48, 38], rot: -10, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [168, 38], rot: 10, glove: "fist", elbowSide: 1, alignToArm: true },
        face: { eyes: "happy", lookX: -1, lookY: -2.5, brows: "up", browLift: 3.2, mouth: "laugh", mouthOpen: 1.0, mouthWide: 1.15 },
        fx: { sparkles: 1.0 },
      },
      {
        label: "Peak!",
        body: { x: 110, y: 61, sx: 1.01, sy: 0.99, rot: 4 },
        backLeg: { foot: [78, 136], rot: 34, kneePull: 1.12 },
        frontLeg: { foot: [142, 133], rot: 42, kneePull: 1.12 },
        backArm: { hand: [42, 30], rot: -16, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [174, 30], rot: 16, glove: "fist", elbowSide: 1, alignToArm: true },
        face: { eyes: "happy", lookX: 1, lookY: -2.2, brows: "up", browLift: 3.4, mouth: "laugh", mouthOpen: 1.0, mouthWide: 1.18 },
        fx: { sparkles: 1.0 },
      },
      {
        label: "Kick",
        body: { x: 110, y: 65, sx: 1.0, sy: 1.0, rot: -4 },
        backLeg: { foot: [86, 142], rot: 22, kneePull: 1.08 },
        frontLeg: { foot: [134, 140], rot: 30, kneePull: 1.08 },
        backArm: { hand: [52, 36], rot: -6, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [166, 36], rot: 6, glove: "fist", elbowSide: 1, alignToArm: true },
        face: { eyes: "happy", lookX: 0, lookY: -1.5, brows: "up", browLift: 2.8, mouth: "laugh", mouthOpen: 0.95, mouthWide: 1.12 },
        fx: { sparkles: 0.85 },
      },
      {
        label: "Drop",
        body: { x: 110, y: 86, sx: 0.95, sy: 1.08, rot: 1 },
        backLeg: { foot: [92, 173], rot: 12, kneePull: 0.92 },
        frontLeg: { foot: [128, 173], rot: 14, kneePull: 0.92 },
        backArm: { hand: [42, 66], rot: -26, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [174, 66], rot: 26, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "happy", lookX: 0, lookY: 1, brows: "up", browLift: 2.2, mouth: "laugh", mouthOpen: 0.85, mouthWide: 1.05 },
        fx: { sparkles: 0.4 },
      },
      {
        label: "Land",
        body: { x: 110, y: 110, sx: 1.08, sy: 0.88, rot: -1 },
        backLeg: { foot: [90, 183], rot: 0, kneePull: 1.12 },
        frontLeg: { foot: [130, 183], rot: 0, kneePull: 1.12 },
        backArm: { hand: [48, 102], rot: -18, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [168, 102], rot: 18, glove: "fist", elbowSide: 1, alignToArm: true },
        face: { eyes: "happy", lookX: 0, lookY: 2.2, brows: "up", browLift: -1.2, mouth: "laugh", mouthOpen: 0.8, mouthWide: 1.08 },
        fx: { sparkles: 0.15 },
      },
      {
        label: "Cheer",
        body: { x: 110, y: 97, sx: 0.99, sy: 1.02, rot: 2 },
        backLeg: { foot: [92, 183], rot: 0, kneePull: 1.0 },
        frontLeg: { foot: [128, 183], rot: 0, kneePull: 1.0 },
        backArm: { hand: [52, 72], rot: -8, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [164, 72], rot: 8, glove: "fist", elbowSide: 1, alignToArm: true },
        face: { eyes: "happy", lookX: 0, lookY: -0.5, brows: "up", browLift: 1.6, mouth: "laugh", mouthOpen: 0.88, mouthWide: 1.1 },
        fx: { sparkles: 0.25 },
      },
    ],
  },

  /* 3. RED CARD — Glare → Pocket → Draw → Stomp → SEND OFF! → Hold → Smooth Reset */
  red_card: {
    fps: 12,
    duration: 2.25,
    frames: [
      {
        label: "Glare",
        body: { x: 108, y: 99, sx: 1.0, sy: 1.0, rot: -2 },
        backLeg: { foot: [91, 183], rot: 0 },
        frontLeg: { foot: [129, 183], rot: 0 },
        backArm: { hand: [62, 130], rot: 12, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [152, 130], rot: -8, glove: "fist", elbowSide: 1, alignToArm: true },
        face: { eyes: "angry", lookX: -2.2, lookY: 0, brows: "angry", browLift: 0, mouth: "whistle" },
        fx: { whistlePulse: 0.3 },
      },
      {
        label: "Pocket",
        body: { x: 105, y: 103, sx: 1.04, sy: 0.96, rot: -7 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [129, 181], rot: 8 },
        backArm: { hand: [56, 122], rot: 14, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [135, 138], rot: 36, glove: "hold", elbowSide: 1 },
        face: { eyes: "angry", lookX: -3, lookY: 0.5, brows: "angry", browLift: -0.8, mouth: "whistle" },
        fx: { whistlePulse: 0.45 },
      },
      {
        label: "Draw!",
        body: { x: 108, y: 99, sx: 1.0, sy: 1.0, rot: -2 },
        backLeg: { foot: [84, 170], rot: -12, kneePull: 1.08 },
        frontLeg: { foot: [131, 183], rot: 0 },
        backArm: { hand: [52, 106], rot: 6, glove: "point", elbowSide: -1 },
        frontArm: { hand: [164, 112], rot: 32, glove: "hold", elbowSide: 1, prop: "red", propRot: 18 },
        face: { eyes: "angry", lookX: -3.2, lookY: -0.5, brows: "angry", browLift: 0.5, mouth: "whistle" },
        fx: { whistlePulse: 0.6 },
      },
      {
        label: "Stomp!",
        body: { x: 112, y: 103, sx: 1.05, sy: 0.95, rot: 2 },
        backLeg: { foot: [82, 183], rot: 0, kneePull: 1.08 },
        frontLeg: { foot: [136, 183], rot: 0, kneePull: 1.05 },
        backArm: { hand: [34, 98], rot: -2, glove: "point", elbowSide: -1 },
        frontArm: { hand: [168, 76], rot: 12, glove: "hold", elbowSide: 1, prop: "red", propRot: 8 },
        face: { eyes: "angry", lookX: -3.4, lookY: 0.4, brows: "angry", browLift: -0.6, mouth: "whistle" },
        fx: { whistlePulse: 1.0 },
      },
      {
        label: "SEND OFF!",
        body: { x: 114, y: 91, sx: 0.96, sy: 1.06, rot: 5 },
        backLeg: { foot: [82, 183], rot: 0 },
        frontLeg: { foot: [137, 183], rot: 0 },
        backArm: { hand: [28, 92], rot: -4, glove: "point", elbowSide: -1 },
        frontArm: { hand: [162, 50], rot: -6, glove: "hold", elbowSide: 1, prop: "red", propRot: -4 },
        face: { eyes: "angry", lookX: -3.5, lookY: -0.8, brows: "angry", browLift: 1.2, mouth: "whistle" },
        fx: { whistlePulse: 1.0 },
      },
      {
        label: "Hold 1",
        body: { x: 113, y: 95, sx: 0.99, sy: 1.01, rot: 4 },
        backLeg: { foot: [82, 183], rot: 0 },
        frontLeg: { foot: [137, 183], rot: 0 },
        backArm: { hand: [30, 95], rot: -1, glove: "point", elbowSide: -1 },
        frontArm: { hand: [163, 55], rot: -2, glove: "hold", elbowSide: 1, prop: "red", propRot: -1 },
        face: { eyes: "angry", lookX: -3.2, lookY: 0, brows: "angry", browLift: 0.3, mouth: "whistle" },
        fx: { whistlePulse: 0.7 },
      },
      {
        label: "Hold 2",
        body: { x: 113, y: 97, sx: 1.01, sy: 0.99, rot: 3.5 },
        backLeg: { foot: [83, 183], rot: 0 },
        frontLeg: { foot: [136, 183], rot: 0 },
        backArm: { hand: [32, 96], rot: 0, glove: "point", elbowSide: -1 },
        frontArm: { hand: [163, 56], rot: -1, glove: "hold", elbowSide: 1, prop: "red", propRot: 0 },
        face: { eyes: "angry", lookX: -3.0, lookY: 0.2, brows: "angry", browLift: 0, mouth: "whistle" },
        fx: { whistlePulse: 0.5 },
      },
      {
        label: "Lower",
        body: { x: 110, y: 100, sx: 1.01, sy: 0.99, rot: 0 },
        backLeg: { foot: [88, 183], rot: 0 },
        frontLeg: { foot: [132, 183], rot: 0 },
        backArm: { hand: [52, 118], rot: 10, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [162, 104], rot: 22, glove: "hold", elbowSide: 1, prop: "red", propRot: 14 },
        face: { eyes: "angry", lookX: -2.4, lookY: 0.4, brows: "angry", browLift: -0.4, mouth: "whistle" },
        fx: { whistlePulse: 0.25 },
      },
    ],
  },

  /* 4. YELLOW CARD — Reach → Draw → Book! → Rhythmic Finger Wag + Foot Tap → Smooth Lower */
  yellow_card: {
    fps: 12,
    duration: 2.15,
    frames: [
      {
        label: "Reach",
        body: { x: 108, y: 101, sx: 1.03, sy: 0.97, rot: -5 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [130, 183], rot: 0 },
        backArm: { hand: [54, 112], rot: -6, glove: "wag", elbowSide: -1 },
        frontArm: { hand: [144, 134], rot: 34, glove: "hold", elbowSide: 1 },
        face: { eyes: "squint", lookX: -2, lookY: 0.5, brows: "stern", browLift: -0.4, mouth: "frown" },
      },
      {
        label: "Pull",
        body: { x: 110, y: 98, sx: 1.0, sy: 1.0, rot: 0 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [131, 183], rot: -6 },
        backArm: { hand: [48, 86], rot: -10, glove: "wag", elbowSide: -1 },
        frontArm: { hand: [167, 82], rot: 14, glove: "hold", elbowSide: 1, prop: "yellow", propRot: 10 },
        face: { eyes: "normal", lookX: -2.2, lookY: -0.3, brows: "stern", browLift: 0.4, mouth: "frown" },
      },
      {
        label: "Book!",
        body: { x: 111, y: 94, sx: 0.97, sy: 1.03, rot: 3 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [132, 182], rot: -15 },
        backArm: { hand: [40, 78], rot: -20, glove: "wag", elbowSide: -1 },
        frontArm: { hand: [162, 54], rot: -4, glove: "hold", elbowSide: 1, prop: "yellow", propRot: -3 },
        face: { eyes: "normal", lookX: -2.5, lookY: -0.6, brows: "stern", browLift: 0.8, mouth: "frown" },
      },
      {
        label: "Wag R",
        body: { x: 112, y: 97, sx: 1.01, sy: 0.99, rot: 3.5 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [132, 183], rot: 0 },
        backArm: { hand: [54, 79], rot: 18, glove: "wag", elbowSide: -1 },
        frontArm: { hand: [163, 57], rot: -1, glove: "hold", elbowSide: 1, prop: "yellow", propRot: 0 },
        face: { eyes: "normal", lookX: -2.2, lookY: 0, brows: "stern", browLift: 0, mouth: "frown" },
      },
      {
        label: "Wag L",
        body: { x: 110, y: 95, sx: 0.99, sy: 1.01, rot: 0.5 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [132, 182], rot: -15 },
        backArm: { hand: [38, 78], rot: -20, glove: "wag", elbowSide: -1 },
        frontArm: { hand: [162, 56], rot: -3, glove: "hold", elbowSide: 1, prop: "yellow", propRot: -2 },
        face: { eyes: "normal", lookX: -2.6, lookY: -0.4, brows: "stern", browLift: 0.6, mouth: "frown" },
      },
      {
        label: "Wag R2",
        body: { x: 112, y: 97, sx: 1.01, sy: 0.99, rot: 3.5 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [132, 183], rot: 0 },
        backArm: { hand: [54, 79], rot: 18, glove: "wag", elbowSide: -1 },
        frontArm: { hand: [163, 57], rot: -1, glove: "hold", elbowSide: 1, prop: "yellow", propRot: 0 },
        face: { eyes: "normal", lookX: -2.2, lookY: 0, brows: "stern", browLift: 0, mouth: "frown" },
      },
      {
        label: "Warn",
        body: { x: 111, y: 96, sx: 1.0, sy: 1.0, rot: 2 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [132, 183], rot: -4 },
        backArm: { hand: [46, 80], rot: -6, glove: "wag", elbowSide: -1 },
        frontArm: { hand: [163, 58], rot: -2, glove: "hold", elbowSide: 1, prop: "yellow", propRot: -1 },
        face: { eyes: "squint", lookX: -2.5, lookY: 0.2, brows: "stern", browLift: -0.2, mouth: "frown" },
      },
      {
        label: "Lower",
        body: { x: 109, y: 100, sx: 1.02, sy: 0.98, rot: -2 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [131, 183], rot: 0 },
        backArm: { hand: [52, 102], rot: -4, glove: "wag", elbowSide: -1 },
        frontArm: { hand: [160, 102], rot: 20, glove: "hold", elbowSide: 1, prop: "yellow", propRot: 14 },
        face: { eyes: "squint", lookX: -2.2, lookY: 0.4, brows: "stern", browLift: -0.4, mouth: "frown" },
      },
    ],
  },

  /* 5. OFFSIDE — Linesman Track → Watch → Spot! → Snap Checkered Flag + Continuous Cloth Wave → Lower */
  offside: {
    fps: 12,
    duration: 2.25,
    frames: [
      {
        label: "Track",
        body: { x: 106, y: 105, sx: 1.04, sy: 0.96, rot: -6 },
        backLeg: { foot: [86, 183], rot: 0, kneePull: 1.08 },
        frontLeg: { foot: [130, 183], rot: 0, kneePull: 1.08 },
        backArm: { hand: [54, 128], rot: 12, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [158, 134], rot: 20, glove: "hold", elbowSide: 1, prop: "flag", propRot: 112 },
        face: { eyes: "squint", lookX: -3.6, lookY: 0.4, brows: "squint", browLift: -0.4, mouth: "line" },
      },
      {
        label: "Watch",
        body: { x: 104, y: 108, sx: 1.06, sy: 0.94, rot: -8 },
        backLeg: { foot: [84, 183], rot: 0, kneePull: 1.12 },
        frontLeg: { foot: [131, 183], rot: 4, kneePull: 1.12 },
        backArm: { hand: [50, 125], rot: 16, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [160, 136], rot: 24, glove: "hold", elbowSide: 1, prop: "flag", propRot: 118 },
        face: { eyes: "squint", lookX: -4.4, lookY: 0.6, brows: "squint", browLift: -0.8, mouth: "line" },
      },
      {
        label: "Spot!",
        body: { x: 108, y: 102, sx: 1.02, sy: 0.98, rot: -2 },
        backLeg: { foot: [86, 183], rot: 0, kneePull: 1.04 },
        frontLeg: { foot: [133, 183], rot: 0, kneePull: 1.04 },
        backArm: { hand: [42, 106], rot: 4, glove: "point", elbowSide: -1 },
        frontArm: { hand: [168, 94], rot: 12, glove: "hold", elbowSide: 1, prop: "flag", propRot: 48 },
        face: { eyes: "wide", lookX: -4.0, lookY: -0.8, brows: "up", browLift: 2.2, mouth: "line" },
      },
      {
        label: "Raise",
        body: { x: 111, y: 94, sx: 0.97, sy: 1.04, rot: 2 },
        backLeg: { foot: [86, 183], rot: 0 },
        frontLeg: { foot: [134, 183], rot: 0 },
        backArm: { hand: [30, 98], rot: 0, glove: "point", elbowSide: -1 },
        frontArm: { hand: [164, 62], rot: 4, glove: "hold", elbowSide: 1, prop: "flag", propRot: 12 },
        face: { eyes: "squint", lookX: -3.8, lookY: -0.4, brows: "squint", browLift: 0.8, mouth: "line" },
      },
      {
        label: "FLAG UP!",
        body: { x: 112, y: 90, sx: 0.95, sy: 1.06, rot: 3.5 },
        backLeg: { foot: [86, 183], rot: 0 },
        frontLeg: { foot: [135, 183], rot: 0 },
        backArm: { hand: [26, 95], rot: -2, glove: "point", elbowSide: -1 },
        frontArm: { hand: [160, 48], rot: -2, glove: "hold", elbowSide: 1, prop: "flag", propRot: -4 },
        face: { eyes: "squint", lookX: -3.8, lookY: -0.6, brows: "squint", browLift: 1.0, mouth: "line" },
      },
      {
        label: "Hold 1",
        body: { x: 111, y: 95, sx: 1.0, sy: 1.0, rot: 2 },
        backLeg: { foot: [86, 183], rot: 0 },
        frontLeg: { foot: [135, 183], rot: 0 },
        backArm: { hand: [28, 97], rot: 0, glove: "point", elbowSide: -1 },
        frontArm: { hand: [161, 52], rot: 0, glove: "hold", elbowSide: 1, prop: "flag", propRot: 0 },
        face: { eyes: "squint", lookX: -3.8, lookY: 0, brows: "squint", browLift: 0.2, mouth: "line" },
      },
      {
        label: "Hold 2",
        body: { x: 111, y: 97, sx: 1.01, sy: 0.99, rot: 1.5 },
        backLeg: { foot: [86, 183], rot: 0 },
        frontLeg: { foot: [135, 183], rot: 0 },
        backArm: { hand: [29, 98], rot: 0, glove: "point", elbowSide: -1 },
        frontArm: { hand: [161, 53], rot: 0, glove: "hold", elbowSide: 1, prop: "flag", propRot: 2 },
        face: { eyes: "squint", lookX: -3.8, lookY: 0.2, brows: "squint", browLift: 0, mouth: "line" },
      },
      {
        label: "Lower",
        body: { x: 108, y: 101, sx: 1.02, sy: 0.98, rot: -2 },
        backLeg: { foot: [86, 183], rot: 0 },
        frontLeg: { foot: [132, 183], rot: 0 },
        backArm: { hand: [48, 118], rot: 8, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [164, 102], rot: 16, glove: "hold", elbowSide: 1, prop: "flag", propRot: 68 },
        face: { eyes: "squint", lookX: -3.6, lookY: 0.4, brows: "squint", browLift: -0.3, mouth: "line" },
      },
    ],
  },

  /* 6. VAR — Draws TV Screen Rectangle with Both Fingers in Front (eyes peeking over top!) + Glowing AR Trace */
  var: {
    fps: 12,
    duration: 2.4,
    frames: [
      {
        label: "Top Mid",
        body: { x: 112, y: 95, sx: 1.0, sy: 1.0, rot: -1.5 },
        backLeg: { foot: [91, 183], rot: 0 },
        frontLeg: { foot: [130, 183], rot: 0 },
        backArm: { hand: [83, 102], rot: 8, glove: "finger", elbowSide: -1, inFront: true },
        frontArm: { hand: [109, 102], rot: -8, glove: "finger", elbowSide: 1 },
        face: { eyes: "squint", lookX: -1.2, lookY: 0.4, brows: "squint", browLift: 0.4, mouth: "crooked" },
        fx: { varProgress: 0.04, varOpacity: 0.85 },
      },
      {
        label: "Top Wide",
        body: { x: 112, y: 93, sx: 0.98, sy: 1.02, rot: 0 },
        backLeg: { foot: [90, 183], rot: 0 },
        frontLeg: { foot: [131, 183], rot: 0 },
        backArm: { hand: [56, 102], rot: -6, glove: "finger", elbowSide: -1, inFront: true },
        frontArm: { hand: [136, 102], rot: 6, glove: "finger", elbowSide: 1 },
        face: { eyes: "squint", lookX: -1.8, lookY: 0.2, brows: "squint", browLift: 0.6, mouth: "crooked" },
        fx: { varProgress: 0.34, varOpacity: 1.0 },
      },
      {
        label: "Sides",
        body: { x: 112, y: 98, sx: 1.02, sy: 0.98, rot: 0.5 },
        backLeg: { foot: [90, 183], rot: 0, kneePull: 1.06 },
        frontLeg: { foot: [131, 183], rot: 0, kneePull: 1.06 },
        backArm: { hand: [56, 134], rot: -2, glove: "finger", elbowSide: -1, inFront: true },
        frontArm: { hand: [136, 134], rot: 2, glove: "finger", elbowSide: 1 },
        face: { eyes: "squint", lookX: -1.0, lookY: 1.5, brows: "squint", browLift: -0.4, mouth: "crooked" },
        fx: { varProgress: 0.72, varOpacity: 1.0 },
      },
      {
        label: "Bot Close",
        body: { x: 112, y: 99, sx: 1.03, sy: 0.97, rot: 0 },
        backLeg: { foot: [90, 183], rot: 0, kneePull: 1.08 },
        frontLeg: { foot: [131, 183], rot: 0, kneePull: 1.08 },
        backArm: { hand: [83, 134], rot: 8, glove: "finger", elbowSide: -1, inFront: true },
        frontArm: { hand: [109, 134], rot: -8, glove: "finger", elbowSide: 1 },
        face: { eyes: "squint", lookX: -0.4, lookY: 1.6, brows: "squint", browLift: -0.6, mouth: "crooked" },
        fx: { varProgress: 1.0, varOpacity: 1.0 },
      },
      {
        label: "Peer L",
        body: { x: 108, y: 95, sx: 1.0, sy: 1.0, rot: -5.5 },
        backLeg: { foot: [89, 183], rot: 0, kneePull: 1.08 },
        frontLeg: { foot: [131, 183], rot: 4, kneePull: 0.96 },
        backArm: { hand: [58, 126], rot: 4, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [148, 124], rot: -4, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "squint", lookX: -3.2, lookY: 0.5, brows: "squint", browLift: 0.4, mouth: "crooked" },
        fx: { varProgress: 1.0, varOpacity: 0.9 },
      },
      {
        label: "Peer R",
        body: { x: 116, y: 95, sx: 1.0, sy: 1.0, rot: 4.5 },
        backLeg: { foot: [90, 183], rot: -4, kneePull: 0.96 },
        frontLeg: { foot: [132, 183], rot: 0, kneePull: 1.08 },
        backArm: { hand: [62, 124], rot: 0, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [152, 126], rot: -6, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "squint", lookX: 2.2, lookY: 0.5, brows: "squint", browLift: 0.4, mouth: "crooked" },
        fx: { varProgress: 1.0, varOpacity: 0.6 },
      },
      {
        label: "Hmm",
        body: { x: 112, y: 94, sx: 0.99, sy: 1.01, rot: -1 },
        backLeg: { foot: [91, 183], rot: 0 },
        frontLeg: { foot: [130, 183], rot: 0 },
        backArm: { hand: [64, 114], rot: -6, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [144, 114], rot: 6, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "squint", lookX: -0.8, lookY: 0, brows: "stern", browLift: 0.8, mouth: "crooked" },
        fx: { varProgress: 1.0, varOpacity: 0.2 },
      },
      {
        label: "Ready",
        body: { x: 112, y: 95, sx: 1.0, sy: 1.0, rot: -1 },
        backLeg: { foot: [91, 183], rot: 0 },
        frontLeg: { foot: [130, 183], rot: 0 },
        backArm: { hand: [78, 108], rot: 4, glove: "finger", elbowSide: -1, inFront: true },
        frontArm: { hand: [116, 108], rot: -4, glove: "finger", elbowSide: 1 },
        face: { eyes: "squint", lookX: -1.0, lookY: 0.2, brows: "squint", browLift: 0.2, mouth: "crooked" },
        fx: { varProgress: 0.0, varOpacity: 0.0 },
      },
    ],
  },

  /* 7. LISTENING — Warm Attentive Lean-In, Cupped Ear, Gentle Breathing & Encouraging Nod */
  listening: {
    fps: 12,
    duration: 2.3,
    frames: [
      {
        label: "Lean In",
        body: { x: 105, y: 99, sx: 1.0, sy: 1.0, rot: -6.5 },
        backLeg: { foot: [89, 183], rot: 0, kneePull: 1.04 },
        frontLeg: { foot: [130, 183], rot: 0 },
        backArm: { hand: [56, 128], rot: 8, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [149, 80], rot: -10, glove: "cup", elbowSide: 1 },
        face: { eyes: "wide", lookX: -2.4, lookY: -0.2, brows: "up", browLift: 0.6, mouth: "smile" },
        fx: { soundWaves: 0.55 },
      },
      {
        label: "Breathe",
        body: { x: 104, y: 96.5, sx: 0.99, sy: 1.015, rot: -8.5 },
        backLeg: { foot: [89, 183], rot: 0, kneePull: 1.0 },
        frontLeg: { foot: [130, 183], rot: 3 },
        backArm: { hand: [54, 126], rot: 10, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [147, 77], rot: -14, glove: "cup", elbowSide: 1 },
        face: { eyes: "wide", lookX: -2.8, lookY: -0.6, brows: "up", browLift: 1.2, mouth: "smile" },
        fx: { soundWaves: 1.0 },
      },
      {
        label: "Nod",
        body: { x: 106, y: 102, sx: 1.03, sy: 0.97, rot: -4.5 },
        backLeg: { foot: [89, 183], rot: 0, kneePull: 1.1 },
        frontLeg: { foot: [130, 183], rot: 0, kneePull: 1.06 },
        backArm: { hand: [58, 130], rot: 5, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [151, 83], rot: -6, glove: "cup", elbowSide: 1 },
        face: { eyes: "wide", lookX: -2.2, lookY: 0.8, brows: "up", browLift: -0.4, mouth: "smile" },
        fx: { soundWaves: 0.72 },
      },
      {
        label: "Aha",
        body: { x: 104.5, y: 97, sx: 0.99, sy: 1.01, rot: -8 },
        backLeg: { foot: [89, 183], rot: 0 },
        frontLeg: { foot: [130, 183], rot: 2 },
        backArm: { hand: [55, 126], rot: 9, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [147, 78], rot: -13, glove: "cup", elbowSide: 1 },
        face: { eyes: "wide", lookX: -2.7, lookY: -0.5, brows: "up", browLift: 1.4, mouth: "smile" },
        fx: { soundWaves: 0.95 },
      },
      {
        label: "Listen",
        body: { x: 105, y: 98.5, sx: 1.0, sy: 1.0, rot: -7 },
        backLeg: { foot: [89, 183], rot: 0 },
        frontLeg: { foot: [130, 183], rot: 0 },
        backArm: { hand: [56, 128], rot: 8, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [149, 80], rot: -10, glove: "cup", elbowSide: 1 },
        face: { eyes: "wide", lookX: -2.5, lookY: 0, brows: "up", browLift: 0.6, mouth: "smile" },
        fx: { soundWaves: 0.6 },
      },
      {
        label: "Settle",
        body: { x: 106, y: 100.5, sx: 1.015, sy: 0.985, rot: -5.5 },
        backLeg: { foot: [89, 183], rot: 0, kneePull: 1.06 },
        frontLeg: { foot: [130, 183], rot: 0, kneePull: 1.04 },
        backArm: { hand: [57, 129], rot: 6, glove: "fist", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [150, 82], rot: -8, glove: "cup", elbowSide: 1 },
        face: { eyes: "wide", lookX: -2.3, lookY: 0.3, brows: "up", browLift: 0.2, mouth: "smile" },
        fx: { soundWaves: 0.4 },
      },
    ],
  },

  /* 8. TALKING — Expressive Asymmetric Coaching Gestures + Smooth Organic Lip-Sync + Weight Shift */
  talking: {
    fps: 12,
    duration: 1.55,
    frames: [
      {
        label: "Say A",
        body: { x: 109, y: 97, sx: 0.99, sy: 1.01, rot: -2.5 },
        backLeg: { foot: [91, 183], rot: 0 },
        frontLeg: { foot: [129, 183], rot: 0 },
        backArm: { hand: [46, 90], rot: -10, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [164, 92], rot: 10, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "normal", lookX: -1.4, lookY: -0.4, brows: "up", browLift: 1.2, mouth: "talk", mouthOpen: 0.85, mouthWide: 1.02 },
      },
      {
        label: "Point L",
        body: { x: 108, y: 95, sx: 0.98, sy: 1.02, rot: -3.5 },
        backLeg: { foot: [91, 183], rot: 0 },
        frontLeg: { foot: [129, 182], rot: -6 },
        backArm: { hand: [38, 82], rot: -16, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [162, 102], rot: 4, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "normal", lookX: -2.0, lookY: -0.6, brows: "up", browLift: 1.6, mouth: "talk", mouthOpen: 0.65, mouthWide: 0.62 },
      },
      {
        label: "Beat",
        body: { x: 110, y: 101.5, sx: 1.03, sy: 0.97, rot: 0.5 },
        backLeg: { foot: [91, 183], rot: 0, kneePull: 1.08 },
        frontLeg: { foot: [129, 183], rot: 0, kneePull: 1.08 },
        backArm: { hand: [52, 108], rot: 4, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [158, 106], rot: -2, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "normal", lookX: -0.6, lookY: 0.5, brows: "normal", browLift: -0.4, mouth: "talk", mouthOpen: 0.42, mouthWide: 1.18 },
      },
      {
        label: "Explain",
        body: { x: 112, y: 96, sx: 0.99, sy: 1.01, rot: 3 },
        backLeg: { foot: [91, 182], rot: 5 },
        frontLeg: { foot: [130, 183], rot: 0 },
        backArm: { hand: [52, 102], rot: -2, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [170, 80], rot: 16, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "normal", lookX: 0.6, lookY: -0.6, brows: "up", browLift: 1.5, mouth: "talk", mouthOpen: 0.92, mouthWide: 1.05 },
      },
      {
        label: "Breath",
        body: { x: 110, y: 100.5, sx: 1.02, sy: 0.98, rot: 0 },
        backLeg: { foot: [91, 183], rot: 0, kneePull: 1.06 },
        frontLeg: { foot: [129, 183], rot: 0, kneePull: 1.06 },
        backArm: { hand: [54, 110], rot: 6, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [158, 108], rot: -4, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "normal", lookX: -0.4, lookY: 0.3, brows: "normal", browLift: -0.2, mouth: "talk", mouthOpen: 0.16, mouthWide: 1.05 },
      },
      {
        label: "Wide!",
        body: { x: 111, y: 94.5, sx: 0.98, sy: 1.025, rot: 2 },
        backLeg: { foot: [91, 183], rot: 0 },
        frontLeg: { foot: [130, 183], rot: -5 },
        backArm: { hand: [42, 84], rot: -14, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [170, 82], rot: 16, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "normal", lookX: 0.4, lookY: -0.8, brows: "up", browLift: 1.8, mouth: "talk", mouthOpen: 0.72, mouthWide: 0.66 },
      },
      {
        label: "Flow",
        body: { x: 110, y: 99.5, sx: 1.015, sy: 0.985, rot: -1 },
        backLeg: { foot: [91, 183], rot: 0, kneePull: 1.04 },
        frontLeg: { foot: [129, 183], rot: 0, kneePull: 1.04 },
        backArm: { hand: [50, 100], rot: -2, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [162, 98], rot: 6, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "normal", lookX: -0.8, lookY: 0.2, brows: "normal", browLift: 0.2, mouth: "talk", mouthOpen: 0.48, mouthWide: 1.15 },
      },
      {
        label: "Settle",
        body: { x: 109.5, y: 99, sx: 1.005, sy: 0.995, rot: -1.5 },
        backLeg: { foot: [91, 183], rot: 0 },
        frontLeg: { foot: [129, 183], rot: 0 },
        backArm: { hand: [50, 96], rot: -6, glove: "open", elbowSide: -1, alignToArm: true },
        frontArm: { hand: [162, 96], rot: 8, glove: "open", elbowSide: 1, alignToArm: true },
        face: { eyes: "normal", lookX: -1.1, lookY: 0, brows: "normal", browLift: 0.5, mouth: "talk", mouthOpen: 0.25, mouthWide: 1.0 },
      },
    ],
  },
};

/* ============================================================================
   PERIODIC CATMULL-ROM SPLINE INTERPOLATION + CROSS-MOOD POSE BLENDING
   ============================================================================ */
function catmull(p0: number, p1: number, p2: number, p3: number, u: number, tension = 0.45): number {
  const u2 = u * u;
  const u3 = u2 * u;
  const m1 = tension * (p2 - p0);
  const m2 = tension * (p3 - p1);
  return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function sampleSplineMood(mood: KicksMood, phase: number, timeSec: number, blink: number): KicksPose {
  const p = ((phase % 1) + 1) % 1;
  if (mood === "idle") {
    const cel = sampleIdlePose(p);
    return { ...cel, blink, flagPhase: timeSec * 7.5, time: timeSec };
  }
  if (mood === "juggling") {
    const cel = sampleJugglingPose(p);
    return { ...cel, blink, flagPhase: timeSec * 7.5, time: timeSec };
  }

  const frames = KICKS_CELS[mood].frames;
  const n = frames.length;
  const scaled = p * n;
  const i1 = Math.floor(scaled) % n;
  const u = scaled - Math.floor(scaled);
  const i0 = (i1 - 1 + n) % n;
  const i2 = (i1 + 1) % n;
  const i3 = (i1 + 2) % n;

  const f0 = frames[i0];
  const f1 = frames[i1];
  const f2 = frames[i2];
  const f3 = frames[i3];

  const c = (sel: (f: CelFrame) => number, t = 0.45) => catmull(sel(f0), sel(f1), sel(f2), sel(f3), u, t);

  // Clamp foot Y to floor so planted feet NEVER dip below the ground plane
  const backFootY = Math.min(GROUND_Y, c((f) => f.backLeg.foot[1]));
  const frontFootY = Math.min(GROUND_Y, c((f) => f.frontLeg.foot[1]));

  // Volume-preserving squash & stretch
  const sy = clamp(c((f) => f.body.sy), 0.82, 1.16);
  const sx = clamp(c((f) => f.body.sx), 0.88, 1.14);

  // For discrete props (card/flag appearing when drawn), switch cleanly at midpoint
  const activeFrame = u < 0.5 ? f1 : f2;

  // VAR progress is monotonic 0->1 then resets cleanly when opacity fades to 0
  const varP1 = f1.fx?.varProgress ?? 0;
  const varP2 = f2.fx?.varProgress ?? 0;
  const varProgress = varP2 < varP1 ? varP1 : lerp(varP1, varP2, u);

  return {
    body: {
      x: c((f) => f.body.x),
      y: c((f) => f.body.y),
      sx,
      sy,
      rot: c((f) => f.body.rot),
    },
    backLeg: {
      foot: [c((f) => f.backLeg.foot[0]), backFootY],
      rot: c((f) => f.backLeg.rot),
      kneePull: c((f) => f.backLeg.kneePull ?? 1),
    },
    frontLeg: {
      foot: [c((f) => f.frontLeg.foot[0]), frontFootY],
      rot: c((f) => f.frontLeg.rot),
      kneePull: c((f) => f.frontLeg.kneePull ?? 1),
    },
    backArm: {
      hand: [c((f) => f.backArm.hand[0]), c((f) => f.backArm.hand[1])],
      rot: c((f) => f.backArm.rot),
      glove: activeFrame.backArm.glove,
      elbowSide: activeFrame.backArm.elbowSide ?? -1,
      alignToArm: activeFrame.backArm.alignToArm,
      inFront: activeFrame.backArm.inFront,
    },
    frontArm: {
      hand: [c((f) => f.frontArm.hand[0]), c((f) => f.frontArm.hand[1])],
      rot: c((f) => f.frontArm.rot),
      glove: activeFrame.frontArm.glove,
      elbowSide: activeFrame.frontArm.elbowSide ?? 1,
      alignToArm: activeFrame.frontArm.alignToArm,
      prop: activeFrame.frontArm.prop,
      propRot: c((f) => f.frontArm.propRot ?? 0),
    },
    face: {
      eyes: activeFrame.face.eyes,
      lookX: c((f) => f.face.lookX),
      lookY: c((f) => f.face.lookY ?? 0),
      brows: activeFrame.face.brows,
      browLift: c((f) => f.face.browLift ?? 0),
      mouth: activeFrame.face.mouth,
      mouthOpen: clamp(c((f) => f.face.mouthOpen ?? 0.5), 0, 1.1),
      mouthWide: clamp(c((f) => f.face.mouthWide ?? 1.0), 0.55, 1.3),
    },
    fx: {
      varProgress,
      varOpacity: clamp(lerp(f1.fx?.varOpacity ?? 0, f2.fx?.varOpacity ?? 0, u), 0, 1),
      sparkles: clamp(lerp(f1.fx?.sparkles ?? 0, f2.fx?.sparkles ?? 0, u), 0, 1),
      soundWaves: clamp(lerp(f1.fx?.soundWaves ?? 0, f2.fx?.soundWaves ?? 0, u), 0, 1),
      whistlePulse: clamp(lerp(f1.fx?.whistlePulse ?? 0, f2.fx?.whistlePulse ?? 0, u), 0, 1),
    },
    blink,
    flagPhase: timeSec * 8.5,
    time: timeSec,
  };
}

function blendPoses(a: KicksPose, b: KicksPose, t: number): KicksPose {
  const e = 1 - Math.pow(1 - clamp(t, 0, 1), 3); // smooth cubic ease-out
  return {
    body: {
      x: lerp(a.body.x, b.body.x, e),
      y: lerp(a.body.y, b.body.y, e),
      sx: lerp(a.body.sx, b.body.sx, e),
      sy: lerp(a.body.sy, b.body.sy, e),
      rot: lerp(a.body.rot, b.body.rot, e),
    },
    backLeg: {
      foot: [lerp(a.backLeg.foot[0], b.backLeg.foot[0], e), Math.min(GROUND_Y, lerp(a.backLeg.foot[1], b.backLeg.foot[1], e))],
      rot: lerp(a.backLeg.rot, b.backLeg.rot, e),
      kneePull: lerp(a.backLeg.kneePull ?? 1, b.backLeg.kneePull ?? 1, e),
    },
    frontLeg: {
      foot: [lerp(a.frontLeg.foot[0], b.frontLeg.foot[0], e), Math.min(GROUND_Y, lerp(a.frontLeg.foot[1], b.frontLeg.foot[1], e))],
      rot: lerp(a.frontLeg.rot, b.frontLeg.rot, e),
      kneePull: lerp(a.frontLeg.kneePull ?? 1, b.frontLeg.kneePull ?? 1, e),
    },
    backArm: {
      hand: [lerp(a.backArm.hand[0], b.backArm.hand[0], e), lerp(a.backArm.hand[1], b.backArm.hand[1], e)],
      rot: lerp(a.backArm.rot, b.backArm.rot, e),
      glove: e < 0.4 ? a.backArm.glove : b.backArm.glove,
      elbowSide: b.backArm.elbowSide,
      alignToArm: b.backArm.alignToArm,
      inFront: e < 0.4 ? a.backArm.inFront : b.backArm.inFront,
    },
    frontArm: {
      hand: [lerp(a.frontArm.hand[0], b.frontArm.hand[0], e), lerp(a.frontArm.hand[1], b.frontArm.hand[1], e)],
      rot: lerp(a.frontArm.rot, b.frontArm.rot, e),
      glove: e < 0.4 ? a.frontArm.glove : b.frontArm.glove,
      elbowSide: b.frontArm.elbowSide,
      alignToArm: b.frontArm.alignToArm,
      prop: e < 0.35 ? a.frontArm.prop : b.frontArm.prop,
      propRot: lerp(a.frontArm.propRot ?? 0, b.frontArm.propRot ?? 0, e),
    },
    face: {
      eyes: e < 0.45 ? a.face.eyes : b.face.eyes,
      lookX: lerp(a.face.lookX, b.face.lookX, e),
      lookY: lerp(a.face.lookY ?? 0, b.face.lookY ?? 0, e),
      brows: e < 0.45 ? a.face.brows : b.face.brows,
      browLift: lerp(a.face.browLift ?? 0, b.face.browLift ?? 0, e),
      mouth: e < 0.45 ? a.face.mouth : b.face.mouth,
      mouthOpen: lerp(a.face.mouthOpen ?? 0.5, b.face.mouthOpen ?? 0.5, e),
      mouthWide: lerp(a.face.mouthWide ?? 1, b.face.mouthWide ?? 1, e),
    },
    fx: {
      varProgress: lerp(a.fx?.varProgress ?? 0, b.fx?.varProgress ?? 0, e),
      varOpacity: lerp(a.fx?.varOpacity ?? 0, b.fx?.varOpacity ?? 0, e),
      sparkles: lerp(a.fx?.sparkles ?? 0, b.fx?.sparkles ?? 0, e),
      soundWaves: lerp(a.fx?.soundWaves ?? 0, b.fx?.soundWaves ?? 0, e),
      whistlePulse: lerp(a.fx?.whistlePulse ?? 0, b.fx?.whistlePulse ?? 0, e),
      juggleBall: e < 0.35 ? a.fx?.juggleBall : b.fx?.juggleBall,
    },
    blink: b.blink,
    flagPhase: b.flagPhase,
    time: b.time,
  };
}

/** Organic natural blink curve: crisp 135ms blink every ~3.7s (never robotic!). */
function computeBlink(elapsedSec: number): number {
  const period = 3.75;
  const local = elapsedSec % period;
  const blinkStart = period - 0.14;
  if (local < blinkStart) return 0;
  const u = (local - blinkStart) / 0.14; // 0..1
  return Math.sin(u * Math.PI);
}

/* ============================================================================
   2-BONE CONSTANT-ARC-LENGTH RUBBER-HOSE LIMB SOLVER
   Guarantees limbs NEVER stretch grotesquely, NEVER kink backwards, and always
   produce the exact wrist/ankle tangent angle for seamless gloves & sneakers.
   ============================================================================ */
interface SolvedHose {
  from: XY;
  ctrl: XY;
  to: XY;
  endAngleDeg: number;
}

function solveRubberHose(
  from: XY,
  target: XY,
  restLen: number,
  bendSign: number, // +1 = bend toward (-dy, dx), -1 = bend toward (dy, -dx)
  bowScale = 1.0,
  lockEnd = false
): SolvedHose {
  const rawDx = target[0] - from[0];
  const rawDy = target[1] - from[1];
  const rawD = Math.hypot(rawDx, rawDy) || 0.001;
  const ux = rawDx / rawD;
  const uy = rawDy / rawD;

  // Soft elastic clamp so limbs can stretch organically by at most ~7% at full reach
  let d = rawD;
  if (!lockEnd && rawD > restLen) {
    const maxLen = restLen * 1.08;
    d = restLen + (maxLen - restLen) * Math.tanh((rawD - restLen) / 14);
  }
  const to: XY = lockEnd ? target : [from[0] + ux * d, from[1] + uy * d];

  // Solve 2-bone symmetric elbow/knee height with sleek rubber-hose curvature (never balloons!)
  const half = Math.min(d, restLen) * 0.5;
  const halfRest = restLen * 0.5;
  const ikHeight = Math.sqrt(Math.max(0, halfRest * halfRest - half * half));
  const minBow = 3.2;
  const h = Math.min(19.5, (minBow + ikHeight * 0.92) * bowScale);

  const px = -uy * bendSign;
  const py = ux * bendSign;
  const mx = (from[0] + to[0]) * 0.5;
  const my = (from[1] + to[1]) * 0.5;
  const ctrl: XY = [mx + px * h, my + py * h];

  // Exact tangent at t = 1 of quadratic Bezier M from Q ctrl to
  const endAngleDeg = (Math.atan2(to[1] - ctrl[1], to[0] - ctrl[0]) * 180) / Math.PI;

  return { from, ctrl, to, endAngleDeg };
}

/**
 * Choose arm bend sign using a natural gravity-downward + slight outward pole vector
 * so elbows hang naturally (never chicken-winging upward!) and never flip!
 * side = -1 for back (left) arm, +1 for front (right) arm.
 */
function solveArmHose(from: XY, target: XY, side: number): SolvedHose {
  const dx = target[0] - from[0];
  const dy = target[1] - from[1];
  const d = Math.hypot(dx, dy) || 0.001;
  const ux = dx / d;
  const uy = dy / d;

  // Natural anatomical elbow pole: gravity downward (+1.0) + gently outward (side * 0.36)
  const poleX = side * 0.36;
  const poleY = 1.0;
  const perpX = -uy;
  const perpY = ux;
  const dot = perpX * poleX + perpY * poleY;
  const bendSign = dot >= 0 ? 1 : -1;

  return solveRubberHose(from, target, ARM_LEN, bendSign, 0.92, false);
}

/* ============================================================================
   KICKS COMPONENT — Silky 60fps rAF spline animation + optional stepped fps
   ============================================================================ */
export function Kicks({
  mood = "idle",
  size = 200,
  frame,
  playing = true,
  fps,
  onFrame,
  className = "",
}: {
  mood?: KicksMood;
  size?: number;
  frame?: number;
  playing?: boolean;
  fps?: number;
  onFrame?: (i: number) => void;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const seq = KICKS_CELS[mood];

  // Frozen keyframe mode (used by filmstrip thumbnails & paused inspection)
  const isFrozen = frame !== undefined;

  const [pose, setPose] = useState<KicksPose>(() =>
    sampleSplineMood(mood, isFrozen ? frame / seq.frames.length : 0, 0, 0)
  );

  // Smooth cross-mood transition state
  const latestPoseRef = useRef<KicksPose>(pose);
  const blendFromRef = useRef<KicksPose | null>(null);
  const blendStartRef = useRef<number>(0);
  const prevMoodRef = useRef<KicksMood>(mood);
  const lastFrameIdxRef = useRef<number>(-1);
  const elapsedRef = useRef<number>(0);
  const phaseSecRef = useRef<number>(0);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  // Trigger smooth 190ms cross-fade whenever mood changes during live playback
  useEffect(() => {
    if (isFrozen) return;
    if (prevMoodRef.current !== mood) {
      blendFromRef.current = latestPoseRef.current;
      blendStartRef.current = performance.now();
      phaseSecRef.current = 0;
      prevMoodRef.current = mood;
    }
  }, [mood, isFrozen]);

  // Continuous 60fps rAF loop (with optional fps quantization for 12fps / 24fps cel modes!)
  useEffect(() => {
    if (isFrozen || !playing) return;

    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      elapsedRef.current += dt;
      phaseSecRef.current += dt;

      const duration = KICKS_CELS[mood].duration;
      const frameCount = KICKS_CELS[mood].frames.length;

      // Support smooth 60fps (default) OR stepped classic animation rates (e.g. 12fps / 24fps)
      const quantizedSec =
        fps && fps > 0 && fps < 55
          ? Math.floor(phaseSecRef.current * fps) / fps
          : phaseSecRef.current;

      const phase = (quantizedSec % duration) / duration;
      const blink = computeBlink(elapsedRef.current);
      let nextPose = sampleSplineMood(mood, phase, quantizedSec, blink);

      // Apply smooth mood transition blend if switching actions
      if (blendFromRef.current) {
        const bt = (now - blendStartRef.current) / 190;
        if (bt < 1) {
          nextPose = blendPoses(blendFromRef.current, nextPose, bt);
        } else {
          blendFromRef.current = null;
        }
      }

      latestPoseRef.current = nextPose;
      setPose(nextPose);

      const curIdx = Math.floor(phase * frameCount) % frameCount;
      if (curIdx !== lastFrameIdxRef.current) {
        lastFrameIdxRef.current = curIdx;
        onFrameRef.current?.(curIdx);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mood, isFrozen, playing, fps]);

  const activePose = isFrozen
    ? sampleSplineMood(
        mood,
        Math.max(0, Math.min(seq.frames.length - 1, frame)) / seq.frames.length,
        frame * 0.25,
        0
      )
    : pose;

  return (
    <div style={{ width: size, height: size }} className={`relative grid shrink-0 place-items-center select-none ${className}`}>
      <KicksRenderer pose={activePose} uid={uid} />
    </div>
  );
}

/* ============================================================================
   PURE DETERMINISTIC SVG RENDERER FOR ANY KICKS POSE
   ============================================================================ */
function KicksRenderer({ pose, uid }: { pose: KicksPose; uid: string }) {
  const { body, backLeg, frontLeg, backArm, frontArm, face, fx, blink, flagPhase, time } = pose;
  const rad = (body.rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // World-space socket transform anchored rigidly to the rotated/squashed ball!
  const socket = (dx: number, dy: number): XY => {
    const sx = dx * body.sx;
    const sy = dy * body.sy;
    return [body.x + sx * cos - sy * sin, body.y + sx * sin + sy * cos];
  };

  // Properly spaced 3/4 sockets so legs read with grounded athletic balance (no pinched chopsticks!)
  const lHip = socket(-13, 39);
  const rHip = socket(11, 39);
  const lShoulder = socket(-40, 5);
  const rShoulder = socket(33, 6);

  // Solve constant-arc-length 2-bone rubber-hose limbs!
  const solvedBackLeg = solveRubberHose(lHip, backLeg.foot, LEG_LEN, 1, backLeg.kneePull ?? 1, false);
  const solvedFrontLeg = solveRubberHose(rHip, frontLeg.foot, LEG_LEN, 1, frontLeg.kneePull ?? 1, false);
  const solvedBackArm = solveArmHose(lShoulder, backArm.hand, backArm.elbowSide ?? -1);
  const solvedFrontArm = solveArmHose(rShoulder, frontArm.hand, frontArm.elbowSide ?? 1);

  // Blend glove rotation gently with forearm direction (clamped so gloves never flip upside-down!)
  const normalizeDeg = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
  const backArmAim = clamp(normalizeDeg(solvedBackArm.endAngleDeg - 180) * 0.25, -22, 22);
  const frontArmAim = clamp(normalizeDeg(solvedFrontArm.endAngleDeg) * 0.25, -22, 22);
  const backGloveRot = backArm.alignToArm ? backArm.rot + backArmAim : backArm.rot;
  const frontGloveRot = frontArm.alignToArm ? frontArm.rot + frontArmAim : frontArm.rot;

  // Dynamic ground shadow responds smoothly to jump height & stride width!
  const lift = Math.max(0, 98 - body.y);
  const strideSpan = Math.abs(solvedFrontLeg.to[0] - solvedBackLeg.to[0]);
  const shadowScale = clamp(1 - lift / 92, 0.5, 1.08);
  const shadowRx = (46 + strideSpan * 0.22) * shadowScale;
  const shadowCx = (body.x * 0.65 + (solvedBackLeg.to[0] + solvedFrontLeg.to[0]) * 0.175);

  // Subtle 3D spherical parallax for ball panels & face
  const px = face.lookX * 0.85;
  const py = (face.lookY ?? 0) * 0.7;

  return (
    <svg viewBox="0 0 220 220" className="size-full overflow-visible" aria-hidden>
      <defs>
        <clipPath id={`clip-${uid}`}>
          <circle cx="0" cy="0" r="45.5" />
        </clipPath>
        <pattern id={`grain-${uid}`} width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="1.6" cy="1.6" r="0.65" fill={INK} opacity="0.14" />
        </pattern>
      </defs>

      {/* Dynamic Ground Shadow */}
      <ellipse
        cx={shadowCx.toFixed(1)}
        cy="198"
        rx={shadowRx.toFixed(1)}
        ry={(7.5 * shadowScale).toFixed(1)}
        fill="#151d23"
        opacity={0.42 + 0.52 * shadowScale}
      />

      {/* Goal Celebration Sparkles */}
      {(fx?.sparkles ?? 0) > 0.05 && <GoalSparkles strength={fx!.sparkles!} time={time} />}

      {/* 1. BACK LEG (receded slightly for crystal-clear 3/4 depth) */}
      <g opacity="0.86">
        <Limb hose={solvedBackLeg} width={8.4} shade />
        <Sneaker at={solvedBackLeg.to} rot={backLeg.rot} shade />
      </g>

      {/* 2. FRONT LEG */}
      <Limb hose={solvedFrontLeg} width={8.6} />
      <Sneaker at={solvedFrontLeg.to} rot={frontLeg.rot} />

      {/* 3. BACK ARM (behind ball, unless explicitly reaching in front like VAR TV gesture) */}
      {!backArm.inFront && (
        <>
          <Limb hose={solvedBackArm} width={8.2} shade />
          <Glove kind={backArm.glove} at={solvedBackArm.to} rot={backGloveRot} flip />
        </>
      )}

      {/* 4. 3/4 VINTAGE SOCCER BALL BODY + FACE */}
      <g transform={`translate(${body.x.toFixed(1)} ${body.y.toFixed(1)}) rotate(${body.rot.toFixed(2)}) scale(${body.sx.toFixed(3)} ${body.sy.toFixed(3)})`}>
        {/* subtle outer chalk halo so dark pentagons read cleanly on pure black */}
        <circle cx="0" cy="0" r="47.2" fill="none" stroke={CHALK} strokeOpacity="0.24" strokeWidth="1.8" />
        <circle cx="0" cy="0" r="46" fill={CHALK} />

        <g clipPath={`url(#clip-${uid})`}>
          {/* spherical print shading crescent + subtle upper-left rim highlight */}
          <path d="M -48 24 Q 4 50 48 0 L 54 54 L -50 54 Z" fill={SHADE} opacity="0.58" />
          <path d="M -38 -26 Q -18 -43 12 -40" fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" opacity="0.45" />
          <circle cx="0" cy="0" r="46" fill={`url(#grain-${uid})`} />

          {/* 3/4 wrapping pentagons with subtle 3D turn parallax */}
          <g transform={`translate(${px.toFixed(2)} ${py.toFixed(2)})`}>
            <path d="M 8 -48 L 44 -32 L 36 -17 L 17 -22 L 2 -38 Z" fill={PANEL} />
            <path d="M 46 -8 L 52 18 L 33 26 L 26 9 L 34 -7 Z" fill={PANEL} />
            <path d="M -22 36 L 2 30 L 18 44 L -4 52 L -28 47 Z" fill={PANEL} />
            <path d="M -48 -18 L -40 -11 L -42 10 L -50 16 Z" fill={PANEL} />
            <path d="M -32 -42 L -12 -47 L -17 -39 L -35 -33 Z" fill={PANEL} />

            {/* curved panel seam lines */}
            <g stroke={INK} strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.82">
              <path d="M -17 -39 Q -5 -39 2 -38" />
              <path d="M 17 -22 Q 27 -14 34 -7" />
              <path d="M 26 9 Q 14 21 2 30" />
              <path d="M 17 -22 Q 7 -16 2 -9" />
              <path d="M -40 -11 Q -37 -24 -32 -33" />
              <path d="M -42 10 Q -33 26 -22 36" />
            </g>
          </g>
        </g>

        {/* bold vintage outer ink contour */}
        <circle cx="0" cy="0" r="46" fill="none" stroke={INK} strokeWidth="3.5" />

        {/* 3/4 FACE with 3D spherical parallax + follow-through */}
        <Face face={face} blink={blink} whistlePulse={fx?.whistlePulse ?? 0} time={time} />
      </g>

      {/* VAR Glowing TV-Screen Trace drawn by Kicks's fingertips (below eyes so eyes peek right over!) */}
      {(fx?.varOpacity ?? 0) > 0.02 && (
        <VarBoxTrace progress={fx?.varProgress ?? 0} opacity={fx?.varOpacity ?? 0} />
      )}

      {/* Listening Sound-Wave Arcs beside cupped ear */}
      {(fx?.soundWaves ?? 0) > 0.05 && <ListeningWaves strength={fx!.soundWaves!} time={time} />}

      {/* 4b. BACK ARM in foreground when gesturing across front (e.g. VAR TV box) */}
      {backArm.inFront && (
        <>
          <Limb hose={solvedBackArm} width={8.2} />
          <Glove kind={backArm.glove} at={solvedBackArm.to} rot={backGloveRot} flip />
        </>
      )}

      {/* 5. FRONT ARM (in front of ball, anchored to exact rShoulder socket + held prop!) */}
      <Limb hose={solvedFrontArm} width={8.6} />
      {/* clean ink shoulder anchor cap so foreground arm merges seamlessly into ball */}
      <circle cx={rShoulder[0].toFixed(1)} cy={rShoulder[1].toFixed(1)} r="4.9" fill={INK} />
      {frontArm.prop && (
        <HeldProp
          kind={frontArm.prop}
          at={solvedFrontArm.to}
          rot={frontGloveRot + (frontArm.propRot ?? 0)}
          flagPhase={flagPhase}
        />
      )}
      <Glove kind={frontArm.glove} at={solvedFrontArm.to} rot={frontGloveRot} />

      {/* 6. JUGGLED FOOTBALL + GROUND SHADOW + BOOT TAP SPARKS */}
      {fx?.juggleBall && <JuggleBall ball={fx.juggleBall} uid={uid} />}
    </svg>
  );
}

/* ============================================================================
   RUBBER-HOSE LIMB, ANKLE-LOCKED SNEAKER, CUFFED GLOVES, PROPS & 3/4 FACE
   ============================================================================ */
function Limb({ hose, width = 8.5, shade = false }: { hose: SolvedHose; width?: number; shade?: boolean }) {
  const d = `M ${hose.from[0].toFixed(1)} ${hose.from[1].toFixed(1)} Q ${hose.ctrl[0].toFixed(1)} ${hose.ctrl[1].toFixed(1)} ${hose.to[0].toFixed(1)} ${hose.to[1].toFixed(1)}`;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={CHALK} strokeWidth={width + 3.4} opacity={shade ? 0.85 : 0.94} />
      <path d={d} stroke={shade ? "#0c161d" : INK} strokeWidth={width} />
      {/* classic 1930s rubber-hose tubular sheen */}
      <path d={d} stroke={CHALK} strokeWidth={1.8} opacity={shade ? 0.14 : 0.22} />
    </g>
  );
}

/**
 * Chunky retro sky-blue high-top sneaker facing LEFT.
 * Origin (0, 0) is anchored EXACTLY at the center of the ankle collar so the leg
 * ALWAYS enters squarely inside the cuff at every tilt angle (zero detachment!).
 */
function Sneaker({ at, rot = 0, shade = false }: { at: XY; rot?: number; shade?: boolean }) {
  // Sole bottom sits cleanly at y = +16 relative to ankle (at.y = 183 -> sole at 199 = ground shadow!)
  return (
    <g transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) rotate(${rot.toFixed(2)})`}>
      {/* back collar lip behind leg */}
      <ellipse cx="0" cy="-1" rx="8.4" ry="3.3" fill={SHOE_DARK} stroke={INK} strokeWidth="2.1" />
      {/* white rubber midsole */}
      <path
        d="M 11 9.5 L -22 9.5 C -28 9.5, -28 16.5, -20 16.5 L 9 16.5 C 15 16.5, 16 10.5, 11 9.5 Z"
        fill={CHALK}
        stroke={INK}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* sky-blue high-top upper */}
      <path
        d="M 10 9.5 C 12 0, 9 -2, 6 -2 L -7 -2 C -9 1, -11 2, -14 3 C -21 4.5, -26 6.5, -24 9.5 Z"
        fill={shade ? "#5e92c2" : SHOE}
        stroke={INK}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* lower heel shade */}
      <path d="M 9 4.5 Q -1 7.5 -11 8.5 L 9 8.5 Z" fill={SHOE_DARK} opacity="0.5" />
      {/* crisp white toe-cap facing left */}
      <path
        d="M -14 3 C -21 4.5, -26 6.5, -24 9.5 L -14 9.5 C -13 6.5, -13 4, -14 3 Z"
        fill={CHALK}
        stroke={INK}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* snug ankle cuff wrapping right around (0, 0) leg entry */}
      <path
        d="M -8.2 -1 C -7 3.5, 7 3.5, 8.2 -1 C 6.5 1.2, -6.5 1.2, -8.2 -1 Z"
        fill={CHALK}
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* crisp white laces */}
      <path d="M -6 1.5 L -11 2.5 M -8 4.5 L -13 5.5" stroke={CHALK} strokeWidth="2.0" strokeLinecap="round" />
    </g>
  );
}

/** Props physically gripped inside Kicks's glove with smooth continuous cloth physics! */
function HeldProp({ kind, at, rot, flagPhase }: { kind: PropKind; at: XY; rot: number; flagPhase: number }) {
  if (kind === "red" || kind === "yellow") {
    const fill = kind === "red" ? RED : YELLOW;
    return (
      <g transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) rotate(${rot.toFixed(2)})`}>
        <rect x="-12" y="-34" width="24" height="34" rx="3.2" fill={fill} stroke={INK} strokeWidth="2.7" />
        <path d="M -7 -28 L -7 -16" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.58" />
        <circle cx="-7" cy="-11" r="1.2" fill="#fff" opacity="0.55" />
      </g>
    );
  }

  // Smooth continuous traveling sine-wave checkered linesman flag!
  const w1 = Math.sin(flagPhase) * 3.2;
  const w2 = Math.sin(flagPhase - 1.35) * 4.4;
  return (
    <g transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) rotate(${rot.toFixed(2)})`}>
      <line x1="0" y1="8" x2="0" y2="-48" stroke={CHALK} strokeWidth="4.4" strokeLinecap="round" />
      <line x1="0" y1="8" x2="0" y2="-48" stroke={INK} strokeWidth="2.3" strokeLinecap="round" />
      {/* main cloth silhouette */}
      <path
        d={`M 1 -46 Q 18 ${(-46 + w1).toFixed(1)} 36 ${(-43 + w2).toFixed(1)} L 34 ${(-19 + w2).toFixed(1)} Q 18 ${(-22 + w1).toFixed(1)} 1 -22 Z`}
        fill={CHALK}
        stroke={INK}
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      {/* checkered heat-orange quadrants flowing with the cloth wave */}
      <path
        d={`M 1 -46 Q 9.5 ${(-46 + w1 * 0.55).toFixed(1)} 18 ${(-44.5 + w1 * 0.7).toFixed(1)} L 18 ${(-32.5 + w1 * 0.7).toFixed(1)} Q 9.5 ${(-34 + w1 * 0.55).toFixed(1)} 1 -34 Z`}
        fill={HEAT}
      />
      <path
        d={`M 18 ${(-32.5 + w1 * 0.7).toFixed(1)} Q 26.5 ${(-31.5 + (w1 + w2) * 0.5).toFixed(1)} 35 ${(-31 + w2).toFixed(1)} L 34 ${(-19 + w2).toFixed(1)} Q 26.5 ${(-20.5 + (w1 + w2) * 0.5).toFixed(1)} 18 ${(-20.5 + w1 * 0.7).toFixed(1)} Z`}
        fill={HEAT}
      />
      <path
        d={`M 1 -46 Q 18 ${(-46 + w1).toFixed(1)} 36 ${(-43 + w2).toFixed(1)} L 34 ${(-19 + w2).toFixed(1)} Q 18 ${(-22 + w1).toFixed(1)} 1 -22 Z`}
        fill="none"
        stroke={INK}
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** 1930s puffed cartoon gloves rendered cleanly right at exact wrist `at`. */
function Glove({ kind, at, rot = 0, flip = false }: { kind: GloveKind; at: XY; rot?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) rotate(${rot.toFixed(2)}) ${flip ? "scale(-1 1)" : ""}`}>
      {kind === "fist" && (
        <>
          <path d="M -11 -4 C -14 -12, -3 -15, 6 -12 C 14 -9, 15 1, 10 8 C 5 14, -8 13, -11 5 Z" fill={CHALK} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M -5 -4 L -4 3 M 1 -5 L 2 3 M 6 -3 L 6 3" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M -10 3 Q -3 1 -1 7" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
        </>
      )}
      {kind === "hold" && (
        <>
          <path d="M -10 -3 C -13 -11, -3 -13, 7 -11 C 14 -9, 15 2, 9 8 C 3 12, -7 11, -10 4 Z" fill={CHALK} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M -5 -3 L 4 -2 M -5 2 L 4 3 M -4 6 L 3 6" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
      {kind === "point" && (
        <>
          <path d="M -11 -5 C -9 -11, -2 -11, 4 -8 L 18 -8 C 23 -8, 23 -1, 18 0 L 8 0 C 12 2, 12 7, 7 8 C 9 11, 5 14, -2 13 L -11 9 C -15 6, -15 -1, -11 -5 Z" fill={CHALK} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M -5 -3 L -4 3 M 0 -2 L 1 3" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {kind === "wag" && (
        <>
          <path d="M -7 6 C -10 -2, -7 -9, -2 -9 L -2 -23 C -2 -29, 5 -29, 5 -23 L 5 -8 C 11 -8, 13 -1, 10 4 C 7 10, -4 12, -7 6 Z" fill={CHALK} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M -1 -2 L 5 -1 M -1 3 L 5 4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {kind === "finger" && (
        <path d="M -8 5 C -11 -1, -6 -8, 1 -7 L 10 -15 C 14 -18, 18 -13, 14 -8 L 7 -2 C 11 2, 9 8, 3 9 L -5 9 C -8 8, -9 6, -8 5 Z" fill={CHALK} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      )}
      {kind === "open" && (
        <>
          <path d="M -8 7 C -12 1, -10 -8, -4 -10 C -1 -12, 2 -8, 1 -3 L 7 -12 C 11 -14, 14 -9, 11 -4 L 15 -6 C 19 -7, 20 -2, 15 1 L 17 3 C 19 6, 16 10, 10 9 L 1 11 C -4 12, -7 9, -8 7 Z" fill={CHALK} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M -1 0 Q 3 2 2 7" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {kind === "cup" && (
        <>
          <path d="M -6 10 C -12 3, -9 -11, 1 -13 C 9 -14, 13 -5, 10 4 C 7 11, -1 14, -6 10 Z" fill={CHALK} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M -2 -5 Q 4 -3 3 5" fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
    </g>
  );
}

/** 3/4 Vintage Face with 3D spherical parallax, natural blinking, brow follow-through, and continuous lip-sync. */
function Face({
  face,
  blink,
  whistlePulse,
  time,
}: {
  face: KicksPose["face"];
  blink: number;
  whistlePulse: number;
  time: number;
}) {
  const fx = face.lookX * 1.15;
  const fy = (face.lookY ?? 0) * 1.05;
  const lx = -24 + face.lookX * 0.45;
  const rx = -5 + face.lookX * 0.45;
  const ey = -11;
  const browY = -(face.browLift ?? 0);

  // Continuous blink squeeze (0 = open, 1 = closed)
  const openRatio = Math.max(0.06, 1 - blink);
  const isBlinkingClosed = blink > 0.78 && face.eyes !== "happy";

  // Subtle whistle micro-vibe when referee blows hard
  const wShake = whistlePulse > 0.2 ? Math.sin(time * 42) * whistlePulse * 1.1 : 0;

  // Continuous talking mouth parameters
  const mOpen = face.mouthOpen ?? 0.5;
  const mWide = face.mouthWide ?? 1.0;

  return (
    <g transform={`translate(${fx.toFixed(2)} ${fy.toFixed(2)})`}>
      {/* Eyebrows with continuous vertical follow-through */}
      <g transform={`translate(0 ${browY.toFixed(2)})`}>
        {face.brows === "angry" && (
          <g stroke={INK} strokeWidth="3.4" strokeLinecap="round" fill="none">
            <path d="M -33 -28 L -18 -21" />
            <path d="M 3 -28 L -11 -21" />
          </g>
        )}
        {face.brows === "stern" && (
          <g stroke={INK} strokeWidth="3.0" strokeLinecap="round" fill="none">
            <path d="M -33 -26 Q -25 -30 -18 -25" />
            <path d="M -11 -24 L 3 -29" />
          </g>
        )}
        {face.brows === "squint" && (
          <g stroke={INK} strokeWidth="3.0" strokeLinecap="round" fill="none">
            <path d="M -33 -24 L -18 -22" />
            <path d="M -11 -22 L 3 -24" />
          </g>
        )}
        {face.brows === "up" && (
          <g stroke={INK} strokeWidth="2.8" strokeLinecap="round" fill="none">
            <path d="M -31 -30 Q -25 -36 -19 -30" />
            <path d="M -11 -30 Q -5 -36 1 -30" />
          </g>
        )}
        {face.brows === "normal" && (
          <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" fill="none">
            <path d="M -31 -27 Q -25 -32 -19 -28" />
            <path d="M -11 -28 Q -5 -32 1 -27" />
          </g>
        )}
      </g>

      {/* Tall 1930s pie-cut ink eyes with silky blink squeeze */}
      {face.eyes === "happy" ? (
        <g fill="none" stroke={INK} strokeWidth="4.0" strokeLinecap="round">
          <path d={`M ${(lx - 6).toFixed(1)} ${ey + 4} Q ${lx.toFixed(1)} ${ey - 9} ${(lx + 6).toFixed(1)} ${ey + 4}`} />
          <path d={`M ${(rx - 6).toFixed(1)} ${ey + 4} Q ${rx.toFixed(1)} ${ey - 9} ${(rx + 6).toFixed(1)} ${ey + 4}`} />
        </g>
      ) : isBlinkingClosed ? (
        <g fill="none" stroke={INK} strokeWidth="3.1" strokeLinecap="round">
          <path d={`M ${(lx - 5.5).toFixed(1)} ${ey + 1} Q ${lx.toFixed(1)} ${ey + 4.5} ${(lx + 5.5).toFixed(1)} ${ey + 1}`} />
          <path d={`M ${(rx - 5.5).toFixed(1)} ${ey + 1} Q ${rx.toFixed(1)} ${ey + 4.5} ${(rx + 5.5).toFixed(1)} ${ey + 1}`} />
        </g>
      ) : (
        <g>
          {[lx, rx].map((ex, i) => {
            const baseRy = face.eyes === "squint" ? 7.2 : face.eyes === "wide" ? 13.0 : face.eyes === "angry" ? 10 : 11.8;
            const ry = baseRy * openRatio;
            return (
              <g key={i}>
                <ellipse cx={ex.toFixed(1)} cy={ey} rx={i === 0 ? 5 : 5.4} ry={ry.toFixed(2)} fill={INK} />
                {ry > 3.5 && (
                  <polygon
                    points={`${(ex + 0.5).toFixed(1)},${ey - 1} ${(ex + 6.8).toFixed(1)},${(ey - 6.8 * openRatio).toFixed(1)} ${(ex + 6.8).toFixed(1)},${ey - 0.4}`}
                    fill={CHALK}
                  />
                )}
              </g>
            );
          })}
          {/* warm expressive lower cheek arcs */}
          <path d="M -33 2 Q -25 -1.8 -18 1.2" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M -11 1.2 Q -4 -1.8 3 2" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
        </g>
      )}

      {/* Signature tilted jellybean nose */}
      <g transform="translate(-20 5) rotate(24)">
        <ellipse cx="0" cy="0" rx="6.2" ry="4.1" fill={INK} />
        <ellipse cx="-1.5" cy="-1.2" rx="2.2" ry="1.05" fill={CHALK} opacity="0.9" />
      </g>

      {/* Expressive Mouths */}
      {face.mouth === "grin" && (
        <g>
          <path
            d={`M -29 14 Q -14 ${(27 + mOpen * 6).toFixed(1)} 2 14 Q -14 18 -29 14 Z`}
            fill={INK}
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M -18 16 L -18 20.4 Q -15.5 21.7 -13.8 20 L -13.8 16 Z" fill={CHALK} />
          <path d="M -13.2 16 L -13.2 20 Q -11.2 21.7 -9 20.4 L -9 16 Z" fill={CHALK} />
          <path d="M -32 13 Q -29 14 -30 17" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M 4 13 Q 1 14 2 17" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}
      {face.mouth === "laugh" && (
        <g>
          <path
            d={`M -31 12 Q -14 ${(26 + mOpen * 12).toFixed(1)} 5 12 Q -13 17 -31 12 Z`}
            fill={INK}
            stroke={INK}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M -18 14.5 L -18 19.5 Q -15.5 21 -13.5 19 L -13.5 14.5 M -13.5 14.5 L -13.5 19 Q -11 21 -9 19.5 L -9 14.5" fill={CHALK} stroke={INK} strokeWidth="1.1" />
          <path d={`M -21 ${(21 + mOpen * 4).toFixed(1)} Q -13 ${(17 + mOpen * 3).toFixed(1)} -5 ${(21 + mOpen * 4).toFixed(1)} Q -13 ${(27 + mOpen * 4).toFixed(1)} -21 ${(21 + mOpen * 4).toFixed(1)} Z`} fill={HEAT} />
        </g>
      )}
      {face.mouth === "talk" && (
        <g>
          {mOpen < 0.22 ? (
            <path d="M -27 16 Q -14 24 -1 16" fill="none" stroke={INK} strokeWidth="3.1" strokeLinecap="round" />
          ) : (
            (() => {
              const halfW = 13.5 * mWide;
              const depth = 17 + mOpen * 17;
              const cx = -13.5;
              return (
                <>
                  <path
                    d={`M ${(cx - halfW).toFixed(1)} 14.5 Q ${cx} ${depth.toFixed(1)} ${(cx + halfW).toFixed(1)} 14.5 Q ${cx} ${(16.5 + mOpen * 1.5).toFixed(1)} ${(cx - halfW).toFixed(1)} 14.5 Z`}
                    fill={INK}
                    stroke={INK}
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  {mWide > 0.8 && (
                    <rect x={cx - 4.2} y="15.8" width="8.4" height="3.2" rx="1.1" fill={CHALK} />
                  )}
                  {mOpen > 0.4 && (
                    <ellipse
                      cx={cx}
                      cy={(16.5 + mOpen * 8.2).toFixed(1)}
                      rx={(halfW * 0.42).toFixed(1)}
                      ry={(1.6 + mOpen * 1.7).toFixed(1)}
                      fill={HEAT}
                    />
                  )}
                </>
              );
            })()
          )}
        </g>
      )}
      {face.mouth === "whistle" && (
        <g>
          <path d="M -28 19 Q -14 12 0 19 Q -14 29 -28 19 Z" fill={INK} />
          <path d="M -22 17 H -6" stroke={CHALK} strokeWidth="2.1" strokeLinecap="round" />
          <g transform={`translate(${(-36 + wShake).toFixed(1)} ${(19 + wShake * 0.5).toFixed(1)}) rotate(${(-14 + wShake * 4).toFixed(1)})`}>
            <path d="M 0 0 L 10 -2 L 10 3 L 2 4 A 5 5 0 1 1 0 0 Z" fill="#cfd6db" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
            <circle cx="-3" cy="3.5" r="1.8" fill={INK} />
          </g>
        </g>
      )}
      {face.mouth === "frown" && (
        <path d="M -27 20 Q -14 14 -1 20" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
      )}
      {face.mouth === "line" && (
        <path d="M -26 19 Q -14 17 -3 20" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      )}
      {face.mouth === "crooked" && (
        <path d="M -26 20 Q -17 16 -11 20 Q -5 22 -1 18" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
      )}
      {face.mouth === "smile" && (
        <path d="M -26 16 Q -14 25 -2 16" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      )}
    </g>
  );
}

/* ============================================================================
   SUBTLE SECONDARY MOTION FX (Goal sparkles, VAR TV trace, Listening waves)
   ============================================================================ */
function GoalSparkles({ strength, time }: { strength: number; time: number }) {
  const stars = [
    { x: 26, y: 34, r: 7.5, c: HEAT, ph: 0 },
    { x: 192, y: 32, r: 7.0, c: YELLOW, ph: 1.4 },
    { x: 18, y: 88, r: 5.5, c: SHOE, ph: 2.3 },
    { x: 202, y: 82, r: 5.5, c: CHALK, ph: 3.1 },
  ];
  return (
    <g opacity={strength.toFixed(2)}>
      {stars.map((st, i) => {
        const s = (0.75 + 0.35 * Math.sin(time * 9 + st.ph)) * strength;
        const r = st.r * s;
        return (
          <path
            key={i}
            d={`M ${st.x} ${st.y - r} Q ${st.x} ${st.y} ${st.x + r} ${st.y} Q ${st.x} ${st.y} ${st.x} ${st.y + r} Q ${st.x} ${st.y} ${st.x - r} ${st.y} Q ${st.x} ${st.y} ${st.x} ${st.y - r} Z`}
            fill={st.c}
            stroke={INK}
            strokeWidth="1.2"
          />
        );
      })}
    </g>
  );
}

/** Glowing chalk-dashed VAR TV rectangle traced symmetrically by both hands right below Kicks's eyes! */
function VarBoxTrace({ progress, opacity }: { progress: number; opacity: number }) {
  // Symmetrical half-path from top-center -> top-corner -> bottom-corner -> bottom-center (length ≈ 116)
  const halfLen = 116;
  const drawn = Math.max(0, Math.min(1, progress)) * halfLen;
  return (
    <g
      fill="none"
      stroke={HEAT}
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={(opacity * 0.9).toFixed(2)}
    >
      <path
        d="M 96 95 L 54 95 L 54 134 L 96 134"
        strokeDasharray={`${drawn.toFixed(1)} ${halfLen}`}
      />
      <path
        d="M 96 95 L 138 95 L 138 134 L 96 134"
        strokeDasharray={`${drawn.toFixed(1)} ${halfLen}`}
      />
    </g>
  );
}

function ListeningWaves({ strength, time }: { strength: number; time: number }) {
  const pulse = 0.55 + 0.45 * Math.sin(time * 5.2);
  return (
    <g fill="none" stroke={HEAT} strokeLinecap="round" opacity={(strength * pulse * 0.88).toFixed(2)}>
      <path d="M 165 68 Q 173 78 165 89" strokeWidth="2.4" />
      <path d="M 173 62 Q 184 78 173 95" strokeWidth="2.1" opacity="0.68" />
    </g>
  );
}

/** Vintage chalk-and-ink football juggled by Kicks, with ground shadow, backspin, squash/stretch, and tap sparks. */
function JuggleBall({
  ball,
  uid,
}: {
  ball: { x: number; y: number; rot: number; sx: number; sy: number; tap: number };
  uid: string;
}) {
  const heightAboveGround = Math.max(0, 196 - ball.y);
  const shadowScale = clamp(1 - heightAboveGround / 170, 0.35, 0.95);
  const r = 13.5;

  return (
    <g>
      {/* Dynamic ground shadow tracking ball X and altitude */}
      <ellipse
        cx={ball.x.toFixed(1)}
        cy="198"
        rx={(15 * shadowScale).toFixed(1)}
        ry={(3.4 * shadowScale).toFixed(1)}
        fill="#151d23"
        opacity={(0.24 + 0.42 * shadowScale).toFixed(2)}
      />

      {/* Crisp comic boot-tap impact ticks */}
      {ball.tap > 0.04 && (
        <g
          transform={`translate(${ball.x.toFixed(1)} ${(ball.y + r + 2).toFixed(1)})`}
          stroke={HEAT}
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity={(ball.tap * 0.95).toFixed(2)}
        >
          <line x1="-12" y1="-2" x2={(-17 - (1 - ball.tap) * 4).toFixed(1)} y2="-5" />
          <line x1="12" y1="-2" x2={(17 + (1 - ball.tap) * 4).toFixed(1)} y2="-5" />
          <line x1="0" y1="2" x2="0" y2={(7 + (1 - ball.tap) * 3).toFixed(1)} />
        </g>
      )}

      {/* Spinning, squashing vintage matchball */}
      <g
        transform={`translate(${ball.x.toFixed(1)} ${ball.y.toFixed(1)}) scale(${ball.sx.toFixed(3)} ${ball.sy.toFixed(3)})`}
      >
        <defs>
          <clipPath id={`jball-${uid}`}>
            <circle cx="0" cy="0" r={r - 0.3} />
          </clipPath>
        </defs>
        {/* subtle outer chalk halo so ball pops on dark backgrounds */}
        <circle cx="0" cy="0" r={r + 1} fill="none" stroke={CHALK} strokeOpacity="0.28" strokeWidth="1.4" />
        <circle cx="0" cy="0" r={r} fill={CHALK} />

        <g clipPath={`url(#jball-${uid})`}>
          {/* spinning pentagon panels */}
          <g transform={`rotate(${ball.rot.toFixed(1)})`}>
            {/* center pentagon (heat-orange accent so it reads distinctly from Kicks!) */}
            <polygon points="0,-5.4 5.1,-1.7 3.2,4.4 -3.2,4.4 -5.1,-1.7" fill={HEAT} stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />
            {/* rim dark ink pentagons */}
            <polygon points="-2,-15 4,-14 6,-9.5 0,-9.5 -4,-11" fill={PANEL} />
            <polygon points="10,-7 15,-2 13,4 8.5,2.5 8.5,-3" fill={PANEL} />
            <polygon points="-10,-7 -15,-2 -13,4 -8.5,2.5 -8.5,-3" fill={PANEL} />
            <polygon points="-6,9.5 0,9.5 4,14 -3,15 -8,12" fill={PANEL} />
            {/* seam spokes */}
            <g stroke={INK} strokeWidth="1.35" strokeLinecap="round" fill="none" opacity="0.85">
              <line x1="0" y1="-5.4" x2="0" y2="-9.5" />
              <line x1="5.1" y1="-1.7" x2="8.5" y2="-3" />
              <line x1="3.2" y1="4.4" x2="6.5" y2="9.5" />
              <line x1="-3.2" y1="4.4" x2="-6" y2="9.5" />
              <line x1="-5.1" y1="-1.7" x2="-8.5" y2="-3" />
            </g>
          </g>
          {/* spherical shading + specular rim (fixed in world lighting, doesn't spin!) */}
          <path d="M -14 6 Q 1 15 14 0 L 16 16 L -16 16 Z" fill={SHADE} opacity="0.46" />
          <path d="M -9 -7 Q -4 -11 4 -10" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
        </g>

        <circle cx="0" cy="0" r={r} fill="none" stroke={INK} strokeWidth="2.4" />
      </g>
    </g>
  );
}

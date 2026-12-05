/**
 * Pure 3D-projected penalty shootout physics, keeper AI, and deterministic hitbox collision.
 *
 * Coordinate system (SVG viewBox 360 x 260):
 * - World X (`wx`): lateral offset from center (0 = center, -122 = left post, +122 = right post)
 * - World Y (`wy`): height of the bottom of the ball above turf (0 = on grass, 114 = crossbar height)
 * - World Z (`wz`): depth from penalty spot (0 = spot, 1 = goal line, 1.24 = back of net)
 */

export type ShotResult = "goal" | "saved" | "over" | "wide" | "post";
export type ShotTag = "top-bins" | "in-off-post" | "panenka" | "feint" | "read" | "again" | "blazed" | "fingertip";

export interface Vec2 {
  x: number;
  y: number;
}

export interface KeeperProfile {
  id: string;
  af: number;
  name: string;
  short: string;
  kit: string;
  dark: string;
  glove: string;
  /** Extra outstretched glove reach in SVG goal-plane units */
  reach: number;
  /** Seconds holding steady aim before keeper locks onto your corner */
  read: number;
  /** How fast keeper tracks your aim while charging (0..1 per second factor) */
  track: number;
  /** How strongly keeper anticipates repeated zones */
  learn: number;
  /** Heartbeat sway multiplier on late kicks */
  nerve: number;
  /** Tendency + extra body width when staying big in the middle */
  middle: number;
  /** Dive travel speed multiplier (1 = baseline) */
  agility: number;
  /** Idle line dance amplitude */
  sway: number;
  trait: string;
  hello: string;
}

export const KEEPERS: KeeperProfile[] = [
  {
    id: "martinez",
    af: 19599,
    name: "Emi Martínez",
    short: "Martínez",
    kit: "#7b5cff",
    dark: "#3b2a8f",
    glove: "#c6ff3d",
    reach: 3,
    read: 1.55,
    track: 0.72,
    learn: 0.9,
    nerve: 1.75,
    middle: 0,
    agility: 1.02,
    sway: 9,
    trait: "Gets in your head. Dances on the line and rattles your rhythm late.",
    hello: "Go on then. I know where it's going.",
  },
  {
    id: "courtois",
    af: 730,
    name: "Thibaut Courtois",
    short: "Courtois",
    kit: "#f4c430",
    dark: "#9a7a10",
    glove: "#151515",
    reach: 15,
    read: 1.75,
    track: 0.6,
    learn: 0.8,
    nerve: 0.9,
    middle: 2,
    agility: 1.05,
    sway: 2.5,
    trait: "Two metres of reach. Hit the true corners with pace or send him early.",
    hello: "Good luck finding a gap.",
  },
  {
    id: "neuer",
    af: 497,
    name: "Manuel Neuer",
    short: "Neuer",
    kit: "#2f8f5b",
    dark: "#14492c",
    glove: "#f1efe9",
    reach: 7,
    read: 1.5,
    track: 0.78,
    learn: 2.2,
    nerve: 1.0,
    middle: 4,
    agility: 1.04,
    sway: 3,
    trait: "Learns fast. Repeat a corner and he'll already be moving there.",
    hello: "Show me something new.",
  },
  {
    id: "alisson",
    af: 280,
    name: "Alisson Becker",
    short: "Alisson",
    kit: "#e2412f",
    dark: "#7c1d13",
    glove: "#f1efe9",
    reach: 6,
    read: 1.65,
    track: 0.65,
    learn: 0.85,
    nerve: 0.95,
    middle: 16,
    agility: 0.98,
    sway: 1.8,
    trait: "Stays big down the middle. Beat him with wide placement.",
    hello: "Take your time. I'll wait.",
  },
  {
    id: "buffon",
    af: 254,
    name: "Gianluigi Buffon",
    short: "Buffon",
    kit: "#1d1d1f",
    dark: "#000000",
    glove: "#ff6b3d",
    reach: 6,
    read: 0.95,
    track: 1.15,
    learn: 1.25,
    nerve: 1.05,
    middle: 2,
    agility: 1.08,
    sway: 2,
    trait: "Reads your hips fast. Strike decisively or sell him a late feint.",
    hello: "I've faced better. Probably.",
  },
];

/* --------------------------------- geometry --------------------------------- */

export const VB_W = 360;
export const VB_H = 260;
export const CX = 180;
export const POST_L = 58;
export const POST_R = 302;
export const HALF_W = (POST_R - POST_L) / 2; // 122
export const BAR = 38;
export const GROUND = 152;
export const GOAL_H = GROUND - BAR; // 114
export const SPOT_Y = 224;
export const NET_Z = 1.26;
export const POST_THICK = 3.0;
export const BALL_R_GOAL = 5.4;
export const GRAVITY = 340;
export const KICKS_PER_ROUND = 5;

const DEPTH_K = 0.65;
export const PERSP_1 = 1 / (1 + DEPTH_K);
// Horizon calibrated so groundY(0) = SPOT_Y (224) and groundY(1) = GROUND (152)
export const HORIZON_Y = SPOT_Y - (SPOT_Y - GROUND) / (1 - PERSP_1);

export function persp(wz: number): number {
  return 1 / Math.max(0.28, 1 + wz * DEPTH_K);
}

export function groundY(wz: number): number {
  return HORIZON_Y + (SPOT_Y - HORIZON_Y) * persp(wz);
}

/**
 * Project a 3D point (wx, wy, wz) onto SVG space.
 * `wy` is height of the BOTTOM of the ball above the grass (so ball center is shifted up by ball radius).
 */
export function projectBall(wx: number, wy: number, wz: number) {
  const p = persp(wz);
  const rel = p / PERSP_1;
  const gy = HORIZON_Y + (SPOT_Y - HORIZON_Y) * p;
  const r = BALL_R_GOAL * rel;
  return {
    x: CX + wx * rel,
    y: gy - (wy + BALL_R_GOAL) * rel,
    gy,
    r,
    scale: rel,
  };
}

/** Project a point directly on the turf or goal-frame plane (no ball-radius offset). */
export function projectPoint(wx: number, wy: number, wz: number): Vec2 {
  const p = persp(wz);
  const rel = p / PERSP_1;
  const gy = HORIZON_Y + (SPOT_Y - HORIZON_Y) * p;
  return { x: CX + wx * rel, y: gy - wy * rel };
}

/** Convert an SVG aim point on the goal plane into clamped aim bounds. */
export function clampAim(p: Vec2): Vec2 {
  return {
    x: Math.max(22, Math.min(VB_W - 22, p.x)),
    y: Math.max(12, Math.min(GROUND - 3, p.y)),
  };
}

export function zoneOfX(sx: number): 0 | 1 | 2 {
  if (sx < CX - 42) return 0;
  if (sx > CX + 42) return 2;
  return 1;
}

/* ------------------------------ power & aim --------------------------------- */

export const SWEET_MIN = 0.54;
export const SWEET_MAX = 0.84;

/** Smoothly oscillating charge value [0..1] for hold duration (seconds). */
export function chargePowerAt(holdSec: number): number {
  if (holdSec <= 0) return 0;
  const cycle = 1.15; // seconds from 0 -> 1
  const phase = (holdSec / cycle) % 2;
  const tri = phase <= 1 ? phase : 2 - phase;
  // Slightly linger through the sweet spot with subtle cubic shaping
  return Math.max(0, Math.min(1, tri));
}

/** Dispersion radius (SVG units at goal plane) for given power, kick index, and keeper. */
export function aimSpread(power: number, kickIdx: number, k: KeeperProfile): number {
  const base = 3.2 + kickIdx * 0.45 * k.nerve;
  if (power <= SWEET_MAX) {
    // Sweet spot tightens slightly compared to very weak taps
    const sweetBonus = power >= SWEET_MIN ? -0.6 : 0;
    return Math.max(2.4, base + sweetBonus);
  }
  const over = (power - SWEET_MAX) / (1 - SWEET_MAX);
  return base + over * over * 13.5;
}

/** Upward skying lift when overhitting past the sweet spot. */
export function overhitLift(power: number): number {
  if (power <= SWEET_MAX) return 0;
  const over = (power - SWEET_MAX) / (1 - SWEET_MAX);
  return over * over * 24;
}

/** Gentle, readable heartbeat sway during charge (0 when reduced motion). */
export function heartbeatSway(timeSec: number, kickIdx: number, power: number, k: KeeperProfile, reduced: boolean): Vec2 {
  if (reduced) return { x: 0, y: 0 };
  const pressure = Math.max(0, kickIdx - 0.5) * 1.15 * k.nerve + Math.max(0, power - SWEET_MAX) * 14;
  const amp = Math.min(9.5, 0.9 + pressure);
  return {
    x: amp * Math.sin(timeSec * 3.1) * 0.85,
    y: amp * Math.sin(timeSec * 6.2) * 0.42,
  };
}

/** Flight time from penalty spot to goal line in seconds. */
export function flightDuration(power: number): number {
  return 0.62 - Math.max(0, Math.min(1, power)) * 0.30;
}

/* ----------------------------- keeper kinematics ---------------------------- */

export interface KeeperDivePlan {
  /** -1 left, 0 center, +1 right */
  dir: -1 | 0 | 1;
  high: boolean;
  /** Starting lean X when the ball is struck */
  startX: number;
  /** Target body translate X/Y relative to (CX, GROUND) */
  targetX: number;
  targetY: number;
  /** Target rotation around local pivot (0, -32) in degrees */
  targetRot: number;
  /** Seconds after strike before keeper launches */
  reactDelay: number;
  /** Seconds to reach full stretch */
  diveDuration: number;
  /** Extra reach (Courtois etc.) */
  reach: number;
  /** Why keeper chose this dive */
  reason: "feint" | "read" | "again" | "guess";
}

export interface KeeperPoseState {
  x: number;
  y: number;
  rot: number;
  /** 0 = ready stance, 1 = fully extended dive */
  stretch: number;
  dir: -1 | 0 | 1;
}

export const KEEPER_PIVOT_Y = -32;

function easeOutQuad(t: number): number {
  const u = 1 - Math.max(0, Math.min(1, t));
  return 1 - u * u;
}

/** Exact keeper body position and dive extension at timestamp `t` (seconds after strike). */
export function sampleKeeperAt(plan: KeeperDivePlan, t: number): KeeperPoseState {
  const dt = Math.max(0, t - plan.reactDelay);
  const u = plan.diveDuration > 0 ? Math.min(1, dt / plan.diveDuration) : 1;
  const e = easeOutQuad(u);
  return {
    x: plan.startX + (plan.targetX - plan.startX) * e,
    y: plan.targetY * e,
    rot: plan.targetRot * e,
    stretch: plan.dir === 0 && !plan.high ? e * 0.55 : e,
    dir: plan.dir,
  };
}

/** Transform a local keeper point (origin at feet (0, 0), pivot at (0, -32)) to SVG goal-plane coordinates. */
export function keeperLocalToSvg(lx: number, ly: number, pose: KeeperPoseState): Vec2 {
  const rad = (pose.rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const px = lx;
  const py = ly - KEEPER_PIVOT_Y;
  return {
    x: CX + pose.x + px * cos - py * sin,
    y: GROUND + pose.y + KEEPER_PIVOT_Y + px * sin + py * cos,
  };
}

/** Compute exact glove positions in keeper local space for rendering AND collision. */
export function keeperGlovesLocal(dir: -1 | 0 | 1, stretch: number, reach: number, high: boolean): [Vec2, Vec2] {
  // Ready stance gloves at (±27, -34)
  const readyL: Vec2 = { x: -27, y: -34 };
  const readyR: Vec2 = { x: 27, y: -34 };

  if (dir === 0) {
    // Staying central: hands together above the head for high shots, wide star-jump for low/mid
    const raise = high ? -98 - reach * 0.45 : -68 - reach * 0.2;
    const spread = high ? 12 : 26 + reach * 0.35;
    return [
      { x: readyL.x + (-spread - readyL.x) * stretch, y: readyL.y + (raise - readyL.y) * stretch },
      { x: readyR.x + (spread - readyR.x) * stretch, y: readyR.y + (raise - readyR.y) * stretch },
    ];
  }

  // Diving toward `dir` (-1 = left, +1 = right):
  // Because body rotates by `dir * 72deg`, local `-Y` points out toward the dive corner!
  // Both hands drive out along local `-Y` (top hand leads further with reach).
  const leadY = -104 - reach * 0.85;
  const trailY = -92 - reach * 0.55;
  const diveL: Vec2 = dir === -1 ? { x: -10, y: leadY } : { x: -12, y: trailY };
  const diveR: Vec2 = dir === 1 ? { x: 10, y: leadY } : { x: 12, y: trailY };
  return [
    { x: readyL.x + (diveL.x - readyL.x) * stretch, y: readyL.y + (diveL.y - readyL.y) * stretch },
    { x: readyR.x + (diveR.x - readyR.x) * stretch, y: readyR.y + (diveR.y - readyR.y) * stretch },
  ];
}

function distToSegment(p: Vec2, a: Vec2, b: Vec2): { dist: number; closest: Vec2 } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq)) : 0;
  const closest = { x: a.x + dx * t, y: a.y + dy * t };
  return { dist: Math.hypot(p.x - closest.x, p.y - closest.y), closest };
}

export interface SaveCollision {
  saved: boolean;
  fingertip: boolean;
  contact: Vec2;
}

/** Deterministic geometric check: does the ball at `(ballX, ballY)` hit the keeper's body or gloves at `t`? */
export function checkKeeperSave(ballCenter: Vec2, plan: KeeperDivePlan, t: number, k: KeeperProfile): SaveCollision {
  const pose = sampleKeeperAt(plan, t);
  const [gL, gR] = keeperGlovesLocal(plan.dir, pose.stretch, plan.reach, plan.high);
  const gloveL = keeperLocalToSvg(gL.x, gL.y, pose);
  const gloveR = keeperLocalToSvg(gR.x, gR.y, pose);
  const feet = keeperLocalToSvg(0, -8, pose);
  const chest = keeperLocalToSvg(0, -56, pose);
  const head = keeperLocalToSvg(0, -76, pose);

  // Body capsule (legs -> chest)
  const bodyHit = distToSegment(ballCenter, feet, chest);
  const bodyRadius = (plan.dir === 0 ? 15 + k.middle * 0.55 : 13.5) + BALL_R_GOAL;
  if (bodyHit.dist <= bodyRadius) {
    return { saved: true, fingertip: false, contact: bodyHit.closest };
  }

  // Head
  if (Math.hypot(ballCenter.x - head.x, ballCenter.y - head.y) <= 13 + BALL_R_GOAL) {
    return { saved: true, fingertip: false, contact: head };
  }

  // Outstretched arms (shoulders -> gloves) + glove pads
  const shL = keeperLocalToSvg(-14, -55, pose);
  const shR = keeperLocalToSvg(14, -55, pose);
  const armL = distToSegment(ballCenter, shL, gloveL);
  const armR = distToSegment(ballCenter, shR, gloveR);
  const armRadius = 8.5 + BALL_R_GOAL;

  // Glove circles (extra crisp palm pad)
  const dGL = Math.hypot(ballCenter.x - gloveL.x, ballCenter.y - gloveL.y);
  const dGR = Math.hypot(ballCenter.x - gloveR.x, ballCenter.y - gloveR.y);
  const gloveRadius = 11.5 + BALL_R_GOAL;

  if (dGL <= gloveRadius || dGR <= gloveRadius) {
    const useL = dGL <= dGR;
    const d = useL ? dGL : dGR;
    return { saved: true, fingertip: d > gloveRadius - 4.2, contact: useL ? gloveL : gloveR };
  }
  if (armL.dist <= armRadius || armR.dist <= armRadius) {
    const useL = armL.dist <= armR.dist;
    return { saved: true, fingertip: false, contact: useL ? armL.closest : armR.closest };
  }

  return { saved: false, fingertip: false, contact: ballCenter };
}

/* ---------------------------- keeper AI decision ---------------------------- */

export interface DiveDecisionInput {
  targetSvg: Vec2;
  keeper: KeeperProfile;
  /** Seconds the player held steady on the same side before releasing */
  steadyHoldSec: number;
  /** Previous zone history [left, center, right] */
  zoneCounts: [number, number, number];
  /** Keeper's visual lean offset right before strike */
  leanX: number;
  /** Aim X ~220ms before release (for feint detection) */
  prevAimX: number | null;
  /** Optional deterministic RNG for testing */
  rng?: () => number;
}

export function planKeeperDive(input: DiveDecisionInput): KeeperDivePlan {
  const { targetSvg, keeper: k, steadyHoldSec, zoneCounts, leanX, prevAimX } = input;
  const rng = input.rng ?? Math.random;

  const actualZone = zoneOfX(targetSvg.x);
  const actualDir: -1 | 0 | 1 = actualZone === 0 ? -1 : actualZone === 2 ? 1 : 0;
  const actualHigh = targetSvg.y < BAR + GOAL_H * 0.46;

  // Detect a deliberate late feint: player was clearly aiming one side ~220ms ago and snapped across
  const prevZone = prevAimX != null ? zoneOfX(prevAimX) : null;
  const snappedAcross =
    prevAimX != null &&
    prevZone !== null &&
    prevZone !== 1 &&
    Math.abs(targetSvg.x - prevAimX) > 68 &&
    prevZone !== actualZone;

  const read = !snappedAcross && steadyHoldSec >= k.read;

  let chosenZone: 0 | 1 | 2;
  let reason: KeeperDivePlan["reason"];

  if (snappedAcross && prevZone !== null) {
    // Keeper buys the dummy and dives to the feinted side!
    chosenZone = prevZone;
    reason = "feint";
  } else if (read) {
    chosenZone = actualZone;
    reason = "read";
  } else {
    // Weighted guess influenced by keeper's learning + Alisson's central patience
    const w0 = 1.0 + k.learn * zoneCounts[0] * 1.15;
    const w1 = 0.28 + k.middle * 0.045 + k.learn * zoneCounts[1] * 0.9;
    const w2 = 1.0 + k.learn * zoneCounts[2] * 1.15;
    const r = rng() * (w0 + w1 + w2);
    chosenZone = r < w0 ? 0 : r < w0 + w1 ? 1 : 2;
    reason = chosenZone === actualZone && zoneCounts[chosenZone] >= 1 && k.learn >= 1.2 ? "again" : "guess";
  }

  const dir: -1 | 0 | 1 = chosenZone === 0 ? -1 : chosenZone === 2 ? 1 : 0;
  const high = read
    ? actualHigh
    : dir === actualDir && rng() < 0.55
      ? actualHigh
      : rng() < 0.44;

  // Compute physical dive destination calibrated to exact goal frame [POST_L=58..POST_R=302]
  const reachFactor = 1 + k.reach * 0.008;
  const targetX = dir === 0 ? 0 : dir * Math.round((high ? 40 : 42) * reachFactor);
  const targetY = dir === 0 ? (high ? -14 : -4) : high ? -20 : 18;
  const targetRot = dir === 0 ? 0 : dir * (high ? 50 : 80);

  const reactDelay =
    reason === "feint"
      ? 0.14
      : reason === "read"
        ? 0.045
        : reason === "again"
          ? 0.065
          : 0.095;

  const diveDuration = (high ? 0.48 : 0.44) / k.agility;

  return {
    dir,
    high,
    startX: leanX,
    targetX,
    targetY,
    targetRot,
    reactDelay,
    diveDuration,
    reach: k.reach,
    reason,
  };
}

/* ----------------------------- shot simulation ------------------------------ */

export interface ShotOutcome {
  /** Target point at goal line (SVG coords of ball center) */
  impactSvg: Vec2;
  /** World target (wx, wy) at wz = 1 */
  targetWx: number;
  targetWy: number;
  power: number;
  flightTime: number;
  curlX: number;
  result: ShotResult;
  tag?: ShotTag;
  inOffWoodwork: boolean;
  woodworkPoint?: Vec2;
  saveContact?: Vec2;
  dive: KeeperDivePlan;
  /** Post-impact velocity in world units/s (wx, wy, wz) */
  afterVel: { x: number; y: number; z: number };
  /** Spin rate (deg/s) */
  spinDegPerSec: number;
}

export interface ResolveShotInput {
  aimSvg: Vec2;
  power: number;
  kickIdx: number;
  keeper: KeeperProfile;
  steadyHoldSec: number;
  zoneCounts: [number, number, number];
  leanX: number;
  prevAimX: number | null;
  reducedMotion?: boolean;
  rng?: () => number;
}

/**
 * Resolve a penalty strike deterministically from aim, power, keeper AI, and exact geometry.
 * Returns the full pre-computed flight & post-impact bounce parameters for silky 60fps playback.
 */
export function resolveShot(input: ResolveShotInput): ShotOutcome {
  const { aimSvg, power, kickIdx, keeper: k, steadyHoldSec, zoneCounts, leanX, prevAimX, reducedMotion } = input;
  const rng = input.rng ?? Math.random;

  // Apply realistic tight dispersion inside visible reticle ring + overhit upward lift
  const spread = reducedMotion ? 1.5 : aimSpread(power, kickIdx, k);
  const angle = rng() * Math.PI * 2;
  // Bell-like radial distribution (weighted toward reticle center so it feels crisp & fair)
  const rad = spread * Math.sqrt(rng()) * 0.72;
  const lift = overhitLift(power);

  const sx = aimSvg.x + Math.cos(angle) * rad;
  const sy = Math.min(GROUND - BALL_R_GOAL, aimSvg.y + Math.sin(angle) * rad - lift);

  const targetWx = sx - CX;
  const targetWy = Math.max(0, GROUND - BALL_R_GOAL - sy);
  const T = flightDuration(power);

  // Natural curve when bending toward corners
  const curlX = -Math.sign(targetWx) * Math.min(1, Math.abs(targetWx) / HALF_W) * (5 + power * 9);

  // Plan keeper dive
  const dive = planKeeperDive({
    targetSvg: { x: sx, y: sy },
    keeper: k,
    steadyHoldSec,
    zoneCounts,
    leanX,
    prevAimX,
    rng,
  });

  // 1. Check woodwork collision first (posts + crossbar)
  const ballPt: Vec2 = { x: sx, y: sy };
  const hitLeftPost = distToSegment(ballPt, { x: POST_L, y: BAR }, { x: POST_L, y: GROUND });
  const hitRightPost = distToSegment(ballPt, { x: POST_R, y: BAR }, { x: POST_R, y: GROUND });
  const hitBar = distToSegment(ballPt, { x: POST_L, y: BAR }, { x: POST_R, y: BAR });
  const postHitR = POST_THICK + BALL_R_GOAL;

  const nearestWood =
    hitBar.dist <= hitLeftPost.dist && hitBar.dist <= hitRightPost.dist
      ? { kind: "bar" as const, ...hitBar }
      : hitLeftPost.dist <= hitRightPost.dist
        ? { kind: "left" as const, ...hitLeftPost }
        : { kind: "right" as const, ...hitRightPost };

  const insideFrame = sx > POST_L && sx < POST_R && sy > BAR;
  const insidePostEdge = sx > POST_L + 1.2 && sx < POST_R - 1.2 && sy > BAR + 1.2;

  let result: ShotResult;
  let tag: ShotTag | undefined;
  let inOffWoodwork = false;
  let woodworkPoint: Vec2 | undefined;
  let saveContact: Vec2 | undefined;
  let afterVel = { x: targetWx * 0.25, y: 15, z: 0.7 };

  const hitWoodwork = nearestWood.dist < postHitR;
  if (hitWoodwork && !insidePostEdge) {
    // Rattled the outside/front of woodwork -> bounces away!
    woodworkPoint = nearestWood.closest;
    result = "post";
    const outX =
      nearestWood.kind === "left"
        ? -95 - power * 60
        : nearestWood.kind === "right"
          ? 95 + power * 60
          : targetWx * 0.4;
    const outY = nearestWood.kind === "bar" ? 110 + power * 80 : 65 + power * 45;
    afterVel = { x: outX, y: outY, z: -0.55 };
  } else if (!insideFrame) {
    if (sy <= BAR) {
      result = "over";
      if (power > SWEET_MAX) tag = "blazed";
      afterVel = { x: targetWx * 0.5, y: 95 + power * 80, z: 1.5 };
    } else {
      result = "wide";
      afterVel = { x: targetWx * 0.75 + Math.sign(targetWx) * 40, y: 20, z: 1.4 };
    }
  } else {
    // Ball is on target (including glancing inside post/crossbar): check keeper collision BEFORE awarding a goal
    const saveCheck = checkKeeperSave(ballPt, dive, T, k);
    if (saveCheck.saved) {
      result = "saved";
      saveContact = saveCheck.contact;
      if (saveCheck.fingertip) tag = "fingertip";
      else if (dive.reason === "read") tag = "read";
      else if (dive.reason === "again") tag = "again";

      // Deflect cleanly outward away from the keeper's gloves
      const awayX = (sx - saveCheck.contact.x) * 4.5 + (dive.dir !== 0 ? dive.dir * 90 : Math.sign(targetWx || 1) * 70);
      const awayY = (saveCheck.fingertip ? 95 : 55) + power * 55;
      afterVel = { x: awayX, y: awayY, z: -0.45 - power * 0.25 };
    } else if (hitWoodwork && insidePostEdge) {
      // Beat the keeper AND glanced the inside of the post or underside of the crossbar -> IN OFF THE WOODWORK!
      woodworkPoint = nearestWood.closest;
      result = "goal";
      inOffWoodwork = true;
      tag = "in-off-post";
      const kickInX = nearestWood.kind === "left" ? 85 : nearestWood.kind === "right" ? -85 : targetWx * 0.15;
      const kickInY = nearestWood.kind === "bar" ? -95 : -20;
      afterVel = { x: kickInX, y: kickInY, z: 0.85 };
    } else {
      result = "goal";
      const isTopBins = Math.abs(targetWx) > HALF_W - 34 && targetWy > GOAL_H - 36;
      const isPanenka = Math.abs(targetWx) < 28 && power < 0.48 && dive.dir !== 0;
      if (dive.reason === "feint") tag = "feint";
      else if (isPanenka) tag = "panenka";
      else if (isTopBins) tag = "top-bins";
      // Carry momentum into the back of the net
      afterVel = { x: targetWx * 0.12, y: Math.max(-40, (targetWy - 40) * 0.3), z: 0.9 + power * 0.5 };
    }
  }

  return {
    impactSvg: { x: sx, y: sy },
    targetWx,
    targetWy,
    power,
    flightTime: T,
    curlX,
    result,
    tag,
    inOffWoodwork,
    woodworkPoint,
    saveContact,
    dive,
    afterVel,
    spinDegPerSec: (Math.sign(targetWx || 1) * 420 + 260) * (0.6 + power * 0.9),
  };
}

export interface BallSample {
  wx: number;
  wy: number;
  wz: number;
  rotDeg: number;
  /** Net impact impulse [0..1] when ball hits net */
  netHit: number;
}

/**
 * Sample the ball's 3D world position at any elapsed time `t >= 0` after strike.
 * Seamless parabolic flight for `t <= T`, followed by physical net-catch / turf-bounce / parry-ricochet.
 */
export function sampleBallAt(shot: ShotOutcome, t: number): BallSample {
  const T = shot.flightTime;
  if (t <= T) {
    const u = Math.max(0, t / T);
    // Parabolic vertical motion that starts at (0, 0, 0) and hits (targetWx, targetWy, 1) at t = T
    const vy0 = (shot.targetWy + 0.5 * GRAVITY * T * T) / T;
    const wy = Math.max(0, vy0 * t - 0.5 * GRAVITY * t * t);
    const wx = shot.targetWx * u + shot.curlX * 4 * u * (1 - u);
    return {
      wx,
      wy,
      wz: u,
      rotDeg: t * shot.spinDegPerSec,
      netHit: 0,
    };
  }

  // Post-impact simulation (t > T) using tiny fixed substeps for rock-solid bouncing
  const dtTotal = Math.min(1.4, t - T);
  const steps = Math.max(1, Math.ceil(dtTotal / 0.016));
  const dt = dtTotal / steps;

  let wx = shot.targetWx;
  let wy = shot.targetWy;
  let wz = 1.0;
  let vx = shot.afterVel.x;
  let vy = shot.afterVel.y;
  let vz = shot.afterVel.z;
  let netHit = 0;

  for (let i = 0; i < steps; i++) {
    wx += vx * dt;
    wy += vy * dt;
    wz += vz * dt;
    vy -= GRAVITY * dt;

    if (shot.result === "goal") {
      // Back & side net containment with soft damping
      if (wz > NET_Z) {
        wz = NET_Z;
        if (vz > 0) {
          netHit = Math.max(netHit, Math.min(1, vz * 0.9));
          vz = -vz * 0.14;
          vx *= 0.35;
          vy *= 0.32;
        }
      }
      const sideLimit = HALF_W - 6;
      if (Math.abs(wx) > sideLimit) {
        wx = Math.sign(wx) * sideLimit;
        vx = -vx * 0.25;
      }
      if (wy > GOAL_H - 6) {
        wy = GOAL_H - 6;
        if (vy > 0) vy = -vy * 0.2;
      }
      // Bounce inside the goal turf
      if (wy < 0) {
        wy = 0;
        if (Math.abs(vy) > 18) vy = -vy * 0.42;
        else vy = 0;
        vx *= 0.88;
        vz *= 0.85;
      }
    } else if (shot.result === "saved" || shot.result === "post") {
      // Bounce back onto the penalty area turf
      if (wy < 0) {
        wy = 0;
        if (Math.abs(vy) > 22) vy = -vy * 0.48;
        else vy = 0;
        vx *= 0.86;
        vz *= 0.86;
      }
      // Clamp wz so deflected ball doesn't fly behind the camera
      if (wz < -0.25) {
        wz = -0.25;
        vz = 0;
      }
    } else {
      // Over / Wide: keeps flying into the stands depth
      if (wy < 0) {
        wy = 0;
        vy = -vy * 0.45;
      }
    }
  }

  return {
    wx,
    wy,
    wz,
    rotDeg: T * shot.spinDegPerSec + dtTotal * shot.spinDegPerSec * 0.45,
    netHit,
  };
}

import { describe, expect, it } from "vitest";
import {
  aimSpread,
  BALL_R_GOAL,
  BAR,
  chargePowerAt,
  checkKeeperSave,
  CX,
  flightDuration,
  GOAL_H,
  GROUND,
  KEEPERS,
  overhitLift,
  planKeeperDive,
  POST_L,
  POST_R,
  projectBall,
  resolveShot,
  sampleBallAt,
  SPOT_Y,
  SWEET_MAX,
  SWEET_MIN,
} from "@/lib/penalty";

const keeper = (id: string) => KEEPERS.find((k) => k.id === id)!;

describe("penalty projection & flight physics", () => {
  it("projects penalty spot and goal line accurately", () => {
    const spot = projectBall(0, 0, 0);
    expect(spot.x).toBeCloseTo(CX, 2);
    expect(spot.gy).toBeCloseTo(SPOT_Y, 2);

    const line = projectBall(0, 0, 1);
    expect(line.x).toBeCloseTo(CX, 2);
    expect(line.gy).toBeCloseTo(GROUND, 2);
    expect(line.r).toBeCloseTo(BALL_R_GOAL, 2);
  });

  it("arrives at the exact target at t = flightTime and bounces inside the net on a goal", () => {
    const shot = resolveShot({
      aimSvg: { x: POST_L + 16, y: BAR + 14 },
      power: 0.74,
      kickIdx: 0,
      keeper: keeper("martinez"),
      steadyHoldSec: 0.3,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: POST_R - 20, // feint -> keeper dives right, guaranteed goal
      reducedMotion: true,
      rng: () => 0.0,
    });

    expect(shot.result).toBe("goal");
    const atLine = sampleBallAt(shot, shot.flightTime);
    expect(atLine.wz).toBeCloseTo(1, 3);
    expect(atLine.wx).toBeCloseTo(shot.targetWx, 2);
    expect(atLine.wy).toBeCloseTo(shot.targetWy, 2);

    // After hitting the net, ball slows and drops inside the goal
    const settled = sampleBallAt(shot, shot.flightTime + 0.9);
    expect(settled.wz).toBeLessThanOrEqual(1.27);
    expect(settled.wy).toBeLessThan(shot.targetWy);
  });

  it("makes higher power shots arrive meaningfully faster and overhit shots lift upward", () => {
    expect(flightDuration(0.8)).toBeLessThan(flightDuration(0.3));
    expect(overhitLift(SWEET_MAX)).toBe(0);
    expect(overhitLift(0.98)).toBeGreaterThan(15);
    expect(aimSpread(0.7, 0, keeper("martinez"))).toBeLessThan(aimSpread(0.98, 0, keeper("martinez")));
  });

  it("oscillates charge power smoothly between 0 and 1", () => {
    expect(chargePowerAt(0)).toBe(0);
    expect(chargePowerAt(0.575)).toBeCloseTo(0.5, 2);
    expect(chargePowerAt(1.15)).toBeCloseTo(1, 2);
    expect(chargePowerAt(2.3)).toBeCloseTo(0, 2);
  });
});

describe("penalty collision & keeper mind games", () => {
  it("allows scoring cleanly into top corners with sweet-spot pace", () => {
    const shot = resolveShot({
      aimSvg: { x: POST_L + 12, y: BAR + 11 },
      power: 0.76,
      kickIdx: 0,
      keeper: keeper("martinez"),
      steadyHoldSec: 0.2,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: null,
      reducedMotion: true,
      rng: () => 0.0, // even if keeper guesses left
    });
    expect(shot.result).toBe("goal");
  });

  it("detects feints and sends the keeper the wrong way", () => {
    const dive = planKeeperDive({
      targetSvg: { x: POST_R - 22, y: BAR + 30 },
      keeper: keeper("buffon"),
      steadyHoldSec: 0.15,
      zoneCounts: [0, 0, 0],
      leanX: -10,
      prevAimX: POST_L + 24,
      rng: () => 0.5,
    });
    expect(dive.reason).toBe("feint");
    expect(dive.dir).toBe(-1); // dived left while ball goes right!
  });

  it("lets Buffon read steady holds much earlier than Courtois", () => {
    const buffonDive = planKeeperDive({
      targetSvg: { x: POST_L + 30, y: BAR + 45 },
      keeper: keeper("buffon"),
      steadyHoldSec: 1.1,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: POST_L + 30,
      rng: () => 0.99,
    });
    const courtoisDive = planKeeperDive({
      targetSvg: { x: POST_L + 30, y: BAR + 45 },
      keeper: keeper("courtois"),
      steadyHoldSec: 1.1,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: POST_L + 30,
      rng: () => 0.99,
    });
    expect(buffonDive.reason).toBe("read");
    expect(buffonDive.dir).toBe(-1);
    expect(courtoisDive.reason).not.toBe("read");
  });

  it("produces deterministic saves when hitting straight at a keeper, and never saves when diving the wrong way", () => {
    const standingPlan = {
      dir: 0 as const,
      high: false,
      startX: 0,
      targetX: 0,
      targetY: -4,
      targetRot: 0,
      reactDelay: 0.05,
      diveDuration: 0.4,
      reach: 6,
      reason: "guess" as const,
    };
    expect(checkKeeperSave({ x: CX, y: GROUND - 45 }, standingPlan, 0.45, keeper("alisson")).saved).toBe(true);

    const wrongWayPlan = {
      dir: 1 as const,
      high: true,
      startX: 0,
      targetX: 40,
      targetY: -20,
      targetRot: 50,
      reactDelay: 0.05,
      diveDuration: 0.44,
      reach: 6,
      reason: "feint" as const,
    };
    expect(checkKeeperSave({ x: POST_L + 22, y: BAR + 24 }, wrongWayPlan, 0.42, keeper("martinez")).saved).toBe(false);
  });

  it("detects woodwork misses and in-off-the-post goals cleanly", () => {
    const outerPost = resolveShot({
      aimSvg: { x: POST_L - 1, y: BAR + 40 },
      power: 0.65,
      kickIdx: 0,
      keeper: keeper("martinez"),
      steadyHoldSec: 0.2,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: null,
      reducedMotion: true,
      rng: () => 0.0,
    });
    expect(outerPost.result).toBe("post");

    const innerPost = resolveShot({
      aimSvg: { x: POST_L + 4, y: BAR + 40 },
      power: 0.65,
      kickIdx: 0,
      keeper: keeper("martinez"),
      steadyHoldSec: 0.2,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: null,
      reducedMotion: true,
      rng: () => 0.0,
    });
    expect(innerPost.result).toBe("goal");
    expect(innerPost.inOffWoodwork).toBe(true);
    expect(innerPost.tag).toBe("in-off-post");
  });

  it("classifies over and wide shots accurately", () => {
    const over = resolveShot({
      aimSvg: { x: CX, y: BAR - 14 },
      power: 0.95,
      kickIdx: 0,
      keeper: keeper("martinez"),
      steadyHoldSec: 0.2,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: null,
      reducedMotion: true,
      rng: () => 0.0,
    });
    expect(over.result).toBe("over");

    const wide = resolveShot({
      aimSvg: { x: POST_R + 18, y: GROUND - 40 },
      power: SWEET_MIN + 0.1,
      kickIdx: 0,
      keeper: keeper("martinez"),
      steadyHoldSec: 0.2,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: null,
      reducedMotion: true,
      rng: () => 0.0,
    });
    expect(wide.result).toBe("wide");
  });

  it("recognizes Panenka chips down the middle when keeper dives away", () => {
    const panenka = resolveShot({
      aimSvg: { x: CX, y: BAR + GOAL_H * 0.48 },
      power: 0.34,
      kickIdx: 0,
      keeper: keeper("martinez"),
      steadyHoldSec: 0.2,
      zoneCounts: [0, 0, 0],
      leanX: 0,
      prevAimX: POST_L + 20, // feint left -> keeper dives left, leaving middle open!
      reducedMotion: true,
      rng: () => 0.0,
    });
    expect(panenka.result).toBe("goal");
    expect(panenka.dive.dir).toBe(-1);
  });

  it("lets a keeper covering center save shots tucked just under the crossbar", () => {
    let saves = 0;
    for (let i = 0; i < 30; i++) {
      let s = (i + 1) * 9301 + 49297;
      const rng = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
      const shot = resolveShot({
        aimSvg: { x: CX, y: BAR + 4 },
        power: 0.65,
        kickIdx: 0,
        keeper: keeper("alisson"),
        steadyHoldSec: 0.4,
        zoneCounts: [0, 3, 0],
        leanX: 0,
        prevAimX: CX,
        reducedMotion: true,
        rng,
      });
      if (shot.result === "saved") saves++;
    }
    expect(saves).toBeGreaterThan(0);
  });
});

import { useId } from "react";

/**
 * Modern football stadium bowl behind the hero: sweeping three-tier stands (lower bowl,
 * club/executive skybox level, upper bowl), radial staircases, recessed vomitory tunnels,
 * cantilevered truss roof canopy, roof-lip floodlight banks with soft volumetric night haze,
 * and subtle glowing LED tier ribbons.
 *
 * Perspective matches MomentTunnel: far and compact in the centre, rising and sweeping closer
 * towards the screen edges. Pure deterministic SVG + subtle CSS atmosphere (zero JS loop).
 */

const VB_W = 1600;
const VB_H = 900;
const CX = VB_W / 2;
const Y0 = 535; // pitch / horizon reference line

/** Perspective scale factor at normalized horizontal coordinate u = (x - CX) / CX. */
const scale = (u: number) => 1 + 1.15 * u * u + 0.25 * u * u * u * u;

/** Projected screen y for horizontal coordinate x and architectural elevation h above horizon. */
const yAt = (x: number, h: number) => {
  const u = (x - CX) / CX;
  return Y0 - h * scale(u);
};

/** Slight outward radial splay as architectural elements climb up the raked stadium bowl. */
const xAt = (xBase: number, h: number) => CX + (xBase - CX) * (1 + 0.00052 * h);

/** Point on the 3D-projected stadium bowl at base x and elevation h. */
const pt = (xBase: number, h: number): [number, number] => {
  const x = xAt(xBase, h);
  return [x, yAt(x, h)];
};

const f1 = (n: number) => n.toFixed(1);

/** Continuous horizontal curve across the entire bowl at elevation h. */
function arcPath(h: number, xMin = -180, xMax = VB_W + 180, step = 16): string {
  let d = "";
  for (let x = xMin; x <= xMax; x += step) {
    d += `${d ? "L" : "M"}${f1(x)} ${f1(yAt(x, h))}`;
  }
  return d;
}

/** Closed curved band polygon between elevations hBot and hTop. */
function bandPath(hBot: number, hTop: number, xMin = -180, xMax = VB_W + 180, step = 20): string {
  let top = "";
  let bot = "";
  for (let x = xMin; x <= xMax; x += step) {
    top += `${top ? "L" : "M"}${f1(x)} ${f1(yAt(x, hTop))}`;
    bot = `L${f1(x)} ${f1(yAt(x, hBot))}` + bot;
  }
  return `${top}${bot}Z`;
}

/** Curved quad between base x0..x1 and elevations h0..h1 (follows radial splay and tier curvature). */
function cellQuad(x0: number, x1: number, h0: number, h1: number): string {
  const [ax, ay] = pt(x0, h1);
  const [bx, by] = pt(x1, h1);
  const [cx, cy] = pt(x1, h0);
  const [dx, dy] = pt(x0, h0);
  const mxTop = (ax + bx) / 2;
  const mxBot = (dx + cx) / 2;
  return (
    `M${f1(ax)} ${f1(ay)}` +
    `Q${f1(mxTop)} ${f1(yAt(mxTop, h1))} ${f1(bx)} ${f1(by)}` +
    `L${f1(cx)} ${f1(cy)}` +
    `Q${f1(mxBot)} ${f1(yAt(mxBot, h0))} ${f1(dx)} ${f1(dy)}Z`
  );
}

interface Floodlight {
  x: number;
  y: number;
  angle: number;
  width: number;
  beamPoly: string;
  group: "a" | "b";
  visible: boolean;
}

function buildStadium() {
  // Symmetrical bay edges stepping outward from a centred bay (widening in perspective).
  const halfCenter = 36;
  const rightEdges: number[] = [CX + halfCenter];
  while (rightEdges[rightEdges.length - 1] < VB_W + 260) {
    const prev = rightEdges[rightEdges.length - 1];
    const u = (prev - CX) / CX;
    rightEdges.push(prev + 70 * scale(u));
  }
  const bays = [
    ...rightEdges
      .slice()
      .reverse()
      .map((x) => 2 * CX - x),
    ...rightEdges,
  ];

  // Structural tier bands
  const bands = {
    pitchBoard: bandPath(-20, 0),
    lowerBowl: bandPath(0, 118),
    lowerFascia: bandPath(118, 136),
    clubDeck: bandPath(136, 166),
    skyboxBand: bandPath(166, 212),
    upperFascia: bandPath(212, 226),
    upperBowl: bandPath(226, 372),
    roofCanopy: bandPath(372, 442),
  };

  // Stepped seating rows (split into front/mid/back luminance groups for natural overhead lighting)
  let rowsBright = "";
  let rowsMid = "";
  let rowsDim = "";
  let crowdStripes = "";

  // Lower tier: 13 rows (h = 8..110)
  for (let i = 0; i < 13; i++) {
    const h = 8 + i * 8.5;
    const p = arcPath(h);
    if (i < 5) rowsBright += p;
    else if (i < 9) rowsMid += p;
    else rowsDim += p;
    if (i % 2 === 1 && i < 12) crowdStripes += arcPath(h + 2.5);
  }

  // Club tier: 4 rows (h = 141..161)
  for (let i = 0; i < 4; i++) {
    const h = 141 + i * 6.5;
    rowsMid += arcPath(h);
  }

  // Upper tier: 15 rows (h = 234..364)
  for (let i = 0; i < 15; i++) {
    const h = 234 + i * 9.2;
    const p = arcPath(h);
    if (i < 5) rowsBright += p;
    else if (i < 10) rowsMid += p;
    else rowsDim += p;
    if (i % 2 === 0 && i < 13) crowdStripes += arcPath(h + 2.8);
  }

  // Architectural tier rim & fascia edges
  const tierEdges = [0, 118, 136, 166, 212, 226, 372].map((h) => arcPath(h)).join("");
  const roofOculus = arcPath(442);
  const roofPurlins = [388, 408, 426].map((h) => arcPath(h)).join("");

  // Glowing LED ribbon centre-lines
  const ribbonMain = arcPath(127);
  const ribbonUpper = arcPath(219);
  const ribbonPitch = arcPath(-10);

  // Radial staircase aisles, handrails, vomitories, executive skyboxes, and roof trusses
  let aisleFills = "";
  let aisleRails = "";
  let vomitoryDark = "";
  let vomitoryGlow = "";
  let vomitoryLintels = "";
  let skyboxMullions = "";
  let skyboxLit = "";
  let roofTrusses = "";
  let roofSubRibs = "";

  for (let i = 0; i < bays.length; i++) {
    const xBase = bays[i];
    const u = (xBase - CX) / CX;
    const aisleHalf = 3.2 * scale(u);

    // Lower tier radial staircase
    aisleFills += cellQuad(xBase - aisleHalf, xBase + aisleHalf, 2, 117);
    const [la0, ly0] = pt(xBase - aisleHalf, 2);
    const [la1, ly1] = pt(xBase - aisleHalf, 117);
    const [ra0, ry0] = pt(xBase + aisleHalf, 2);
    const [ra1, ry1] = pt(xBase + aisleHalf, 117);
    aisleRails += `M${f1(la0)} ${f1(ly0)}L${f1(la1)} ${f1(ly1)}M${f1(ra0)} ${f1(ry0)}L${f1(ra1)} ${f1(ry1)}`;

    // Club tier radial divider
    aisleFills += cellQuad(xBase - aisleHalf * 0.8, xBase + aisleHalf * 0.8, 137, 165);

    // Upper tier radial staircase
    aisleFills += cellQuad(xBase - aisleHalf * 0.9, xBase + aisleHalf * 0.9, 227, 371);
    const [ua0, uy0] = pt(xBase - aisleHalf * 0.9, 227);
    const [ua1, uy1] = pt(xBase - aisleHalf * 0.9, 371);
    const [ub0, vy0] = pt(xBase + aisleHalf * 0.9, 227);
    const [ub1, vy1] = pt(xBase + aisleHalf * 0.9, 371);
    aisleRails += `M${f1(ua0)} ${f1(uy0)}L${f1(ua1)} ${f1(uy1)}M${f1(ub0)} ${f1(vy0)}L${f1(ub1)} ${f1(vy1)}`;

    // Primary cantilevered roof truss at each bay column
    const [tx0, ty0] = pt(xBase, 372);
    const [tx1, ty1] = pt(xBase, 442);
    roofTrusses += `M${f1(tx0)} ${f1(ty0)}L${f1(tx1)} ${f1(ty1)}`;
  }

  // Per-bay architectural features: vomitories, executive boxes, secondary roof ribs
  const midIdx = Math.floor((bays.length - 1) / 2);
  for (let i = 0; i < bays.length - 1; i++) {
    const x0 = bays[i];
    const x1 = bays[i + 1];
    const xm = (x0 + x1) / 2;
    const w = x1 - x0;
    const distFromMid = Math.abs(i - midIdx);

    // Secondary slender roof rib at bay midpoint
    const [rx0, ry0] = pt(xm, 372);
    const [rx1, ry1] = pt(xm, 442);
    roofSubRibs += `M${f1(rx0)} ${f1(ry0)}L${f1(rx1)} ${f1(ry1)}`;

    // Executive skybox glass mullions (3 panes per bay)
    for (let m = 0; m < 3; m++) {
      const mx = x0 + (w * (m + 1)) / 3;
      const [s0, sy0] = pt(mx, 166);
      const [s1, sy1] = pt(mx, 212);
      if (m < 2) skyboxMullions += `M${f1(s0)} ${f1(sy0)}L${f1(s1)} ${f1(sy1)}`;
    }
    // Select softly lit hospitality suites (deterministic pattern, subtle and live)
    const boxSeed = (i * 7 + 3) % 5;
    if (boxSeed === 0 || boxSeed === 2) {
      const bx0 = x0 + w * 0.08;
      const bx1 = x0 + w * 0.62;
      skyboxLit += cellQuad(bx0, bx1, 171, 206);
    } else if (boxSeed === 3) {
      const bx0 = x0 + w * 0.36;
      const bx1 = x1 - w * 0.08;
      skyboxLit += cellQuad(bx0, bx1, 171, 206);
    }

    // Lower tier vomitory portals (classic rectangular tunnel entrances in evenly alternating bays)
    if (distFromMid % 2 === 0) {
      const vl = xm - w * 0.19;
      const vr = xm + w * 0.19;
      vomitoryDark += cellQuad(vl, vr, 44, 74);
      vomitoryGlow += cellQuad(vl + w * 0.02, vr - w * 0.02, 65, 73);
      const [llx, lly] = pt(vl - w * 0.03, 74);
      const [lrx, lry] = pt(vr + w * 0.03, 74);
      vomitoryLintels += `M${f1(llx)} ${f1(lly)}L${f1(lrx)} ${f1(lry)}`;
    }

    // Upper tier vomitories (staggered relative to lower tier)
    if (distFromMid % 2 === 1) {
      const vl = xm - w * 0.16;
      const vr = xm + w * 0.16;
      vomitoryDark += cellQuad(vl, vr, 260, 286);
      vomitoryGlow += cellQuad(vl + w * 0.02, vr - w * 0.02, 279, 285);
      const [llx, lly] = pt(vl - w * 0.025, 286);
      const [lrx, lry] = pt(vr + w * 0.025, 286);
      vomitoryLintels += `M${f1(llx)} ${f1(lly)}L${f1(lrx)} ${f1(lry)}`;
    }
  }

  // Roof-lip floodlight clusters and soft downward volumetric cones converging subtly toward pitch
  // 6 visible pods along the curved inner oculus rim + 2 outer wing banks casting soft diagonal air
  const lightUs = [-0.58, -0.4, -0.26, -0.11, 0.11, 0.26, 0.4, 0.58];
  const floodlights: Floodlight[] = lightUs.map((u, idx) => {
    const x = CX + u * CX;
    const h = 434;
    const y = yAt(x, h);
    // Tangent angle of the roof curve at x
    const dy = yAt(x + 12, h) - yAt(x - 12, h);
    const angle = (Math.atan2(dy, 24) * 180) / Math.PI;
    const w = 36 * scale(u);

    // Soft cone aimed subtly inward toward pitch center (CX, 680)
    const targetX = CX + (x - CX) * 0.36;
    const targetY = 690;
    const spread = 145 + Math.abs(u) * 185;
    const beamPoly = `${f1(x - w * 0.5)},${f1(y + 2)} ${f1(x + w * 0.5)},${f1(y + 2)} ${f1(targetX + spread)},${f1(targetY)} ${f1(targetX - spread)},${f1(targetY)}`;

    return {
      x,
      y,
      angle,
      width: w,
      beamPoly,
      group: idx % 2 === 0 ? "a" : "b",
      visible: y > -18,
    };
  });

  return {
    bands,
    rowsBright,
    rowsMid,
    rowsDim,
    crowdStripes,
    tierEdges,
    roofOculus,
    roofPurlins,
    ribbonMain,
    ribbonUpper,
    ribbonPitch,
    aisleFills,
    aisleRails,
    vomitoryDark,
    vomitoryGlow,
    vomitoryLintels,
    skyboxMullions,
    skyboxLit,
    roofTrusses,
    roofSubRibs,
    floodlights,
  };
}

const STADIUM = buildStadium();

export function StadiumBackdrop({ className = "" }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <div aria-hidden className={`pointer-events-none overflow-hidden ${className}`}>
      {/* Night-sky atmospheric stadium dome: subtle cool-chalk matchday light spill above the open roof */}
      <div
        className="stadium-sky absolute inset-0"
        style={{
          background:
            "radial-gradient(92% 48% at 50% -4%, rgba(218,230,248,0.18) 0%, rgba(188,204,228,0.065) 36%, rgba(12,15,20,0.42) 66%, #000 100%)",
        }}
      />

      {/* Soft overhead floodlight atmospheric wash drifting down into the arena bowl */}
      <div
        className="stadium-beam-a absolute inset-x-0 top-0 h-[72%]"
        style={{
          background:
            "radial-gradient(36% 42% at 24% 8%, rgba(226,236,252,0.085) 0%, transparent 72%), radial-gradient(36% 42% at 76% 8%, rgba(226,236,252,0.085) 0%, transparent 72%)",
        }}
      />

      {/* Soft pitch-level ambient bounce behind MomentTunnel horizon */}
      <div
        className="stadium-beam-b absolute inset-x-0 bottom-0 h-[58%]"
        style={{
          background:
            "radial-gradient(68% 40% at 50% 40%, rgba(232,238,248,0.085) 0%, rgba(241,239,233,0.028) 46%, transparent 78%)",
        }}
      />

      {/* Full architectural stadium bowl SVG */}
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMin slice"
        className="absolute inset-0 size-full opacity-80 sm:opacity-100"
        style={{
          // Fade gracefully into black below the pitch horizon so MomentTunnel cards own the foreground
          maskImage: "linear-gradient(to bottom, #000 0%, #000 58%, rgba(0,0,0,0.38) 74%, transparent 90%)",
          WebkitMaskImage: "linear-gradient(to bottom, #000 0%, #000 58%, rgba(0,0,0,0.38) 74%, transparent 90%)",
        }}
      >
        <defs>
          {/* Volumetric floodlight cone falloff (pure broadcast white -> cool night air -> transparent) */}
          <linearGradient id={`${uid}-beam`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f7f9fd" stopOpacity="0.24" />
            <stop offset="26%" stopColor="#dce8f8" stopOpacity="0.095" />
            <stop offset="65%" stopColor="#cfdcf0" stopOpacity="0.032" />
            <stop offset="100%" stopColor="#cfdcf0" stopOpacity="0" />
          </linearGradient>

          {/* Underside shading for the cantilevered roof canopy */}
          <linearGradient id={`${uid}-roof`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dce6f4" stopOpacity="0.1" />
            <stop offset="55%" stopColor="#9aa8bc" stopOpacity="0.035" />
            <stop offset="100%" stopColor="#050608" stopOpacity="0.42" />
          </linearGradient>

          {/* Subtle LED fascia ribbon gradient (natural chalk-white with soft luminous center) */}
          <linearGradient id={`${uid}-ribbon`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#dce6f5" stopOpacity="0.28" />
            <stop offset="25%" stopColor="#f1efe9" stopOpacity="0.62" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.78" />
            <stop offset="75%" stopColor="#f1efe9" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#dce6f5" stopOpacity="0.28" />
          </linearGradient>

          {/* Pitch-side perimeter LED glow (subtle warm-chalk matchday edge) */}
          <linearGradient id={`${uid}-pitch`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#c8d8ee" stopOpacity="0.22" />
            <stop offset="30%" stopColor="#f1efe9" stopOpacity="0.58" />
            <stop offset="50%" stopColor="#fff5e8" stopOpacity="0.72" />
            <stop offset="70%" stopColor="#f1efe9" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#c8d8ee" stopOpacity="0.22" />
          </linearGradient>

          <filter id={`${uid}-blur-beam`} x="-25%" y="-15%" width="150%" height="140%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
          <filter id={`${uid}-blur-glow`} x="-10%" y="-100%" width="120%" height="300%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <filter id={`${uid}-blur-pod`} x="-90%" y="-90%" width="280%" height="280%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>

        {/* 1. TIER BOWL MASSING (depth hierarchy between stands, fascias, skyboxes, and canopy) */}
        <path d={STADIUM.bands.upperBowl} fill="#e6ebf2" fillOpacity={0.032} />
        <path d={STADIUM.bands.skyboxBand} fill="#030406" fillOpacity={0.86} />
        <path d={STADIUM.bands.clubDeck} fill="#e8ecf2" fillOpacity={0.04} />
        <path d={STADIUM.bands.lowerBowl} fill="#e8ecf2" fillOpacity={0.036} />
        <path d={STADIUM.bands.upperFascia} fill="#f1efe9" fillOpacity={0.055} />
        <path d={STADIUM.bands.lowerFascia} fill="#f1efe9" fillOpacity={0.068} />
        <path d={STADIUM.bands.pitchBoard} fill="#0c0d10" fillOpacity={0.92} />

        {/* 2. STEPPED SEATING ROWS & SUBTLE OCCUPIED CROWD TEXTURE */}
        <path d={STADIUM.rowsDim} fill="none" stroke="#e8edf5" strokeOpacity={0.05} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={STADIUM.rowsMid} fill="none" stroke="#eef1f6" strokeOpacity={0.08} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={STADIUM.rowsBright} fill="none" stroke="#f1efe9" strokeOpacity={0.115} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path
          d={STADIUM.crowdStripes}
          fill="none"
          stroke="#f1efe9"
          strokeOpacity={0.075}
          strokeWidth={2.2}
          strokeDasharray="2 7 3 9 1.5 6"
          vectorEffect="non-scaling-stroke"
        />

        {/* 3. RADIAL STAIRCASE AISLES (cleaving the bowls into clean stadium sections) */}
        <path d={STADIUM.aisleFills} fill="#020305" fillOpacity={0.82} />
        <path d={STADIUM.aisleRails} fill="none" stroke="#f1efe9" strokeOpacity={0.085} strokeWidth={1} vectorEffect="non-scaling-stroke" />

        {/* 4. RECESSED VOMITORY TUNNELS (with faint warm concourse light spill at ceiling lip) */}
        <path d={STADIUM.vomitoryDark} fill="#020203" fillOpacity={0.95} />
        <path d={STADIUM.vomitoryGlow} fill="#ffebd2" fillOpacity={0.09} />
        <path d={STADIUM.vomitoryLintels} fill="none" stroke="#f1efe9" strokeOpacity={0.16} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />

        {/* 5. EXECUTIVE SKYBOXES & GLASS CONCOURSE */}
        <path d={STADIUM.skyboxLit} fill="#f5e7d0" fillOpacity={0.06} />
        <path d={STADIUM.skyboxMullions} fill="none" stroke="#e8ecf2" strokeOpacity={0.11} strokeWidth={1} vectorEffect="non-scaling-stroke" />

        {/* 6. ARCHITECTURAL TIER EDGES */}
        <path d={STADIUM.tierEdges} fill="none" stroke="#f1efe9" strokeOpacity={0.15} strokeWidth={1.1} vectorEffect="non-scaling-stroke" />

        {/* 7. CANTILEVERED ROOF CANOPY, RADIAL TRUSSES & OCULUS RIM */}
        <path d={STADIUM.bands.roofCanopy} fill={`url(#${uid}-roof)`} />
        <path d={STADIUM.roofSubRibs} fill="none" stroke="#dce4f0" strokeOpacity={0.07} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={STADIUM.roofTrusses} fill="none" stroke="#eef2f8" strokeOpacity={0.15} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
        <path d={STADIUM.roofPurlins} fill="none" stroke="#dce4f0" strokeOpacity={0.1} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={STADIUM.roofOculus} fill="none" stroke="#f4f6fa" strokeOpacity={0.28} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />

        {/* 8. SUBTLE LUMINOUS FASCIA & PITCH-SIDE LED RIBBONS (the "live" stadium pulse) */}
        {/* Lower-middle fascia glow + crisp ribbon core */}
        <path
          d={STADIUM.ribbonMain}
          fill="none"
          stroke={`url(#${uid}-ribbon)`}
          strokeWidth={11}
          filter={`url(#${uid}-blur-glow)`}
          className="stadium-ribbon-glow"
          opacity={0.55}
        />
        <path d={STADIUM.ribbonMain} fill="none" stroke={`url(#${uid}-ribbon)`} strokeWidth={1.6} vectorEffect="non-scaling-stroke" opacity={0.72} />

        {/* Upper tier subtle fascia accent */}
        <path d={STADIUM.ribbonUpper} fill="none" stroke={`url(#${uid}-ribbon)`} strokeWidth={5} filter={`url(#${uid}-blur-glow)`} opacity={0.28} />
        <path d={STADIUM.ribbonUpper} fill="none" stroke="#f1efe9" strokeOpacity={0.24} strokeWidth={1} vectorEffect="non-scaling-stroke" />

        {/* Pitch-side perimeter LED board glow */}
        <path
          d={STADIUM.ribbonPitch}
          fill="none"
          stroke={`url(#${uid}-pitch)`}
          strokeWidth={16}
          filter={`url(#${uid}-blur-glow)`}
          className="stadium-ribbon-glow"
          opacity={0.48}
        />
        <path d={STADIUM.ribbonPitch} fill="none" stroke={`url(#${uid}-pitch)`} strokeWidth={1.9} vectorEffect="non-scaling-stroke" opacity={0.68} />

        {/* 9. VOLUMETRIC FLOODLIGHT CONES & ROOF-LIP LIGHT BANKS */}
        <g filter={`url(#${uid}-blur-beam)`}>
          {STADIUM.floodlights.map((fl, i) => (
            <polygon
              key={i}
              points={fl.beamPoly}
              fill={`url(#${uid}-beam)`}
              className={fl.group === "a" ? "stadium-beam-a" : "stadium-beam-b"}
            />
          ))}
        </g>

        {/* Visible floodlight fixtures perched neatly along the inner roof ring */}
        {STADIUM.floodlights
          .filter((fl) => fl.visible)
          .map((fl, i) => {
            const halfW = fl.width / 2;
            const cells = 5;
            return (
              <g key={i} transform={`translate(${f1(fl.x)} ${f1(fl.y)}) rotate(${f1(fl.angle)})`}>
                {/* Soft outer live stadium bloom around each light array */}
                <ellipse
                  cx={0}
                  cy={2}
                  rx={halfW * 1.85}
                  ry={16}
                  fill="#eef4ff"
                  fillOpacity={0.34}
                  filter={`url(#${uid}-blur-pod)`}
                  className={fl.group === "a" ? "stadium-beam-a" : "stadium-beam-b"}
                />
                {/* Dark fixture housing */}
                <rect x={-halfW} y={-3.5} width={fl.width} height={7} rx={1.5} fill="#0b0d11" stroke="#eef2f8" strokeOpacity={0.32} strokeWidth={0.8} />
                {/* Individual crisp LED floodlight bulbs */}
                {Array.from({ length: cells }, (_, c) => {
                  const cx = -halfW + ((c + 0.5) * fl.width) / cells;
                  return <circle key={c} cx={cx} cy={0} r={1.7} fill="#ffffff" fillOpacity={0.92} />;
                })}
              </g>
            );
          })}
      </svg>

      {/* Tailored readability scrim behind the hero headline/subhead so text stays razor-crisp
          while keeping the roof rim above, flanking stands left/right, and lower stands below clear */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(38% 26% at 50% 24%, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.34) 58%, transparent 100%)",
        }}
      />
    </div>
  );
}

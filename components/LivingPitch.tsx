"use client";
import { useEffect, useRef } from "react";
import { teamColors } from "@/lib/colors";
import { badgeUrl, clubKit, flagCode, flagUrl, paintBanner } from "@/lib/flags";
import { momentumAt, momentumLabel, tensionAt } from "@/lib/tension";
import { useMatch } from "@/lib/useMatch";
import type { TeamInfo } from "@/lib/bundle";
import type { Lang, Moment, Team } from "@/lib/types";

/*
 * The pitch as a cloth that reacts to the match.
 * - Each half wears its team's flag (the real one for a national team, a banner in its kit for a club) with its
 *   crest in the middle; the border between
 *   them sits where play is, with a ridge along it like a rug being shoved, and the end under
 *   pressure folds up.
 * - Where the match has event data it follows the ball: the team on the ball spreads up to it.
 * - Shots, chances and goals send a ripple out from where they happened, and the attacking side surges there.
 * - A goal floods the whole pitch in the scorer's flag for a few seconds.
 * - In a shootout the lean follows the penalty score; a kick that goes in floods the pitch briefly,
 *   a miss makes it sag and dims the kicker's side.
 *
 * Rendering: the surface (flags, mowing stripes, markings, glows) is painted flat into a 2D texture
 * every frame, so it stays sharp; WebGL then drapes it over the height field and lights it.
 */

const NU = 110, NV = 72;          // mesh vertices along the length and across
const L = 1.55, W = 1;            // world size, 105 x 68 m
const YAW = -0.5, ELEV = 0.62, D = 3.2;
const TW = 1280, TH = 826;        // surface texture, pitch-shaped
const BANDS = 12;                 // mowing stripes
const FPS = 30;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

const RIPPLE: Partial<Record<Moment["type"], number>> = {
  goal: 0.1, big_chance: 0.06, big_save: 0.055, penalty_kick: 0.05, shootout_kick: 0.045,
  penalty_awarded: 0.035, free_kick: 0.025, card: 0.02, offside: 0.015, handball: 0.02,
};

interface Ripple { u: number; v: number; at: number; amp: number }

type FlagArt = HTMLImageElement | HTMLCanvasElement;

/** A national team's real flag, or a banner painted from a club's kit (also the fallback if the flag won't load). */
function loadFlag(team: TeamInfo): Promise<FlagArt> {
  const banner = () => paintBanner(clubKit(team));
  const code = flagCode(team.name);
  if (!code) return Promise.resolve(banner());
  return new Promise((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // flagcdn sends CORS headers; without them WebGL can't use the texture
    img.onload = () => done(img);
    img.onerror = () => done(banner());
    img.src = flagUrl(code);
  });
}

/** A club's crest, from the bundle or looked up by name. Null if there isn't one or it won't load. */
async function loadCrest(team: TeamInfo): Promise<HTMLImageElement | null> {
  // a national team already wears its flag; its "crest" from the data provider is the flag again
  const badge = await badgeUrl(team);
  if (badge?.kind !== "crest") return null;
  const url = badge.url;
  return new Promise((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // the crest host sends CORS headers, so WebGL can use the pixels
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

/** Paint the markings in texture pixels. */
function markings(g: CanvasRenderingContext2D) {
  const sx = TW / 105, sy = TH / 68;
  g.save();
  g.scale(sx, sy);
  g.lineWidth = 0.32;
  g.strokeStyle = "rgba(255,255,255,0.9)";
  g.beginPath();
  g.rect(0.3, 0.3, 104.4, 67.4);
  g.moveTo(52.5, 0); g.lineTo(52.5, 68);
  g.moveTo(52.5 + 9.15, 34); g.ellipse(52.5, 34, 9.15, 9.15, 0, 0, Math.PI * 2);
  for (const end of [0, 1]) {
    const x = (v: number) => (end ? 105 - v : v);
    for (const [d, w] of [[16.5, 40.32], [5.5, 18.32]]) {
      g.moveTo(x(0), 34 - w / 2); g.lineTo(x(d), 34 - w / 2); g.lineTo(x(d), 34 + w / 2); g.lineTo(x(0), 34 + w / 2);
    }
    const a = Math.acos(5.5 / 9.15), cx = end ? 105 - 11 : 11;
    g.moveTo(cx + 9.15 * Math.cos(end ? Math.PI - a : -a), 34 + 9.15 * Math.sin(end ? Math.PI - a : -a));
    g.arc(cx, 34, 9.15, end ? Math.PI - a : -a, end ? Math.PI + a : a);
  }
  g.stroke();
  g.fillStyle = "rgba(255,255,255,0.9)";
  for (const x of [11, 52.5, 94]) { g.beginPath(); g.ellipse(x, 34, 0.35, 0.35, 0, 0, Math.PI * 2); g.fill(); }
  g.restore();
}

const VS = `
attribute vec2 a_uv; attribute float a_z; attribute vec3 a_n;
uniform vec2 u_size; uniform vec2 u_c; uniform float u_S; uniform vec4 u_rot;
varying vec2 v_uv; varying float v_lit;
void main() {
  float x = (a_uv.x - 0.5) * ${L.toFixed(3)}, y = (a_uv.y - 0.5) * ${W.toFixed(3)};
  float xr = x * u_rot.x - y * u_rot.y, yr = x * u_rot.y + y * u_rot.x;
  float d = yr * u_rot.z - a_z * u_rot.w, up = yr * u_rot.w + a_z * u_rot.z;
  float k = ${D.toFixed(2)} / (${D.toFixed(2)} + d);
  vec2 s = vec2(u_c.x + xr * k * u_S, u_c.y - up * k * u_S);
  gl_Position = vec4(s.x / u_size.x * 2.0 - 1.0, 1.0 - s.y / u_size.y * 2.0, d * 0.3, 1.0);
  vec3 l = normalize(vec3(-0.45, -0.35, 0.82));
  v_lit = 0.5 + 0.62 * max(0.0, dot(normalize(a_n), l));
  v_uv = a_uv;
}`;
const FS = `
precision mediump float;
uniform sampler2D u_tex; varying vec2 v_uv; varying float v_lit;
void main() { gl_FragColor = vec4(texture2D(u_tex, v_uv).rgb * v_lit, 1.0); }`;

export function LivingPitch({ matchT, latest, lang, pens }: { matchT: number; latest: Moment | null; lang: Lang; pens: Record<Team, number> | null }) {
  const mx = useMatch();
  const wrap = useRef<HTMLDivElement>(null);
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const shadowCanvas = useRef<HTMLCanvasElement>(null);
  // the draw loop reads these, so React re-renders never restart it
  const live = useRef({ m: 0, tension: 0, pens: null as Record<Team, number> | null, matchT: 0, at: 0, rate: 1 });
  useEffect(() => {
    // remember when matchT arrived, so the loop can run the ball forward between updates instead of stepping
    const prev = live.current, now = performance.now();
    const moved = matchT !== prev.matchT;
    const rate = !moved ? prev.rate : matchT > prev.matchT && matchT - prev.matchT < 10 && now > prev.at ? Math.min(3, (matchT - prev.matchT) / ((now - prev.at) / 1000)) : 0;
    live.current = { m: momentumAt(mx, matchT), tension: tensionAt(mx, matchT), pens, matchT, at: moved ? now : prev.at, rate };
  }, [mx, matchT, pens]);
  const fx = useRef({
    ripples: [] as Ripple[], nudge: 0,
    flood: null as null | { team: Team; at: number; hold: number },
    dim: null as null | { team: Team; at: number },
    surge: null as null | { b: number; at: number },
  });
  const flags = useRef<Partial<Record<Team, FlagArt>>>({});
  const crests = useRef<Partial<Record<Team, HTMLImageElement>>>({});
  const { home, away } = mx.info;
  // keyed on content, not object identity, so a re-render doesn't reload the flags
  const flagKey = JSON.stringify([home.name, home.color, home.kit, away.name, away.color, away.kit]);
  useEffect(() => {
    let dead = false;
    flags.current = {};
    crests.current = {};
    void Promise.all([loadFlag(home), loadFlag(away)]).then(([h, a]) => {
      if (!dead) flags.current = { home: h, away: a };
    });
    void Promise.all([loadCrest(home), loadCrest(away)]).then(([h, a]) => {
      if (!dead) crests.current = { ...(h && { home: h }), ...(a && { away: a }) };
    });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flagKey covers home and away
  }, [flagKey]);
  const seen = useRef<string | null | undefined>(undefined);

  // react to a moment that has just happened (not to the one that was already there on load, nor to old ones after a seek)
  useEffect(() => {
    const id = latest?.id ?? null;
    if (seen.current === undefined || !latest) { seen.current = id; return; }
    if (seen.current === id) return;
    seen.current = id;
    if (Math.abs(matchT - latest.matchT) > 90) return;
    const now = performance.now(), f = fx.current;
    const fresh = f.ripples.filter((r) => now - r.at < 8000);
    if (latest.type === "shootout_kick" && latest.team) {
      // every kick is at the same goal, so both teams' ripples start from one spot
      const scored = latest.outcome === "Goal";
      f.ripples = [...fresh, { u: 0.895, v: 0.5, at: now, amp: scored ? 0.08 : -0.07 }];
      if (scored) f.flood = { team: latest.team, at: now, hold: 2.5 };
      else f.dim = { team: latest.team, at: now };
      return;
    }
    const amp = RIPPLE[latest.type];
    const home = latest.team !== "away";
    if (amp) {
      const loc = latest.location ?? (latest.type === "goal" || latest.type.startsWith("penalty") ? [114, 40] : [60, 40]);
      const u = home ? loc[0] / 120 : 1 - loc[0] / 120, v = home ? loc[1] / 80 : 1 - loc[1] / 80;
      f.ripples = [...fresh, { u, v, at: now, amp }];
      // the attacking side rushes to where it happened
      if (latest.team && latest.type !== "goal") f.surge = { b: home ? Math.min(0.97, u + 0.05) : Math.max(0.03, u - 0.05), at: now };
    }
    if (latest.type === "goal" && latest.team) f.flood = { team: latest.team, at: now, hold: 6 };
    else if (latest.team && amp) f.nudge += (home ? 1 : -1) * Math.min(0.25, amp * 3.5);
  }, [latest, matchT]);

  useEffect(() => {
    const cv = glCanvas.current, sc = shadowCanvas.current, box = wrap.current;
    const gl = cv?.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: true });
    const sh = sc?.getContext("2d");
    if (!cv || !sc || !box || !gl || !sh) return;

    // --- GL setup ---
    const compile = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const N = (NU + 1) * (NV + 1);
    const uv = new Float32Array(N * 2), dyn = new Float32Array(N * 4); // dyn: z, nx, ny, nz
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const k = j * (NU + 1) + i; uv[k * 2] = i / NU; uv[k * 2 + 1] = j / NV; }
    const idx = new Uint16Array(NU * NV * 6);
    for (let j = 0, o = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const k = j * (NU + 1) + i;
      idx.set([k, k + 1, k + NU + 1, k + 1, k + NU + 2, k + NU + 1], o); o += 6;
    }
    const uvBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    const aUv = gl.getAttribLocation(prog, "a_uv"); gl.enableVertexAttribArray(aUv); gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
    const dynBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf); gl.bufferData(gl.ARRAY_BUFFER, dyn, gl.DYNAMIC_DRAW);
    const aZ = gl.getAttribLocation(prog, "a_z"), aN = gl.getAttribLocation(prog, "a_n");
    gl.enableVertexAttribArray(aZ); gl.vertexAttribPointer(aZ, 1, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aN); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 16, 4);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    gl.uniform4f(U("u_rot"), Math.cos(YAW), Math.sin(YAW), Math.cos(ELEV), Math.sin(ELEV));
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

    // --- surface texture ---
    const surf = document.createElement("canvas"); surf.width = TW; surf.height = TH;
    const g = surf.getContext("2d")!;
    const tc = teamColors(mx.info.home.color, mx.info.away.color);
    const paint = (team: Team, x0: number, x1: number) => {
      if (x1 <= x0) return;
      const img = flags.current[team];
      // texture row 0 is the near touchline, so pictures are drawn upside down to read the right way up
      g.save(); g.translate(0, TH); g.scale(1, -1);
      if (img) g.drawImage(img, x0, 0, x1 - x0, TH); // the flag stretches over the team's ground
      else { g.fillStyle = team === "home" ? tc.home : tc.away; g.fillRect(x0, 0, x1 - x0, TH); }
      // the crest sits in the middle of the team's ground, shrinking as its side gets squeezed
      const crest = crests.current[team];
      const size = Math.min(TH * 0.44, (x1 - x0) * 0.6);
      if (crest && size > TH * 0.12) {
        const ratio = crest.naturalWidth / crest.naturalHeight || 1;
        const cw = ratio >= 1 ? size : size * ratio, ch = ratio >= 1 ? size / ratio : size;
        g.shadowColor = "rgba(0,0,0,0.45)"; g.shadowBlur = TH * 0.03; g.shadowOffsetY = -TH * 0.01;
        g.globalAlpha = 0.92;
        g.drawImage(crest, (x0 + x1) / 2 - cw / 2, TH / 2 - ch / 2, cw, ch);
      }
      g.restore();
    };

    // --- projection (same maths as the shader, for fitting and the shadow) ---
    let w = 0, h = 0, S = 1, cx = 0, cy = 0;
    const cy0 = Math.cos(YAW), sy0 = Math.sin(YAW), ce = Math.cos(ELEV), se = Math.sin(ELEV);
    const project = (u: number, v: number, z: number) => {
      const x = (u - 0.5) * L, y = (v - 0.5) * W;
      const xr = x * cy0 - y * sy0, yr = x * sy0 + y * cy0;
      const d = yr * ce - z * se, up = yr * se + z * ce, k = D / (D + d);
      return [cx + xr * k * S, cy - up * k * S];
    };
    const fit = () => {
      const r = box.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      w = r.width; h = r.height;
      for (const c of [cv, sc]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      sh.setTransform(dpr, 0, 0, dpr, 0, 0);
      gl.viewport(0, 0, cv.width, cv.height);
      S = 1; cx = 0; cy = 0;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (const z of [0, 0.32]) {
        const [px, py] = project(u, v, z); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      S = Math.min((w * 0.9) / (x1 - x0), (h * 0.86) / (y1 - y0));
      cx = w / 2 - ((x0 + x1) / 2) * S; cy = h / 2 - ((y0 + y1) / 2) * S;
      gl.uniform2f(U("u_size"), w, h); gl.uniform2f(U("u_c"), cx, cy); gl.uniform1f(U("u_S"), S);
      // the shadow only moves when the box does
      sh.clearRect(0, 0, w, h);
      sh.filter = "blur(18px)"; sh.fillStyle = "rgba(0,0,0,0.8)"; sh.beginPath();
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const [px, py] = project(u, v, -0.07); sh.lineTo(px, py + 14); }
      sh.fill(); sh.filter = "none";
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box);
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(box);

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // ball track from event data (featured match only), in home's frame: 0 = home goal, 1 = away goal
    const track = mx.b.events.filter((e) => e.loc && e.p < 5).sort((a, c) => a.t - c.t);
    const hu = (team: Team, x: number) => (team === "home" ? x / 120 : 1 - x / 120);
    const ballAt = (t: number): { u: number; team: Team } | null => {
      let lo = 0, hi = track.length - 1, i = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (track[mid].t <= t) { i = mid; lo = mid + 1; } else hi = mid - 1; }
      if (i < 0 || t - track[i].t > 12) return null;
      const e0 = track[i], e1 = track[i + 1];
      const a = hu(e0.team, (e0.end ?? e0.loc!)[0]);
      if (!e1 || e1.t - e0.t > 12) return { u: a, team: e0.team };
      const k = Math.min(1, (t - e0.t) / Math.max(0.5, e1.t - e0.t));
      return { u: lerp(a, hu(e1.team, e1.loc![0]), k), team: k > 0.7 ? e1.team : e0.team };
    };

    const Z = new Float32Array(N);
    let m = live.current.m, lean = 0, b = 0.5, raf = 0, last = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden || now - last < 1000 / FPS) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const t = still ? 0 : now / 1000;
      const f = fx.current, lv = live.current;

      // --- where the line wants to be ---
      m = lerp(m, lv.m, 1 - Math.exp(-dt * 2.5));
      f.nudge *= Math.exp(-dt * 0.5);
      const pen = lv.pens; // in a shootout open-play momentum means nothing: lean by the penalty score
      let wantLean = pen ? clamp((pen.home - pen.away) / 2.5, -1, 1) : m;
      let target = 0.5 + 0.3 * wantLean + f.nudge;
      const ball = pen ? null : ballAt(lv.matchT + Math.min(0.4, ((now - lv.at) / 1000) * lv.rate));
      if (ball) {
        // whoever has it spreads up to it, and the deeper they are the harder the shove
        const sign = ball.team === "home" ? 1 : -1;
        const deep = smooth(0.45, 0.92, ball.team === "home" ? ball.u : 1 - ball.u);
        target = lerp(target, clamp(ball.u + sign * 0.07, 0.03, 0.97), 0.75);
        wantLean = clamp(wantLean * 0.4 + sign * deep, -1, 1);
      }
      if (f.surge) {
        const age = (now - f.surge.at) / 1000;
        if (age > 5) f.surge = null;
        else target = lerp(target, f.surge.b, 0.85 * (1 - smooth(2.5, 5, age)));
      }
      let flood = 0;
      if (f.flood) {
        const age = (now - f.flood.at) / 1000, hold = f.flood.hold;
        flood = age < 1 ? smooth(0, 1, age) : age < hold ? 1 : 1 - smooth(hold, hold + 3, age);
        if (age > hold + 3) f.flood = null;
        else target = lerp(target, f.flood.team === "home" ? 1.12 : -0.12, flood);
      }
      let dim = 0;
      if (f.dim) {
        const age = (now - f.dim.at) / 1000;
        dim = smooth(0, 0.3, age) * (1 - smooth(1.5, 4, age));
        if (age > 4) f.dim = null;
      }
      b = lerp(b, target, 1 - Math.exp(-dt * 3.5));
      lean = lerp(lean, wantLean, 1 - Math.exp(-dt * 2.5)); // scrambles flip possession every second; don't flap
      const push = clamp(lean * 1.4 + f.nudge * 4, -1, 1) * (1 - flood);
      const amp = 0.035 + 0.15 * Math.abs(push) + 0.12 * flood;
      const calm = still ? 0 : 0.006 + 0.012 * lv.tension;
      f.ripples = f.ripples.filter((r) => now - r.at < 8000);

      // --- heights ---
      const bc = clamp(b, 0, 1);
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const u = i / NU, v = j / NV, k = j * (NU + 1) + i;
        const du = u - bc;
        let z = amp * Math.exp(-(du * du) / 0.005) * (1 + 0.14 * Math.sin(v * 9 + t * 1.3));
        z += amp * 0.6 * Math.abs(push) * smooth(0.05, 0.42, push >= 0 ? du : -du); // the end being pushed into folds up
        z += calm * Math.sin(u * 9 + t * 1.1) * Math.cos(v * 7 - t * 0.8);
        for (const r of f.ripples) {
          const age = (now - r.at) / 1000, front = age * 0.5;
          const dist = Math.hypot((u - r.u) * L, (v - r.v) * W);
          z += r.amp * Math.exp(-age * 0.55) * Math.exp(-((dist - front) ** 2) / 0.02) * Math.cos((dist - front) * 28);
        }
        Z[k] = z * (0.35 + 0.65 * smooth(0, 0.06, Math.min(u, 1 - u, v, 1 - v) + 0.02)); // edges pinned like a held cloth
      }
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const k = j * (NU + 1) + i;
        const zl = Z[j * (NU + 1) + Math.max(0, i - 1)], zr = Z[j * (NU + 1) + Math.min(NU, i + 1)];
        const zd = Z[Math.max(0, j - 1) * (NU + 1) + i], zu = Z[Math.min(NV, j + 1) * (NU + 1) + i];
        const nx = -(zr - zl) / (2 * L / NU), ny = -(zu - zd) / (2 * W / NV);
        dyn[k * 4] = Z[k]; dyn[k * 4 + 1] = nx; dyn[k * 4 + 2] = ny; dyn[k * 4 + 3] = 1;
      }

      // --- surface ---
      const bx = bc * TW;
      g.clearRect(0, 0, TW, TH);
      paint("home", 0, bx);
      paint("away", bx, TW);
      const fl = flags.current;
      g.fillStyle = `rgba(0,0,0,${fl.home || fl.away ? 0.1 : 0.2})`;
      for (let s = 1; s < BANDS; s += 2) g.fillRect((s / BANDS) * TW, 0, TW / BANDS, TH);
      // a soft seam where the two sides meet
      const seam = g.createLinearGradient(bx - 14, 0, bx + 14, 0);
      seam.addColorStop(0, "rgba(0,0,0,0)"); seam.addColorStop(0.5, "rgba(0,0,0,0.28)"); seam.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = seam; g.fillRect(bx - 14, 0, 28, TH);
      if (dim > 0 && f.dim) {
        g.fillStyle = `rgba(0,0,0,${0.55 * dim})`;
        if (f.dim.team === "home") g.fillRect(0, 0, bx, TH); else g.fillRect(bx, 0, TW - bx, TH);
      }
      markings(g);
      for (const r of f.ripples) { // a glow riding each ripple
        const age = (now - r.at) / 1000, front = age * 0.5, a = Math.min(0.5, Math.abs(r.amp) * 6 * Math.exp(-age * 0.55));
        const x = r.u * TW, y = r.v * TH, rad = (front / L) * TW;
        const grad = g.createRadialGradient(x, y, Math.max(0, rad - 60), x, y, rad + 60);
        grad.addColorStop(0, "rgba(255,255,255,0)"); grad.addColorStop(0.5, r.amp > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`); grad.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grad; g.fillRect(x - rad - 60, y - rad - 60, (rad + 60) * 2, (rad + 60) * 2);
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dyn);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, surf);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      gl.deleteBuffer(uvBuf); gl.deleteBuffer(dynBuf); gl.deleteBuffer(ib); gl.deleteTexture(tex); gl.deleteProgram(prog);
    };
  }, [mx]);

  const v = momentumAt(mx, matchT);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="label">{lang === "hi" ? "Zinda pitch" : "Living pitch"}</p>
        <p className="label text-chalk">{pens ? `${lang === "hi" ? "Pens" : "Pens"} ${pens.home}-${pens.away}` : momentumLabel(mx, v, lang)}</p>
      </div>
      <div ref={wrap} className="relative mt-2 aspect-[16/9] w-full">
        <canvas ref={shadowCanvas} aria-hidden className="absolute inset-0 size-full" />
        <canvas ref={glCanvas} className="absolute inset-0 size-full" role="img"
          aria-label={`${mx.teamName("home")} on the left, ${mx.teamName("away")} on the right. ${momentumLabel(mx, v, lang)}.`} />
        <div className="pointer-events-none absolute bottom-1 left-1 flex items-center gap-1.5 text-[11px] text-mist">
          <i className="size-2 rounded-full bg-home" />{mx.code("home")} <span className="text-dim">attacks</span> &rarr;
        </div>
        <div className="pointer-events-none absolute bottom-1 right-1 flex items-center gap-1.5 text-[11px] text-mist">
          &larr; <span className="text-dim">attacks</span> {mx.code("away")}<i className="size-2 rounded-full bg-away" />
        </div>
      </div>
      <p className="mt-1 text-xs text-dim">{lang === "hi"
        ? "Jiske paas ball hai, pitch uski taraf khisakti hai. Goal pe poori pitch scorer ke jhande mein."
        : "The pitch follows the ball and leans towards whoever is on top. Shots ripple from where they were hit; a goal floods it in the scorer's flag."}</p>
    </div>
  );
}

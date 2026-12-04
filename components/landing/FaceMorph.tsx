"use client";
import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

/*
 * Iconic footballers rendered in crisp halftone dots on pure black.
 * Between portraits, the dots physically detach in a diagonal wave, swirl along curved
 * paths, and snap into the halftone screen of the next footballer.
 * Source maps in /hero/heads are 512x512 eye-aligned editorial luminance portraits.
 */
const HEADS = [
  { id: "messi", who: "Lionel Messi", tint: "#75aadb" },
  { id: "ronaldo", who: "Cristiano Ronaldo", tint: "#e0503f" },
  { id: "neymar", who: "Neymar", tint: "#f4c430" },
  { id: "ronaldinho", who: "Ronaldinho", tint: "#3fbf6f" },
  { id: "mbappe", who: "Kylian Mbappé", tint: "#6f8cff" },
  { id: "yamal", who: "Lamine Yamal", tint: "#e0507a" },
] as const;

const N = 92;            // halftone screen resolution (dots across)
const THRESH = 0.055;    // minimum portrait luminance to spawn an active dot
const HOLD = 3.2;        // seconds resting on each crisp portrait
const MORPH = 1.75;      // seconds for the halftone dots to detach, swirl & reform
const SWEEP = 0.42;      // fraction of MORPH spent sweeping departure across the face
const FLIGHT = 1 - SWEEP;
const BUCKETS = 20;      // batched fill buckets for silky 60fps rendering

const CHALK: readonly [number, number, number] = [241, 239, 233];
const hex = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

// Cubic ease-in-out: smooth lift-off, graceful glide, magnetic snap onto the halftone grid
const ease = (t: number) =>
  t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// Deterministic hash in [0, 1)
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

interface HeadCloud {
  x: Float32Array; // normalized [0, 1] dot center x
  y: Float32Array; // normalized [0, 1] dot center y
  v: Float32Array; // normalized [0, 1] dot density (0 = parked/invisible)
}

interface RawDot {
  x: number;
  y: number;
  v: number;
  key: number;
}

/**
 * Build a fixed-length particle cloud of size `count` for a portrait.
 * Dots are ordered along a slightly rotated banded sweep (`angle`) so consecutive faces
 * pair smoothly with coherent, visible physical travel instead of stationary crossfades
 * or chaotic random noise.
 */
function buildCloud(
  raw: Array<{ x: number; y: number; v: number }>,
  count: number,
  angle: number,
  seed: number,
): HeadCloud {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const BANDS = 14;

  const list: RawDot[] = raw.map((d) => {
    const rx = (d.x - 0.5) * ca - (d.y - 0.5) * sa;
    const ry = (d.x - 0.5) * sa + (d.y - 0.5) * ca;
    const band = Math.floor((ry + 0.75) * BANDS);
    const along = band % 2 === 0 ? rx : -rx;
    const jitter = (hash(d.x * 113 + seed, d.y * 197 + seed) - 0.5) * 0.04;
    return { x: d.x, y: d.y, v: d.v, key: band * 10 + along + jitter };
  });

  // Pad fewer-dot portraits with zero-radius dots parked cleanly inside existing facial dots
  // so spare dots emerge from / recede into the portrait organically during morphs.
  const activeLen = list.length;
  if (activeLen > 0 && activeLen < count) {
    const need = count - activeLen;
    for (let k = 0; k < need; k++) {
      const host = list[Math.floor((k * activeLen) / need) % activeLen];
      const jitter = (hash(k + 1, seed + 17) - 0.5) * 0.015;
      list.push({ x: host.x, y: host.y, v: 0, key: host.key + jitter });
    }
  }

  list.sort((a, b) => a.key - b.key);

  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const v = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const d = list[i];
    if (d) {
      x[i] = d.x;
      y[i] = d.y;
      v[i] = d.v;
    }
  }
  return { x, y, v };
}

export function FaceMorph({ className = "" }: { className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  const skipRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const box = wrap.current;
    const c = cv.current;
    const g = c?.getContext("2d");
    if (!box || !c || !g) return;

    let live = true;
    let raf = 0;
    let w = 0;
    let cell = 0;
    let lastKey = "";
    let visible = true;

    let clouds: HeadCloud[] | null = null;
    let count = 0;
    let swirlSign = new Float32Array(0);
    let swirlAmp = new Float32Array(0);
    let waveJitter = new Float32Array(0);

    // Pre-allocated bucket buffers so draw() allocates zero objects per frame
    let bucketCounts = new Int32Array(BUCKETS);
    let bucketX: Float32Array[] = [];
    let bucketY: Float32Array[] = [];
    let bucketR: Float32Array[] = [];

    const tints = HEADS.map((h) => hex(h.tint));
    const palette = new Array<string>(BUCKETS);

    // Timeline offset (allows tapping the portrait to smoothly advance to the next player)
    let t0 = performance.now();
    const cyc = HOLD + MORPH;

    skipRef.current = () => {
      if (reduce || !clouds) return;
      const now = performance.now();
      const el = Math.max(0, now - t0) / 1000;
      const idx = Math.floor(el / cyc);
      const into = el - idx * cyc;
      // If currently resting on a portrait, jump straight into its morph phase
      if (into < HOLD - 0.05) {
        t0 = now - (idx * cyc + HOLD) * 1000;
        lastKey = "";
      }
    };

    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      w = box.getBoundingClientRect().width;
      if (w <= 0) return;
      cell = w / N;
      c.width = c.height = Math.round(w * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      lastKey = "";
    };

    const ro = new ResizeObserver(fit);
    ro.observe(box);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(box);

    const draw = (idx: number, t: number) => {
      if (!clouds || w <= 0) return;
      const ia = idx % clouds.length;
      const ib = (idx + 1) % clouds.length;
      const a = clouds[ia];
      const b = clouds[ib];
      const ca = tints[ia];
      const cb = tints[ib];

      g.clearRect(0, 0, w, w);

      // Compute the 20 duotone palette stops for this frame: chalk highlights -> player accent midtones
      const ct = ease(t);
      const tr = ca[0] + (cb[0] - ca[0]) * ct;
      const tg = ca[1] + (cb[1] - ca[1]) * ct;
      const tb = ca[2] + (cb[2] - ca[2]) * ct;

      for (let bk = 0; bk < BUCKETS; bk++) {
        const k = 0.06 + 0.46 * (bk / (BUCKETS - 1));
        const r = Math.round(CHALK[0] + (tr - CHALK[0]) * k);
        const gr = Math.round(CHALK[1] + (tg - CHALK[1]) * k);
        const bl = Math.round(CHALK[2] + (tb - CHALK[2]) * k);
        palette[bk] = `rgb(${r},${gr},${bl})`;
        bucketCounts[bk] = 0;
      }

      const maxR = (cell * 0.5) * 0.94;
      const minR = 0.32;
      const resting = t <= 0;

      for (let p = 0; p < count; p++) {
        let px: number;
        let py: number;
        let pv: number;
        let radiusScale = 1;

        if (resting) {
          pv = a.v[p];
          if (pv < THRESH) continue;
          px = a.x[p];
          py = a.y[p];
        } else {
          const ax = a.x[p];
          const ay = a.y[p];
          const bx = b.x[p];
          const by = b.y[p];
          const av = a.v[p];
          const bv = b.v[p];

          // Diagonal wave departure from top-left to bottom-right with subtle organic scatter
          const d = ((ax + ay) * 0.5) * (SWEEP * 0.78) + waveJitter[p] * (SWEEP * 0.22);
          const lt = (t - d) / FLIGHT;
          if (lt <= 0) {
            pv = av;
            if (pv < THRESH) continue;
            px = ax;
            py = ay;
          } else if (lt >= 1) {
            pv = bv;
            if (pv < THRESH) continue;
            px = bx;
            py = by;
          } else {
            const u = ease(lt);
            const iu = 1 - u;
            pv = av + (bv - av) * u;
            if (pv < 0.025) continue;

            // Curved quadratic Bezier trajectory + subtle radial breath so dots visibly swirl
            const dx = bx - ax;
            const dy = by - ay;
            const amp = swirlAmp[p] * swirlSign[p];
            // Midpoint control offset perpendicular to travel + slight outward swirl
            const mx = (ax + bx) * 0.5 - dy * amp;
            const my = (ay + by) * 0.5 + dx * amp;

            const arc = Math.sin(Math.PI * u);
            const rx = (ax - 0.5) * 0.032 * arc;
            const ry = (ay - 0.5) * 0.032 * arc;

            px = iu * iu * ax + 2 * iu * u * mx + u * u * bx + rx;
            py = iu * iu * ay + 2 * iu * u * my + u * u * by + ry;

            // Subtle tightening mid-flight keeps the moving dot swarm crisp & airy
            radiusScale = 1 - 0.14 * arc;
          }
        }

        const r = maxR * Math.pow(pv, 0.80) * radiusScale;
        if (r < minR) continue;

        // Duotone editorial shading: bright highlights stay crisp chalk, shadows/lower face carry player tint
        const midWeight = (1 - pv) * 0.58 + py * 0.42;
        const bk = Math.max(0, Math.min(BUCKETS - 1, Math.round(midWeight * (BUCKETS - 1))));
        const pos = bucketCounts[bk]++;
        bucketX[bk][pos] = px * w;
        bucketY[bk][pos] = py * w;
        bucketR[bk][pos] = r;
      }

      // Flush batched buckets (at most 20 fill calls per frame)
      for (let bk = 0; bk < BUCKETS; bk++) {
        const len = bucketCounts[bk];
        if (len === 0) continue;
        const xs = bucketX[bk];
        const ys = bucketY[bk];
        const rs = bucketR[bk];
        g.fillStyle = palette[bk];
        g.beginPath();
        for (let k = 0; k < len; k++) {
          const cx = xs[k];
          const cy = ys[k];
          const cr = rs[k];
          g.moveTo(cx + cr, cy);
          g.arc(cx, cy, cr, 0, Math.PI * 2);
        }
        g.fill();
      }
    };

    // Load all 6 aligned portraits and sample each into halftone dot clouds
    const sampler = document.createElement("canvas");
    sampler.width = sampler.height = N;
    const sg = sampler.getContext("2d", { willReadFrequently: true })!;

    Promise.all(
      HEADS.map(
        (h) =>
          new Promise<Array<{ x: number; y: number; v: number }>>((res, rej) => {
            const im = new Image();
            im.onload = () => {
              sg.clearRect(0, 0, N, N);
              sg.imageSmoothingQuality = "high";
              sg.drawImage(im, 0, 0, N, N);
              const px = sg.getImageData(0, 0, N, N).data;
              const dots: Array<{ x: number; y: number; v: number }> = [];
              for (let y = 0; y < N; y++) {
                for (let x = 0; x < N; x++) {
                  const v = px[(y * N + x) * 4] / 255;
                  if (v >= THRESH) {
                    dots.push({ x: (x + 0.5) / N, y: (y + 0.5) / N, v });
                  }
                }
              }
              res(dots);
            };
            im.onerror = rej;
            im.src = `/hero/heads/${h.id}.png?v=5`;
          }),
      ),
    )
      .then((rawSets) => {
        if (!live) return;
        count = rawSets.reduce((m, s) => Math.max(m, s.length), 0);
        if (count === 0) return;

        // Rotate the spatial sweep angle slightly per footballer so every transition
        // has coherent, visible physical dot flow across the portrait.
        clouds = rawSets.map((raw, i) => buildCloud(raw, count, i * 0.82, i * 31 + 7));

        swirlSign = new Float32Array(count);
        swirlAmp = new Float32Array(count);
        waveJitter = new Float32Array(count);
        for (let p = 0; p < count; p++) {
          const h1 = hash(p, 1.37);
          const h2 = hash(p, 9.73);
          swirlSign[p] = h1 < 0.5 ? -1 : 1;
          swirlAmp[p] = 0.16 + h2 * 0.24;
          waveJitter[p] = hash(p, 4.91);
        }

        bucketX = Array.from({ length: BUCKETS }, () => new Float32Array(count));
        bucketY = Array.from({ length: BUCKETS }, () => new Float32Array(count));
        bucketR = Array.from({ length: BUCKETS }, () => new Float32Array(count));

        fit();
        if (reduce) {
          draw(0, 0);
          return;
        }

        t0 = performance.now();
        const tick = (now: number) => {
          raf = requestAnimationFrame(tick);
          if (!visible || document.hidden) return;
          const el = Math.max(0, now - t0) / 1000;
          const idx = Math.floor(el / cyc);
          const into = el - idx * cyc;
          const t = into < HOLD ? 0 : Math.min(1, (into - HOLD) / MORPH);
          const key = `${idx % HEADS.length}:${t === 0 ? 0 : Math.round(t * 1000)}`;
          if (key === lastKey) return;
          lastKey = key;
          draw(idx, t);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => {});

    return () => {
      live = false;
      skipRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [reduce]);

  return (
    <div
      ref={wrap}
      onClick={() => skipRef.current?.()}
      className={`relative aspect-square w-full select-none ${className}`}
    >
      <canvas
        ref={cv}
        className="absolute inset-0 size-full"
        role="img"
        aria-label={`Famous footballers drawn in halftone dots that rearrange from one face to the next: ${HEADS.map((h) => h.who).join(", ")}.`}
      />
    </div>
  );
}

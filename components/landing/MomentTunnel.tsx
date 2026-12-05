"use client";
import { useReducedMotion } from "motion/react";
import { useEffect, useId, useRef } from "react";

/** Football's big moments, as short silent loops in /public/hero/clips (4:5, 480x600). */
export const MOMENTS = [
  { file: "01-messi-world-cup-trophy-2022", label: "Messi lifts the World Cup", year: "2022" },
  { file: "02-ronaldo-euro-trophy-2016", label: "Ronaldo lifts the Euros", year: "2016" },
  { file: "03-mbappe-world-cup-final-hat-trick-2022", label: "Mbappé's final hat-trick", year: "2022" },
  { file: "04-maradona-goal-of-the-century-1986", label: "Maradona, Goal of the Century", year: "1986" },
  { file: "05-iniesta-world-cup-winner-2010", label: "Iniesta wins the World Cup", year: "2010" },
  { file: "06-messi-header-boot-celebration-2009", label: "Messi's header against United", year: "2009" },
  { file: "07-aguero-9320-2012", label: "Agüero, 93:20", year: "2012" },
  { file: "08-liverpool-istanbul-2005", label: "The miracle of Istanbul", year: "2005" },
  { file: "09-zidane-volley-2002", label: "Zidane's volley", year: "2002" },
  { file: "10-ronaldo-bicycle-kick-2018", label: "Ronaldo's bicycle kick", year: "2018" },
  { file: "11-ronaldinho-bernabeu-ovation-2005", label: "The Bernabéu stands for Ronaldinho", year: "2005" },
  { file: "12-barcelona-psg-remontada-2017", label: "Barcelona 6–1 PSG", year: "2017" },
  { file: "13-man-united-stoppage-time-1999", label: "United in stoppage time", year: "1999" },
  { file: "14-yamal-euro-goal-2024", label: "Yamal's Euro screamer", year: "2024" },
  { file: "15-pele-world-cup-header-1970", label: "Pelé, Mexico", year: "1970" },
  { file: "16-chhetri-farewell-2024", label: "Chhetri's farewell", year: "2024" },
] as const;

const N = MOMENTS.length;
// More slots than clips, so the wrap-around point is always off-screen. A clip's two copies sit
// SLOTS apart, further than the strip ever shows at once.
const SLOTS = 24;
const CARD_W = 160; // base card, drawn scaled; 4:5 like the clips
const CARD_H = 200;
// Desktop gets the full tunnel. A phone is too narrow for it (a card would swell from small to
// huge in one or two places), so there it is a gentle curve of a few bigger cards with no blur.
const DESK = { gap: 0.03, tilt: 36, mid: 0.13, edge: 1.12, fx: 1 };
const PHONE = { gap: 0.1, tilt: 22, mid: 0.5, edge: 0.95, fx: 0 };
// Sideways motion blur for cards near the screen edge, 1px apart so stepping between them never shows.
const BLUR_LEVELS = [1, 2, 3, 4, 5, 6];

/**
 * Football's moments on the walls of a tunnel, after the reference: the card |k| places out
 * from the middle sits at depth 1 - |k|/T, so it is drawn 1/(1 - |k|/T) times the size of the
 * middle one and turns towards the middle as it nears you, until at the screen edge it fills the
 * strip top to bottom. Past that it keeps its size and slides off, stretched and smeared sideways
 * like the reference. Neighbours sit almost edge to edge.
 * It drifts on its own and can be dragged (with a little throw). Only cards on screen decode video.
 * Give it a size and position through className (e.g. "absolute inset-0").
 */
export function MomentTunnel({ className = "" }: { className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const vidRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const reduce = useReducedMotion();
  const blurId = `mt${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    let W = 0;
    let h0 = 0; // drawn height of the middle card
    let GROW = 8; // the card at the screen edge is this many times the middle one's size
    let T = 6; // depth would reach zero T places out
    let aEdge = 4; // places out at which a card reaches GROW times the middle size
    const DA = 0.02;
    let xs: number[] = []; // centre x of a card at distance a = i * DA from the middle
    // Tunnel growth 1/(1 - a/T), eased into a ceiling of GROW with a soft minimum, so a card
    // never stops growing with a jolt.
    const grow = (a: number) => {
      const u = a < T ? 1 / (1 - a / T) : Infinity;
      return Math.pow(Math.pow(u, -3) + Math.pow(GROW, -3), -1 / 3);
    };
    // Tilt follows size, so it eases in and out with it.
    let cfg = DESK;
    // (the soft minimum dips just under 1 near the middle, so clamp before the fractional power)
    const tiltAt = (a: number) => cfg.tilt * Math.pow(Math.max(0, (grow(a) - 1) / (GROW - 1)), 0.7);
    const scaleAt = (a: number) => (h0 / CARD_H) * grow(a);
    const table = (t: number) => {
      T = t;
      aEdge = T * (1 - 1 / GROW);
      const w0 = (h0 * CARD_W) / CARD_H;
      const out = [0];
      for (let a = DA; a < SLOTS / 2 + 1; a += DA) {
        const drawn = w0 * grow(a) * Math.cos((tiltAt(a) * Math.PI) / 180);
        out.push(out[out.length - 1] + drawn * (1 + cfg.gap) * DA);
      }
      return out;
    };
    const xAt = (a: number) => {
      const f = a / DA;
      const i = Math.floor(f);
      if (i + 1 >= xs.length) return Infinity;
      return xs[i] + (xs[i + 1] - xs[i]) * (f - i);
    };
    const layout = () => {
      W = el.clientWidth;
      const H = Math.max(el.clientHeight, 200);
      cfg = W < 640 ? PHONE : DESK;
      h0 = H * cfg.mid;
      GROW = (H * cfg.edge) / h0; // eased, this puts cards at the screen edge at about cfg.edge of the strip height
      // Pick T so the full-height cards sit at the screen edge.
      let lo = 0.5;
      let hi = 60;
      for (let n = 0; n < 30; n++) {
        const mid = (lo + hi) / 2;
        xs = table(mid);
        if (xAt(mid * (1 - 1 / GROW)) < W * 0.47) lo = mid;
        else hi = mid;
      }
      xs = table(lo);
    };
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(el);

    const AUTO = reduce ? 0 : -0.32; // cards per second, drifting left
    let theta = 0;
    let vel = 0;
    let dragging = false;
    let lastX = 0;
    let lastT = 0;
    let onScreen = true;
    const playing: boolean[] = new Array(SLOTS).fill(false);

    const setPlaying = (i: number, on: boolean) => {
      if (playing[i] === on) return;
      playing[i] = on;
      const v = vidRefs.current[i];
      if (!v) return;
      if (on) v.play().catch(() => {});
      else v.pause();
    };

    const place = () => {
      const live = onScreen && !document.hidden && !reduce;
      for (let i = 0; i < SLOTS; i++) {
        const card = cardRefs.current[i];
        if (!card) continue;
        const k = ((((i + theta) % SLOTS) + SLOTS) % SLOTS) - SLOTS / 2;
        const a = Math.abs(k);
        const x = xAt(a);
        const sc = scaleAt(a);
        const tilt = tiltAt(a);
        const inner = x - (CARD_W * sc * Math.cos((tilt * Math.PI) / 180)) / 2;
        const vis = Number.isFinite(x) && inner < W / 2;
        card.style.visibility = vis ? "visible" : "hidden";
        if (vis) {
          const side = k < 0 ? -1 : 1;
          // 0 until the card's centre is 70% of the way to the screen edge, then rising smoothly
          // (no corners) as it reaches the edge and slides off
          const t = Math.max(0, (x - W * 0.35) / (W * 0.25));
          const out = 1.6 * (1 - Math.exp(-0.9 * t * t));
          const stretch = 1 + out * 0.12 * cfg.fx;
          const level = Math.min(BLUR_LEVELS.length, Math.round(out * 4 * cfg.fx));
          card.style.zIndex = String(Math.round(a * 10));
          card.style.transform = `translateX(${(side * x).toFixed(1)}px) perspective(${(CARD_H * 2.5 * sc).toFixed(0)}px) rotateY(${(-side * tilt).toFixed(2)}deg) scale(${(sc * stretch).toFixed(4)}, ${sc.toFixed(4)})`;
          const f = level ? `url(#${blurId}-${level})` : "none";
          if (card.style.filter !== f) card.style.filter = f;
        }
        setPlaying(i, vis && live);
      }
    };

    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!dragging) {
        theta += (AUTO + vel) * dt;
        vel *= Math.pow(0.05, dt); // a throw dies away in about a second
      }
      place();
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (raf) return;
      prev = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      place(); // pauses the videos
    };

    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen) start();
      else stop();
    });
    io.observe(el);
    const onVis = () => (document.hidden ? stop() : onScreen && start());
    document.addEventListener("visibilitychange", onVis);

    // Drag: one card's worth of travel per middle-card width, a bit slower so it feels heavy.
    const down = (e: PointerEvent) => {
      dragging = true;
      vel = 0;
      lastX = e.clientX;
      lastT = performance.now();
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now();
      const d = (e.clientX - lastX) / ((h0 * CARD_W) / CARD_H) / 1.6;
      theta += d;
      const dts = Math.max(0.008, (now - lastT) / 1000);
      vel = vel * 0.6 + (d / dts) * 0.4;
      lastX = e.clientX;
      lastT = now;
      if (!raf) place();
    };
    const up = () => {
      dragging = false;
      vel = Math.max(-12, Math.min(12, vel)) - AUTO; // keep the throw, then settle back into the drift
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    place();
    start();
    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [reduce, blurId]);

  return (
    <div
      ref={wrapRef}
      role="region"
      aria-roledescription="carousel"
      aria-label="Famous football moments. Drag to explore."
      className={`isolate cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing ${className}`}
    >
      {/* Sideways-only Gaussian blurs: the smear on cards rushing past the edge */}
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          {BLUR_LEVELS.map((d, i) => (
            <filter key={d} id={`${blurId}-${i + 1}`} x="-20%" y="0" width="140%" height="100%" colorInterpolationFilters="sRGB">
              <feGaussianBlur stdDeviation={`${d} 0`} edgeMode="duplicate" />
            </filter>
          ))}
        </defs>
      </svg>
      {Array.from({ length: SLOTS }, (_, i) => MOMENTS[i % N]).map((m, i) => (
        <div
          key={i}
          ref={(n) => {
            cardRefs.current[i] = n;
          }}
          className="group absolute left-1/2 top-1/2 overflow-hidden rounded-[7px] bg-turf-2 ring-1 ring-white/10 [backface-visibility:hidden]"
          style={{ width: CARD_W, height: CARD_H, marginLeft: -CARD_W / 2, marginTop: -CARD_H / 2, visibility: "hidden" }}
        >
          <video
            ref={(n) => {
              vidRefs.current[i] = n;
            }}
            // #t: Safari shows a real frame (not black) before the clip plays
            src={`/hero/clips/${m.file}.mp4#t=0.1`}
            muted
            loop
            playsInline
            preload="metadata"
            disablePictureInPicture
            aria-hidden
            className="pointer-events-none size-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2.5 pb-2 pt-6 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <p className="text-[11px] font-semibold leading-tight text-chalk">{m.label}</p>
            <p className="font-mono text-[9px] text-chalk/60">{m.year}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

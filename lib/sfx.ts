"use client";
/**
 * Stadium sounds, synthesised with WebAudio so there are no audio files to host or license:
 * a crowd roar for your goal, a groan for theirs, the ref's whistle for cards and offsides.
 */
let ctx: AudioContext | null = null;
const ac = () => {
  if (typeof window === "undefined") return null;
  if (ctx?.state === "closed") ctx = null;
  ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return ctx;
};
/** Drop a stalled AudioContext (e.g. after an OS audio-server restart or device switch) so the next play creates a fresh one. */
export const resetAudioCtx = () => {
  const old = ctx;
  ctx = null;
  if (old && old.state !== "closed") void old.close().catch(() => {});
};
/**
 * The page's one audio engine: sound effects, Rookie's voice and the mic level all go through it.
 * Browsers only let it make sound once it has been started inside a tap or key press, so the first one
 * anywhere on the page starts it. After that, audio can play whenever a moment arrives.
 */
export const audioCtx = ac;
if (typeof window !== "undefined") {
  const wake = () => { const c = ac(); if (c?.state === "running") for (const t of ["pointerdown", "keydown", "touchend"]) removeEventListener(t, wake, true); };
  for (const t of ["pointerdown", "keydown", "touchend"]) addEventListener(t, wake, true);
}

function noise(c: AudioContext, seconds: number) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate), d = b.getChannelData(0);
  // pink-ish noise: a crowd is low and broad, not hiss
  let x = 0;
  for (let i = 0; i < d.length; i++) { x = 0.97 * x + 0.03 * (Math.random() * 2 - 1); d[i] = x * 6; }
  const s = c.createBufferSource(); s.buffer = b; return s;
}

/** A crowd swelling up and dying away. `big` for a goal, smaller for a chance. */
export function roar(big = true) {
  const c = ac(); if (!c) return;
  const len = big ? 3.6 : 1.6, t = c.currentTime;
  const src = noise(c, len), bp = c.createBiquadFilter(), g = c.createGain();
  bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 0.6;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(big ? 0.55 : 0.28, t + (big ? 0.35 : 0.2));
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  // the voices in a crowd rise together
  bp.frequency.linearRampToValueAtTime(big ? 1400 : 1100, t + 0.6);
  src.connect(bp).connect(g).connect(c.destination); src.start(t); src.stop(t + len);
}

/** The sound of a room deflating. */
export function groan() {
  const c = ac(); if (!c) return;
  const t = c.currentTime, src = noise(c, 2.2), lp = c.createBiquadFilter(), g = c.createGain();
  lp.type = "lowpass"; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(180, t + 2);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
  src.connect(lp).connect(g).connect(c.destination); src.start(t); src.stop(t + 2.2);
}

/** Referee's whistle: a pea whistle trills, so the tone wobbles fast. */
export function whistle(blasts = 1) {
  const c = ac(); if (!c) return;
  let t = c.currentTime;
  for (let i = 0; i < blasts; i++) {
    const o = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain(), g = c.createGain();
    o.type = "sine"; o.frequency.value = 2900;
    lfo.frequency.value = 38; depth.gain.value = 140; lfo.connect(depth).connect(o.frequency);
    const len = i === blasts - 1 ? 0.55 : 0.18;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + len - 0.05); g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g).connect(c.destination); o.start(t); lfo.start(t); o.stop(t + len); lfo.stop(t + len);
    t += len + 0.08;
  }
}

/** A low thud, for a stamp landing on screen. */
export function thud() {
  const c = ac(); if (!c) return;
  const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
  g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.3);
}

/** Browsers only allow audio after a click: call this from any user gesture to unlock it early. */
export const unlockAudio = () => { ac(); };

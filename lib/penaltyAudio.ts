"use client";

/**
 * Lightweight procedural Web Audio sound effects for the penalty mini-game.
 * Zero external assets, zero network requests, safely no-ops if audio is blocked or muted.
 */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(ac: AudioContext, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** Crisp leather boot thump scaled by shot power [0..1]. */
export function playKick(power: number, muted: boolean) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const p = Math.max(0.15, Math.min(1, power));

  // Sub-bass body thump
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(125 + p * 45, now);
  osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
  gain.gain.setValueAtTime(0.28 + p * 0.22, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.14);

  // Crisp boot-on-leather slap transient
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 0.06);
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(650 + p * 600, now);
  bp.Q.value = 1.4;
  const ng = ac.createGain();
  ng.gain.setValueAtTime(0.16 + p * 0.14, now);
  ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
  src.connect(bp).connect(ng).connect(ac.destination);
  src.start(now);
}

/** Crisp net swish + warm stadium swell on a goal. */
export function playGoal(muted: boolean) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;

  // Net mesh swish
  const swish = ac.createBufferSource();
  swish.buffer = noiseBuffer(ac, 0.26);
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(1800, now);
  bp.frequency.exponentialRampToValueAtTime(520, now + 0.24);
  bp.Q.value = 1.1;
  const sg = ac.createGain();
  sg.gain.setValueAtTime(0.001, now);
  sg.gain.linearRampToValueAtTime(0.2, now + 0.025);
  sg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
  swish.connect(bp).connect(sg).connect(ac.destination);
  swish.start(now);

  // Warm two-note celebratory chord ping (subtle editorial chime)
  [523.25, 659.25].forEach((freq, idx) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(freq, now + idx * 0.065);
    g.gain.setValueAtTime(0.001, now + idx * 0.065);
    g.gain.linearRampToValueAtTime(0.08, now + idx * 0.065 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.34);
    o.connect(g).connect(ac.destination);
    o.start(now + idx * 0.065);
    o.stop(now + idx * 0.065 + 0.36);
  });
}

/** Metallic goalpost / crossbar CLANG. */
export function playPost(muted: boolean) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;

  const partials = [392, 622, 1085];
  partials.forEach((freq, i) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = i === 0 ? "triangle" : "sine";
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(freq * 0.97, now + 0.32);
    g.gain.setValueAtTime(0.16 / (i + 1), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + i * 0.06);
    o.connect(g).connect(ac.destination);
    o.start(now);
    o.stop(now + 0.38);
  });
}

/** Padded glove parry thud on a save. */
export function playSave(muted: boolean) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;

  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(190, now);
  o.frequency.exponentialRampToValueAtTime(62, now + 0.09);
  g.gain.setValueAtTime(0.24, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  o.connect(g).connect(ac.destination);
  o.start(now);
  o.stop(now + 0.12);

  const slap = ac.createBufferSource();
  slap.buffer = noiseBuffer(ac, 0.08);
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(1400, now);
  const sg = ac.createGain();
  sg.gain.setValueAtTime(0.18, now);
  sg.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  slap.connect(lp).connect(sg).connect(ac.destination);
  slap.start(now);
}

"use client";
import { useEffect, useState } from "react";
import { audioCtx, resetAudioCtx } from "./sfx";
import type { Tongue, VoiceLang } from "./tongues";
import type { Lang, Prefs } from "./types";

/** Is Sarvam switched on? Asked once per page load. */
let on: Promise<boolean> | null = null;
const sarvamOn = () => (on ??= fetch("/api/voice").then((r) => r.json()).then((j) => Boolean(j.sarvam)).catch(() => false));
export function useSarvam(): boolean {
  const [v, setV] = useState(false);
  useEffect(() => { let live = true; void sarvamOn().then((x) => live && setV(x)); return () => { live = false; }; }, []);
  return v;
}

/** The language a voice should speak, for the viewer's prefs. Hinglish is Roman script, which reads best in Indian English. */
export const voiceOf = (p: Pick<Prefs, "lang" | "tongue">): VoiceLang => p.tongue ?? "en-IN";

// ---------- speaking

/** Something the viewer should know when sound or the mic fails, so it is never silent for no reason. */
export type VoiceIssue = "blocked" | "no_voice" | "mic_blocked" | "mic_missing" | "mic_busy" | "not_heard" | "stt_failed";
const issueSubs = new Set<(i: VoiceIssue) => void>();
export const onVoiceIssue = (f: (i: VoiceIssue) => void) => { issueSubs.add(f); return () => { issueSubs.delete(f); }; };
const issue = (i: VoiceIssue, detail = "") => { console.warn("[rookie voice]", i, detail); issueSubs.forEach((f) => f(i)); };

export type VoiceState = "idle" | "speaking" | "listening";
const stateSubs = new Set<(s: VoiceState) => void>();
let voiceState: VoiceState = "idle";
const emitVoiceState = (s: VoiceState) => { if (voiceState !== s) { voiceState = s; stateSubs.forEach((f) => f(s)); } };
export const onVoiceState = (f: (s: VoiceState) => void) => { stateSubs.add(f); f(voiceState); return () => { stateSubs.delete(f); }; };

type Playing = { stop: () => void };
let current: Playing | null = null;
const clips = new Map<string, Promise<ArrayBuffer | null>>();
function clip(text: string, lang: VoiceLang): Promise<ArrayBuffer | null> {
  const key = `${lang}:${text}`;
  let p = clips.get(key);
  if (!p) {
    p = sarvamOn().then((yes) => !yes ? null : fetch("/api/tts", { method: "POST", body: JSON.stringify({ text, lang }) })
      .then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    p.then((b) => { if (!b) clips.delete(key); });
    clips.set(key, p);
  }
  return p;
}
/** Start fetching a line's audio before it is needed (the next telestrator step). */
export const preload = (text: string, lang: VoiceLang) => { void clip(text, lang); };

/** Plays MP3 bytes through the page's audio engine; falls back to an <audio> element. Resolves when done. */
async function playBytes(bytes: ArrayBuffer, onStart: (p: Playing) => void): Promise<boolean> {
  const c = audioCtx();
  if (c) {
    if (c.state !== "running") await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
    if (c.state === "running") {
      try {
        const buf = await c.decodeAudioData(bytes.slice(0));
        const t0 = c.currentTime;
        const ok = await new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (v: boolean) => { if (settled) return; settled = true; clearTimeout(stall); clearTimeout(cap); resolve(v); };
          const src = c.createBufferSource();
          src.buffer = buf; src.connect(c.destination);
          src.onended = () => finish(true);
          // If the OS audio daemon restarted, Chromium's AudioContext can report "running" while its clock stays frozen.
          const stall = setTimeout(() => {
            if (c.currentTime <= t0 + 0.01) {
              console.warn("[rookie voice] audioCtx clock stalled; resetting and falling back to <audio>");
              try { src.stop(); } catch {}
              resetAudioCtx();
              finish(false);
            }
          }, 450);
          const cap = setTimeout(() => finish(true), (buf.duration + 1.5) * 1000); // never let a lost "ended" stall the queue
          onStart({ stop: () => { try { src.stop(); } catch {} finish(true); } });
          src.start();
        });
        if (ok) return true;
      } catch (e) { console.warn("[rookie voice] decode", e); }
    }
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
  const a = new Audio(url);
  a.volume = 1; a.muted = false;
  return new Promise<boolean>((resolve) => {
    let settled = false, stall: ReturnType<typeof setTimeout> | null = null;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (stall) clearTimeout(stall);
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    a.onended = () => done(true);
    a.onerror = () => { issue("no_voice", `audio element error code=${a.error?.code ?? "?"}`); done(false); };
    onStart({ stop: () => { a.pause(); done(true); } });
    a.play().then(() => {
      stall = setTimeout(() => {
        if (!settled && !a.paused && !a.ended && a.currentTime === 0) {
          issue("no_voice", "audio element playback stalled at 0s (check browser audio / OS sound output)");
          a.pause();
          done(false);
        }
      }, 900);
    }).catch((e) => {
      const name = (e as Error)?.name;
      issue(name === "NotAllowedError" ? "blocked" : "no_voice", `${name ?? "play"}: ${(e as Error)?.message ?? ""}`);
      done(false);
    });
  });
}

function browserVoice(text: string, lang: VoiceLang): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) { issue("no_voice"); return resolve(); }
    const voices = speechSynthesis.getVoices();
    const v = voices.find((x) => x.lang === lang) ?? voices.find((x) => x.lang.startsWith(lang.slice(0, 2)));
    if (!voices.length) issue("no_voice");
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang;
    u.rate = 1.03; u.onend = () => resolve(); u.onerror = () => resolve();
    speechSynthesis.speak(u);
    setTimeout(resolve, Math.max(2500, text.split(/\s+/).length * 450));
  });
}

/**
 * Say a line out loud: Sarvam's voice when it's on, the browser's otherwise. Resolves when it has finished
 * (or after a reading-time estimate when muted), so the telestrator can wait for it before the next step.
 */
export function speak(text: string, lang: VoiceLang, muted: boolean): { done: Promise<void>; cancel: () => void } {
  const readMs = Math.max(2200, text.split(/\s+/).length * 330 + 900);
  let cancelled = false, me: Playing | null = null;
  let finish = () => {};
  const spoken = new Promise<void>((resolve) => {
    finish = resolve;
    if (muted) { setTimeout(resolve, readMs); return; }
    stopSpeech();
    emitVoiceState("speaking");
    // start the engine now, while this may still be inside the tap that asked for it
    audioCtx();
    void clip(text, lang).then(async (bytes) => {
      if (cancelled) { emitVoiceState("idle"); return resolve(); }
      if (!bytes) { await browserVoice(text, lang); emitVoiceState("idle"); return resolve(); }
      await playBytes(bytes, (p) => { me = p; current = p; if (cancelled) p.stop(); });
      if (current === me) current = null;
      emitVoiceState("idle");
      resolve();
    });
  });
  // captions still need time on screen if an engine "finishes" at once
  const floor = new Promise<void>((r) => setTimeout(r, readMs * 0.6));
  return {
    done: Promise.all([spoken, floor]).then(() => {}),
    cancel: () => { cancelled = true; (me as Playing | null)?.stop(); if (!me && typeof window !== "undefined" && "speechSynthesis" in window) speechSynthesis.cancel(); finish(); },
  };
}
export function stopSpeech() {
  current?.stop(); current = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) speechSynthesis.cancel();
  if (voiceState === "speaking") emitVoiceState("idle");
}

/** Commentary: lines queue up so two moments close together are both heard, oldest dropped past two. */
const queue: { text: string; lang: VoiceLang }[] = [];
let talking = false;
export function commentate(text: string, lang: VoiceLang) {
  queue.push({ text, lang });
  while (queue.length > 2) queue.shift();
  if (!talking) void next();
}
async function next() {
  const n = queue.shift();
  if (!n) { talking = false; return; }
  talking = true;
  await speak(n.text, n.lang, false).done;
  void next();
}
export const quiet = () => { queue.length = 0; stopSpeech(); };

// ---------- translating

const tr = new Map<string, string>();
let pending = new Map<string, { text: string; to: Tongue }>();
let timer: ReturnType<typeof setTimeout> | null = null;
const waiters = new Set<() => void>();
const trKey = (text: string, to: Tongue) => `${to}\u0000${text}`;

function flush() {
  timer = null;
  const batch = pending; pending = new Map();
  const byLang = new Map<Tongue, string[]>();
  for (const { text, to } of batch.values()) byLang.set(to, [...(byLang.get(to) ?? []), text]);
  for (const [to, texts] of byLang) {
    for (let i = 0; i < texts.length; i += 24) {
      const chunk = texts.slice(i, i + 24);
      fetch("/api/translate", { method: "POST", body: JSON.stringify({ texts: chunk, to }) })
        .then((r) => (r.ok ? r.json() : { out: null }))
        .then((j: { out: string[] | null }) => { chunk.forEach((t, k) => tr.set(trKey(t, to), j.out?.[k] ?? t)); })
        .catch(() => chunk.forEach((t) => tr.set(trKey(t, to), t)))
        .finally(() => waiters.forEach((w) => w()));
    }
  }
}
function want(text: string, to: Tongue) {
  const k = trKey(text, to);
  if (tr.has(k) || pending.has(k)) return;
  pending.set(k, { text, to });
  timer ??= setTimeout(flush, 60);
}

/** The text in the viewer's language. Shows the English until the translation lands. */
export function useTr(text: string, to?: Tongue): string {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!to || !text) return;
    const k = trKey(text, to);
    if (tr.has(k)) return;
    const w = () => { if (tr.has(k)) bump((x) => x + 1); };
    waiters.add(w); want(text, to);
    return () => { waiters.delete(w); };
  }, [text, to]);
  return (to && text && tr.get(trKey(text, to))) || text;
}

/** Translate now and wait: for Ask answers and anything about to be spoken. */
export async function translateNow(text: string, to?: Tongue): Promise<string> {
  if (!to || !text.trim()) return text;
  const k = trKey(text, to);
  if (tr.has(k)) return tr.get(k)!;
  return new Promise((resolve) => {
    const w = () => { if (tr.has(k)) { waiters.delete(w); resolve(tr.get(k)!); } };
    waiters.add(w); want(text, to);
    setTimeout(() => { waiters.delete(w); resolve(tr.get(k) ?? text); }, 9000);
  });
}

// ---------- listening

export interface Heard { text: string; english: string; lang: VoiceLang }
/**
 * Record a question. It stops by itself once you go quiet after speaking (judged against the room's own
 * noise, not a fixed level, so a quiet mic still works), when you tap again, or after 15 s; then Sarvam
 * transcribes it. Null from `result` means nothing usable came back, and the reason has been reported.
 */
export function listen(bundleId: string, on: { level?: (v: number) => void; sending?: () => void } = {}): { stop: () => void; result: Promise<Heard | null> } {
  let stopNow = () => {}, byHand = false, cancelled = false, recording = false;
  let cancel = () => {};
  const cancelledEarly = new Promise<null>((r) => { cancel = () => { cancelled = true; r(null); }; });
  // must happen inside the tap: an engine started later can stay suspended and hear only zeros
  const c = audioCtx();
  const main = (async (): Promise<Heard | null> => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { issue("mic_missing", `mediaDevices=${Boolean(navigator.mediaDevices)} MediaRecorder=${typeof MediaRecorder} secure=${isSecureContext}`); return null; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (firstErr) {
      if (cancelled) return null;
      const e1 = firstErr as Error;
      // Some mics / Linux PulseAudio setups reject processing constraints; retry with plain { audio: true }
      if (e1.name !== "NotAllowedError" && e1.name !== "SecurityError") {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
        catch (e2) {
          if (cancelled) return null;
          const err = e2 as Error;
          const inputs = await navigator.mediaDevices.enumerateDevices().then((d) => d.filter((x) => x.kind === "audioinput").map((x) => x.label || "(unlabelled)").join(" | ")).catch(() => "?");
          const kind: VoiceIssue = err.name === "NotFoundError" || err.name === "DevicesNotFoundError" ? "mic_missing"
            : err.name === "NotReadableError" || err.name === "AbortError" ? "mic_busy" : "mic_blocked";
          issue(kind, `${err.name}: ${err.message} · inputs: ${inputs || "none"}`);
          return null;
        }
      } else {
        const inputs = await navigator.mediaDevices.enumerateDevices().then((d) => d.filter((x) => x.kind === "audioinput").map((x) => x.label || "(unlabelled)").join(" | ")).catch(() => "?");
        issue("mic_blocked", `${e1.name}: ${e1.message} · inputs: ${inputs || "none"}`);
        return null;
      }
    }
    // tapped again while the browser was still asking for permission
    if (cancelled) { stream.getTracks().forEach((x) => x.stop()); return null; }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const ended = new Promise<void>((r) => { rec.onstop = () => r(); });
    stopNow = () => { if (rec.state !== "inactive") rec.stop(); };

    let source: MediaStreamAudioSourceNode | null = null, raf = 0, spoke = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const started = performance.now();
    if (c && c.state === "running") {
      const an = c.createAnalyser(); an.fftSize = 1024;
      source = c.createMediaStreamSource(stream); source.connect(an);
      const buf = new Float32Array(an.fftSize);
      const t0 = c.currentTime;
      let floor = 0.004, quietSince = started;
      const tick = () => {
        const t = performance.now();
        // If AudioContext clock is stalled, stop trusting silence detection and let the user tap to stop (or 8s)
        if (t - started > 500 && c.currentTime <= t0 + 0.01) {
          spoke = true;
          fallbackTimer = setTimeout(stopNow, 8000);
          return;
        }
        an.getFloatTimeDomainData(buf);
        let sum = 0; for (const v of buf) sum += v * v;
        const rms = Math.sqrt(sum / buf.length);
        if (!spoke && t - started < 500) floor = Math.max(floor, rms); // the room before you speak
        on.level?.(Math.min(1, rms / Math.max(0.02, floor * 6)));
        if (rms > Math.max(0.01, floor * 2.5)) { spoke = true; quietSince = t; }
        if ((spoke && t - quietSince > 1400) || t - started > 15_000) { stopNow(); return; }
        raf = requestAnimationFrame(tick);
      };
      tick();
    } else {
      // no level meter: record until tapped again or 8 s, and let Sarvam decide if anything was said
      spoke = true;
      fallbackTimer = setTimeout(stopNow, 8000);
    }
    rec.start(250); recording = true; emitVoiceState("listening");
    const prevStop = stopNow;
    stopNow = () => { byHand = true; prevStop(); };
    await ended;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    cancelAnimationFrame(raf); source?.disconnect(); stream.getTracks().forEach((x) => x.stop()); on.level?.(0);
    if (voiceState === "listening") emitVoiceState("idle");
    const ms = performance.now() - started;
    if ((!spoke && !byHand) || ms < 500 || !chunks.length) { issue("not_heard"); return null; }
    on.sending?.();
    const form = new FormData();
    const mime = (rec.mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
    const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "mp4" : "webm";
    form.append("file", new Blob(chunks, { type: mime }), `q.${ext}`);
    form.append("bundleId", bundleId);
    const r = await fetch("/api/stt", { method: "POST", body: form }).catch(() => null);
    if (!r?.ok) { issue(r?.status === 400 ? "not_heard" : "stt_failed"); return null; }
    const j = (await r.json()) as Heard;
    if (!j.text) { issue("not_heard"); return null; }
    return j;
  })();
  void main.finally(() => { recording = false; });
  const result = Promise.race([main, cancelledEarly]);
  // before recording starts, a second tap cancels; once it has, it stops and sends what was said
  return { stop: () => { if (recording) stopNow(); else cancel(); }, result };
}

export type { Lang };

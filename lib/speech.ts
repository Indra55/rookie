"use client";
import type { Lang } from "./types";

let voices: SpeechSynthesisVoice[] = [];
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  const load = () => { voices = speechSynthesis.getVoices(); };
  load();
  speechSynthesis.addEventListener?.("voiceschanged", load);
}
const pick = (lang: Lang) =>
  lang === "hi"
    ? voices.find((v) => v.lang === "hi-IN") ?? voices.find((v) => v.lang === "en-IN") ?? voices.find((v) => v.lang.startsWith("en"))
    : voices.find((v) => /en-(GB|US)/.test(v.lang) && /Natural|Google|Samantha|Daniel/.test(v.name)) ?? voices.find((v) => v.lang.startsWith("en"));

/** Speak a line. Resolves when finished, or after an estimated reading time when muted or unsupported. */
export function speak(text: string, lang: Lang, muted: boolean): { done: Promise<void>; cancel: () => void } {
  const readMs = Math.max(2200, text.split(/\s+/).length * 330 + 900);
  let cancel = () => {};
  const spoken = new Promise<void>((resolve) => {
    let finished = false;
    const end = () => { if (!finished) { finished = true; resolve(); } };
    if (muted || typeof window === "undefined" || !("speechSynthesis" in window)) {
      const t = setTimeout(end, readMs);
      cancel = () => { clearTimeout(t); finished = true; };
      return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pick(lang);
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = 1.03;
    u.onend = end; u.onerror = end;
    // some browsers never fire onend: never get stuck
    const guard = setTimeout(end, readMs * 2.2);
    speechSynthesis.speak(u);
    cancel = () => { clearTimeout(guard); finished = true; speechSynthesis.cancel(); };
  });
  // Some engines "finish" instantly (no voices installed, autoplay rules). Captions still need time on screen.
  const floor = new Promise<void>((r) => setTimeout(r, readMs * 0.75));
  return { done: Promise.all([spoken, floor]).then(() => {}), cancel };
}
export const stopSpeech = () => { if (typeof window !== "undefined" && "speechSynthesis" in window) speechSynthesis.cancel(); };

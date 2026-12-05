"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { COMPANION_NAME, KicksAskBuddy } from "@/components/KicksCompanion";
import { chipsFor } from "@/lib/ask";
import { useMatch } from "@/lib/useMatch";
import { TONGUES, type Tongue } from "@/lib/tongues";
import { listen, speak, translateNow, useSarvam, useTr, voiceOf, type Heard } from "@/lib/voice";
import type { Moment, Prefs } from "@/lib/types";
import { useViewerName } from "@/lib/viewer";

/** `q` is what the viewer said or typed, as they said it; `tongue` the language the answer is shown and spoken in. */
type QA = { q: string; a: string; done: boolean; at: string; refs: string[]; tongue?: Tongue; voice?: boolean };
interface SR { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: () => void; start(): void; stop(): void }
export interface AskHandle { ask(q: string): void; listen(): void }

/** "[#id]" tags the model adds point at moments; they become replay buttons. A half-streamed tag is hidden. */
const TAG = /\[#([\w-]+)\]/g;
function detectScriptTongue(s: string): Tongue | undefined {
  if (/[\u0900-\u097F]/.test(s)) return "hi-IN";
  if (/[\u0980-\u09FF]/.test(s)) return "bn-IN";
  if (/[\u0A00-\u0A7F]/.test(s)) return "pa-IN";
  if (/[\u0A80-\u0AFF]/.test(s)) return "gu-IN";
  if (/[\u0B00-\u0B7F]/.test(s)) return "od-IN";
  if (/[\u0B80-\u0BFF]/.test(s)) return "ta-IN";
  if (/[\u0C00-\u0C7F]/.test(s)) return "te-IN";
  if (/[\u0C80-\u0CFF]/.test(s)) return "kn-IN";
  if (/[\u0D00-\u0D7F]/.test(s)) return "ml-IN";
  return undefined;
}
function split(raw: string): { text: string; refs: string[] } {
  const refs = [...raw.matchAll(TAG)].map((m) => m[1]);
  const text = raw.replace(TAG, "").replace(/\[#?[\w-]*$/, "").replace(/\s+([.,!?])/g, "$1").replace(/[ \t]+$/gm, "").trim();
  return { text, refs: refs.filter((r, i) => refs.indexOf(r) === i) };
}

export const AskPanel = forwardRef<AskHandle, {
  matchT: number; minute: string; prefs: Prefs; known: string[]; last: Moment | null; onJump: (m: Moment) => void; fill?: boolean;
}>(function AskPanel({ matchT, minute, prefs, known, last, onJump, fill }, ref) {
  const mx = useMatch();
  const [log, setLog] = useState<QA[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [canVoice, setCanVoice] = useState(false);
  const [sending, setSending] = useState(false);
  const [level, setLevel] = useState(0);
  const [playingAt, setPlayingAt] = useState<number | null>(null);
  const sarvam = useSarvam();
  const stopRec = useRef<(() => void) | null>(null);
  const rec = useRef<SR | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const hi = prefs.lang === "hi";
  const name = useViewerName();

  // Sarvam records and transcribes; without it, only browsers with built-in speech recognition get a mic
  useEffect(() => { setCanVoice(typeof window !== "undefined" && ((sarvam && Boolean(navigator.mediaDevices?.getUserMedia)) || "webkitSpeechRecognition" in window || "SpeechRecognition" in window)); }, [sarvam]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [log]);
  useEffect(() => () => { stopRec.current?.(); rec.current?.stop(); }, []);

  /**
   * `heard`: the question came from the mic. Then the answer comes back in the language it was asked in
   * (unless that was English) and is read out, so the whole exchange can happen without reading.
   */
  async function ask(q: string, heard?: Heard) {
    q = q.trim();
    if (!q || busy) return;
    const history = log.filter((x) => x.done && x.a).slice(-3).map((x) => ({ q: x.q, a: x.a, refs: x.refs }));
    const spokenIn = heard && heard.lang !== "en-IN" ? (heard.lang as Tongue) : undefined;
    const typedTongue = !heard && sarvam ? detectScriptTongue(q) : undefined;
    const tongue = spokenIn ?? typedTongue ?? prefs.tongue;
    setText(""); setBusy(true);
    setLog((l) => [...l.slice(-11), { q: heard?.text ?? q, a: "", done: false, at: minute, refs: [], tongue, voice: Boolean(heard) }]);
    const put = (raw: string, done = false, tr?: string) => { const { text: a, refs } = split(raw); setLog((l) => l.map((x, i) => (i === l.length - 1 ? { ...x, a: tr ?? a, refs, done } : x))); };
    let answer = "";
    try {
      // Hindi asked aloud by a Hinglish viewer: answer in Hinglish, the way they set it up
      const lang = (spokenIn && spokenIn !== "hi-IN") || typedTongue ? "en" : prefs.lang;
      const r = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bundleId: mx.id, question: heard?.english ?? q, matchT: Math.round(matchT), history, ...prefs, lang, known, name }) });
      if (!r.ok || !r.body) throw new Error(`ask ${r.status}`);
      const reader = r.body.getReader(), dec = new TextDecoder();
      let a = "";
      for (;;) { const { done, value } = await reader.read(); if (done) break; a += dec.decode(value, { stream: true }); put(a); }
      a ||= hi ? "Abhi jawab nahi mila. Phir try karo." : "No answer this time. Try again?";
      const target = !typedTongue && lang === "hi" && spokenIn === "hi-IN" ? undefined : tongue;
      answer = target ? await translateNow(split(a).text, target) : split(a).text;
      put(a, true, answer);
    } catch { put(hi ? "Connection gaya. Phir try karo." : "Lost the connection. Try again?", true); }
    setBusy(false);
    if (heard && answer) play(answer, spokenIn ?? prefs.tongue, -1);
  }

  function play(a: string, tongue: Tongue | undefined, i: number) {
    setPlayingAt(i);
    void speak(a, tongue ?? voiceOf(prefs), false).done.then(() => setPlayingAt((x) => (x === i ? null : x)));
  }
  useImperativeHandle(ref, () => ({ ask: (q: string) => void ask(q), listen: () => { if (!listening) voice(); } }));

  function voice() {
    if (listening) { stopRec.current?.(); rec.current?.stop(); return; }
    if (sarvam && "mediaDevices" in navigator) {
      setListening(true);
      const l = listen(mx.id, { level: setLevel, sending: () => { setListening(false); setSending(true); } });
      stopRec.current = l.stop;
      l.result.then((h) => { if (h) void ask(h.english || h.text, h); })
        .catch((e) => console.warn("[rookie voice] listen", e))
        .finally(() => { setListening(false); setSending(false); });
      return;
    }
    const W = window as unknown as { webkitSpeechRecognition?: new () => SR; SpeechRecognition?: new () => SR };
    const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    r.lang = hi ? "en-IN" : "en-US"; r.interimResults = false;
    r.onresult = (e) => { const t = e.results[0][0].transcript; void ask(t); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    rec.current = r; setListening(true); r.start();
  }

  // replay buttons only for moments already seen and actually in the clip: no spoilers, no dead ends
  const replayable = (id: string) => { const m = mx.getMoment(id); return m && m.videoT != null && m.matchT <= matchT + 1 ? m : null; };
  const chips = chipsFor(mx, last, prefs.lang, prefs.team);

  return (
    <section aria-label={`Ask ${COMPANION_NAME}`} className={`flex flex-col ${fill ? "h-full min-h-0" : ""}`}>
      <KicksAskBuddy listening={listening} talking={busy || playingAt !== null} last={last} lang={prefs.lang} compact={log.length > 0} />
      <div className={`scroll-thin space-y-3 overflow-y-auto pr-1 ${fill && log.length ? "min-h-0 flex-1" : fill ? "min-h-0 shrink" : "max-h-[60dvh]"}`} aria-live="polite">
        {log.length === 0 && (
          <div className="rounded-xl border hair bg-turf p-4">
            <p className="display text-2xl font-extrabold leading-none">{hi ? `${name ? `${name}, ` : ""}${COMPANION_NAME} se kuch bhi poocho` : name ? `Hey ${name}, ask ${COMPANION_NAME} anything` : `Ask ${COMPANION_NAME} anything`}</p>
            <p className="mt-1.5 text-[14px] text-mist">{hi ? "Koi sawaal chhota nahi hai. Main sirf ab tak jo hua uski baat karunga, aage ka spoiler nahi." : "No question is too basic. I only talk about what has happened so far, so nothing gets spoiled."}</p>
            {sarvam && <p className="mt-2 text-[13px] text-chalk/80">{hi ? "Mic dabao aur kisi bhi Indian language mein bolo. Main usi mein jawab dunga, bol ke bhi." : "Tap the mic and ask out loud in any Indian language. I'll answer in it, out loud too."}</p>}
          </div>
        )}
        {log.map((x, i) => (
          <div key={i} className="space-y-1.5">
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-white/10 px-3.5 py-2 text-[14px] font-medium text-chalk">
              {x.at && <span className="mr-1.5 font-mono text-[10px] text-mist">{x.at}</span>}{x.voice && <span className="mr-1.5 font-mono text-[10px] text-mist" title="Asked by voice">MIC</span>}{x.q}
            </div>
            <div className="max-w-[95%] rounded-2xl rounded-bl-md border hair bg-turf px-3.5 py-2.5">
              {x.a ? <p className="serif text-[16px] leading-snug">{x.a}{!x.done && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-chalk/70 align-middle" />}</p>
                : <div className="space-y-1.5 py-1"><div className="h-3 w-5/6 animate-pulse rounded bg-white/10" /><div className="h-3 w-2/3 animate-pulse rounded bg-white/10" /></div>}
              {x.done && x.a && (
                <button onClick={() => play(x.a, x.tongue, i)} aria-label="Read this answer out loud"
                  className={`mr-1.5 mt-2 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${playingAt === i || (playingAt === -1 && i === log.length - 1) ? "animate-pulse bg-chalk text-black" : "bg-white/10 hover:bg-white/15"}`}>
                  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor" /><path d="M11.5 5.5a3.5 3.5 0 0 1 0 5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" /></svg>
                  {hi ? "Suno" : "Listen"}{x.tongue ? ` · ${TONGUES.find((t) => t.code === x.tongue)?.name}` : ""}
                </button>
              )}
              {x.done && x.refs.map(replayable).filter(Boolean).slice(0, 2).map((m) => (
                <button key={m!.id} onClick={() => onJump(m!)} className="mr-1.5 mt-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-chalk px-3 text-xs font-semibold text-black hover:bg-white">
                  <svg viewBox="0 0 10 12" width="8" height="10" aria-hidden><path d="M1 0 L10 6 L1 12 Z" fill="currentColor" /></svg>
                  {hi ? "Dobara dekho" : "Watch it again"} {mx.minuteOf(m!)}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {chips.map((c) => <Chip key={c} text={c} tongue={prefs.tongue} disabled={busy} onClick={() => ask(c)} />)}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? (hi ? "Sun raha hoon... bolo, phir ruk jao" : "Listening... speak, then pause or tap the mic") : sending ? (hi ? "Samajh raha hoon..." : "Working out what you said...") : hi ? "Jaise: offside kya hota hai?" : "e.g. why did the ref give that?"} aria-label="Your question"
          className="h-11 min-w-0 flex-1 rounded-full border border-white/15 bg-transparent px-4 text-[15px] placeholder:text-dim focus:border-white/40 focus:outline-none" />
        {canVoice && (
          <button type="button" onClick={voice} aria-label={listening ? "Stop listening" : "Ask by voice"} aria-pressed={listening}
            style={listening ? { boxShadow: `0 0 0 ${2 + level * 10}px color-mix(in srgb, var(--color-heat) 35%, transparent)` } : undefined}
            className={`grid size-11 place-items-center rounded-full transition-shadow ${listening ? "bg-heat text-black" : "bg-white/10 hover:bg-white/15"}`}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" /><path d="M3 8a5 5 0 0 0 10 0M8 13v2" /></svg></button>
        )}
        <button disabled={busy || !text.trim()} className="h-11 rounded-full bg-chalk px-5 text-sm font-semibold text-black disabled:opacity-40">{hi ? "Poocho" : "Ask"}</button>
      </form>
    </section>
  );
});

function Chip({ text, tongue, disabled, onClick }: { text: string; tongue?: Tongue; disabled: boolean; onClick: () => void }) {
  return <button onClick={onClick} disabled={disabled} className="min-h-9 rounded-full border border-white/15 px-3 text-[13px] hover:border-white/40 disabled:opacity-50">{useTr(text, tongue)}</button>;
}

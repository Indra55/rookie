"use client";
import { useEffect, useRef, useState } from "react";
import { CHIPS } from "@/lib/ask";
import { useMatch } from "@/lib/useMatch";
import type { Prefs } from "@/lib/types";

type QA = { q: string; a: string; done: boolean; at: string };
interface SR { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: () => void; start(): void; stop(): void }

export function AskPanel({ matchT, minute, prefs, known, compact }: { matchT: number; minute: string; prefs: Prefs; known: string[]; compact?: boolean }) {
  const mx = useMatch();
  const [log, setLog] = useState<QA[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [canVoice, setCanVoice] = useState(false);
  const rec = useRef<SR | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const hi = prefs.lang === "hi";

  useEffect(() => { setCanVoice(typeof window !== "undefined" && ("webkitSpeechRecognition" in window || "SpeechRecognition" in window)); }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [log]);

  async function ask(q: string) {
    q = q.trim();
    if (!q || busy) return;
    setText(""); setBusy(true);
    setLog((l) => [...l.slice(-5), { q, a: "", done: false, at: minute }]);
    const put = (a: string, done = false) => setLog((l) => l.map((x, i) => (i === l.length - 1 ? { ...x, a, done } : x)));
    try {
      const r = await fetch("/api/ask", { method: "POST", body: JSON.stringify({ bundleId: mx.id, question: q, matchT: Math.round(matchT), ...prefs, known }) });
      const reader = r.body!.getReader(), dec = new TextDecoder();
      let a = "";
      for (;;) { const { done, value } = await reader.read(); if (done) break; a += dec.decode(value, { stream: true }); put(a); }
      put(a || (hi ? "Abhi jawab nahi mila. Phir try karo." : "No answer this time. Try again?"), true);
    } catch { put(hi ? "Connection gaya. Phir try karo." : "Lost the connection. Try again?", true); }
    setBusy(false);
  }

  function voice() {
    if (listening) { rec.current?.stop(); return; }
    const W = window as unknown as { webkitSpeechRecognition?: new () => SR; SpeechRecognition?: new () => SR };
    const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    r.lang = hi ? "en-IN" : "en-US"; r.interimResults = false;
    r.onresult = (e) => { const t = e.results[0][0].transcript; void ask(t); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    rec.current = r; setListening(true); r.start();
  }

  return (
    <section aria-label="Ask" className={`flex flex-col border-t hair ${compact ? "pt-3" : "pt-3.5"}`}>
      <p className="label">{hi ? "Kuch bhi poocho" : "Ask anything"}</p>
      {log.length > 0 && (
        <div className="scroll-thin mt-2 max-h-56 space-y-2.5 overflow-y-auto pr-1" aria-live="polite">
          {log.map((x, i) => (
            <div key={i}>
              <p className="text-sm font-semibold text-chalk"><span className="mr-1.5 font-mono text-[11px] font-medium text-mist">{x.at}</span>{x.q}</p>
              {x.a ? <p className="serif text-[16px] leading-snug">{x.a}{!x.done && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-chalk/70 align-middle" />}</p>
                : <div className="mt-1 space-y-1.5"><div className="h-3 w-5/6 animate-pulse rounded bg-white/10" /><div className="h-3 w-2/3 animate-pulse rounded bg-white/10" /></div>}
            </div>
          ))}
          <div ref={end} />
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CHIPS[prefs.lang].map((c) => (
          <button key={c} onClick={() => ask(c)} disabled={busy} className="min-h-9 rounded-full border border-white/15 px-3 text-sm hover:border-white/40 disabled:opacity-50">{c}</button>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={hi ? "Jaise: offside kya hota hai?" : "e.g. why did the ref give that?"} aria-label="Your question"
          className="h-11 min-w-0 flex-1 rounded-full border border-white/15 bg-transparent px-4 text-[15px] placeholder:text-dim focus:border-white/40 focus:outline-none" />
        {canVoice && (
          <button type="button" onClick={voice} aria-label={listening ? "Stop listening" : "Ask by voice"} aria-pressed={listening}
            className={`grid size-11 place-items-center rounded-full ${listening ? "animate-pulse bg-heat text-black" : "bg-white/10 hover:bg-white/15"}`}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" /><path d="M3 8a5 5 0 0 0 10 0M8 13v2" /></svg></button>
        )}
        <button disabled={busy || !text.trim()} className="h-11 rounded-full bg-chalk px-5 text-sm font-semibold text-black disabled:opacity-40">{hi ? "Poocho" : "Ask"}</button>
      </form>
    </section>
  );
}

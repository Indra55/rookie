"use client";
import { AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MatchLoader } from "@/components/MatchLoader";
import type { EmbedMirror } from "@/lib/index/youtube";
import { setPrefs } from "@/lib/learn";

const STEPS = ["Watching the highlight", "Finding the match", "Lining up the moments", "Ready"];
const SAVED = "rookie.indexJob";
/** Error codes that get a heading above the message, saying whose side the problem is on. */
const LABELS: Record<string, string> = {
  EMBED_DISABLED: "Embedding disabled by this YouTube channel",
  GEMINI_OVERLOADED: "Google Gemini is overloaded",
  GEMINI_QUOTA: "Gemini rate limit reached",
};

const fmtDur = (sec: number | null) => {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
};

interface JobState { status: "running" | "done" | "error" | "cancelled"; step: number; progress: number; bundleId?: string; error?: string; retryable?: boolean; startedAt?: number; code?: string; note?: string }
type Phase =
  | { kind: "idle" }
  | { kind: "starting" }
  | { kind: "running"; jobId: string; job?: JobState }
  | { kind: "error"; message: string; retryable: boolean; code?: string; mirrors?: EmbedMirror[]; videoTitle?: string; blockedUrl?: string };

/** Paste a YouTube highlight, watch it get indexed, land on its watch page. A running job survives a reload. */
export function IndexBox({ autoFocus = false, onNavigate }: { autoFocus?: boolean; onNavigate?: () => void } = {}) {
  const router = useRouter();
  const inputId = useId();
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [opening, setOpening] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollToken = useRef(0);
  const mounted = useRef(true);
  const clearSaved = () => { try { localStorage.removeItem(SAVED); } catch { /* ignore */ } };
  const writeSaved = (v: string) => { try { localStorage.setItem(SAVED, v); } catch { /* ignore */ } };

  const open = useCallback((bundleId: string) => {
    clearSaved();
    setPrefs({});
    if (onNavigate) onNavigate();
    else setOpening(true);
    router.push(`/watch/${bundleId}`);
  }, [router, onNavigate]);

  const poll = useCallback((jobId: string) => {
    const token = ++pollToken.current;
    const tick = async () => {
      if (!mounted.current || pollToken.current !== token) return;
      const r = await fetch(`/api/index/${jobId}`, { cache: "no-store" }).catch(() => null);
      if (!mounted.current || pollToken.current !== token) return;
      if (!r) { timer.current = setTimeout(tick, 4000); return; } // offline for a moment: keep trying
      const j = (await r.json().catch(() => ({}))) as JobState & { error?: string };
      if (!mounted.current || pollToken.current !== token) return;
      if (!r.ok) { clearSaved(); setPhase({ kind: "error", message: j.error ?? "That indexing job is gone. Paste the link again.", retryable: true }); return; }
      if (j.status === "done" && j.bundleId) { setPhase({ kind: "running", jobId, job: j }); open(j.bundleId); return; }
      if (j.status === "error") { clearSaved(); setPhase({ kind: "error", message: j.error ?? "Indexing failed.", retryable: j.retryable ?? true, code: j.code }); return; }
      if (j.status === "cancelled") { clearSaved(); setPhase({ kind: "idle" }); return; }
      setPhase({ kind: "running", jobId, job: j });
      timer.current = setTimeout(tick, 2000);
    };
    void tick();
  }, [open]);

  // resume a job started before a reload
  useEffect(() => {
    mounted.current = true;
    const saved = (() => { try { return JSON.parse(localStorage.getItem(SAVED) ?? "null") as { jobId: string; url: string } | null; } catch { return null; } })();
    if (saved?.jobId) {
      setUrl(saved.url); setPhase({ kind: "running", jobId: saved.jobId }); poll(saved.jobId);
    }
    return () => {
      mounted.current = false;
      pollToken.current++;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [poll]);

  useEffect(() => {
    if (phase.kind !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase.kind]);

  const submit = async (targetUrl: string, allowTracker = false) => {
    const trimmed = targetUrl.trim();
    if (!trimmed || phase.kind === "starting" || phase.kind === "running") return;
    setUrl(trimmed);
    setPhase({ kind: "starting" });
    const r = await fetch("/api/index", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(allowTracker ? { url: trimmed, allowTracker: true } : { url: trimmed }),
    }).catch(() => null);
    const j = r
      ? ((await r.json().catch(() => ({}))) as {
          jobId?: string;
          bundleId?: string;
          error?: string;
          code?: string;
          mirrors?: EmbedMirror[];
          videoTitle?: string;
        })
      : {};
    if (j.bundleId) return open(j.bundleId);
    if (!r?.ok || !j.jobId) {
      return setPhase({
        kind: "error",
        message: j.error ?? "Couldn't reach Rookie. Check your connection and try again.",
        retryable: (r?.status ?? 500) >= 500,
        code: j.code,
        mirrors: j.mirrors,
        videoTitle: j.videoTitle,
        blockedUrl: j.code === "EMBED_DISABLED" ? trimmed : undefined,
      });
    }
    writeSaved(JSON.stringify({ jobId: j.jobId, url: trimmed }));
    setPhase({ kind: "running", jobId: j.jobId });
    poll(j.jobId);
  };

  const start = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await submit(url);
  };

  const cancel = async () => {
    if (phase.kind !== "running") return;
    pollToken.current++;
    if (timer.current) clearTimeout(timer.current);
    clearSaved();
    setPhase({ kind: "idle" });
    await fetch(`/api/index/${phase.jobId}`, { method: "DELETE" }).catch(() => null);
  };

  const busy = phase.kind === "starting" || phase.kind === "running";
  const step = phase.kind === "running" ? phase.job?.step ?? 0 : -1;
  const elapsed = phase.kind === "running" && phase.job?.startedAt ? Math.max(0, Math.round((now - phase.job.startedAt) / 1000)) : null;

  return (
    <div>
      <form onSubmit={start}
        className="flex h-[52px] items-center gap-2 rounded-full border pl-5 pr-1.5 transition-colors border-white/12 bg-white/[.03] focus-within:border-white/35">
        <label htmlFor={inputId} className="sr-only">YouTube highlight link</label>
        <input id={inputId} autoFocus={autoFocus} value={url} onChange={(e) => setUrl(e.target.value)} disabled={busy} inputMode="url" autoComplete="off" spellCheck={false}
          placeholder="Paste a YouTube link"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none focus-visible:outline-none! disabled:opacity-60 text-chalk placeholder:text-mist/70" />
        <button type="submit" disabled={busy || !url.trim()}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-full px-5 text-sm font-bold transition-colors disabled:cursor-not-allowed bg-chalk text-black hover:bg-white disabled:bg-white/[.08] disabled:text-mist">
          {phase.kind === "starting" ? "Checking…" : "Get it ready"}
        </button>
      </form>
      <p className="mt-2.5 pl-5 text-xs text-mist">Any public football highlight, up to 15 minutes. Takes about a minute the first time.</p>

      {phase.kind === "running" && (
        <div className="mt-5" aria-live="polite">
          <ol className="space-y-2">
            {STEPS.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 text-[15px] ${i < step ? "text-mist" : i === step ? "text-chalk" : "text-mist/50"}`}>
                <span className={`grid size-5 place-items-center rounded-full border text-[10px] ${i < step ? "border-white/30 bg-white/15" : i === step ? "border-chalk" : "border-white/10"}`}>
                  {i < step ? "✓" : i === step ? <i className="block size-1.5 animate-pulse rounded-full bg-chalk" /> : ""}
                </span>
                {s}
              </li>
            ))}
          </ol>
          {phase.job?.note && <p className="mt-4 text-[13px] leading-snug text-heat">{phase.job.note}</p>}
          <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full transition-[width] duration-700 bg-chalk" style={{ width: `${Math.round((phase.job?.progress ?? 0.03) * 100)}%` }} />
          </div>
          <div className="mt-3 flex items-center gap-4">
            <p className="text-xs text-mist">This usually takes about a minute{elapsed != null ? ` · ${elapsed}s so far` : ""}. You can leave this page and come back.</p>
            <button onClick={cancel} className="ml-auto rounded-full border px-3 py-1.5 label border-white/10 hover:border-white/35 hover:text-chalk">Cancel</button>
          </div>
        </div>
      )}

      {phase.kind === "error" && (
        <div className={`mt-4 rounded-xl border px-4 py-3.5 ${phase.code && LABELS[phase.code] ? "border-heat/60 bg-heat/[.08]" : "border-heat/50"}`} role="alert">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              {phase.code && LABELS[phase.code] && (
                <p className="label text-heat">{LABELS[phase.code]}</p>
              )}
              <p className={`text-sm text-chalk ${phase.code && LABELS[phase.code] ? "mt-1 leading-snug" : ""}`}>
                {phase.code === "EMBED_DISABLED" && phase.mirrors && phase.mirrors.length > 0
                  ? "This channel blocks external playback, so Rookie found embeddable uploads of the same match:"
                  : phase.message}
              </p>
            </div>
            {phase.retryable && <button type="button" onClick={() => start()} className="ml-auto rounded-full border px-3 py-1.5 label border-white/10 hover:border-white/35 hover:text-chalk">Try again</button>}
          </div>

          {phase.code === "EMBED_DISABLED" && phase.mirrors && phase.mirrors.length > 0 && (
            <ul className="mt-3 max-h-48 space-y-1.5 overflow-y-auto pr-0.5 scroll-thin">
              {phase.mirrors.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => void submit(m.url, false)}
                    className="group flex w-full items-center gap-2.5 rounded-lg border border-white/10 bg-black/55 p-1.5 text-left transition hover:border-heat/60 hover:bg-black/80"
                  >
                    <span className="relative h-11 w-20 shrink-0 overflow-hidden rounded-md bg-white/[.06]">
                      <img src={m.thumbnail} alt="" className="size-full object-cover" loading="lazy" />
                      {m.duration != null && (
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-black/85 px-1 py-0.5 font-mono text-[9px] tabular text-chalk">
                          {fmtDur(m.duration)}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 block text-xs font-semibold text-chalk group-hover:text-white">
                        {m.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-mist">
                        {m.channel || "YouTube"} · Embeddable
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-chalk px-2.5 py-1 text-[11px] font-bold text-black transition group-hover:bg-white">
                      Use
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {phase.code === "EMBED_DISABLED" && phase.blockedUrl && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
              <p className="text-xs text-mist">
                Want this exact upload? Watch with Match Tracker + synced YouTube pop-out.
              </p>
              <button
                type="button"
                onClick={() => void submit(phase.blockedUrl!, true)}
                className="shrink-0 rounded-full border border-white/20 bg-white/[.06] px-3 py-1.5 text-xs font-semibold text-chalk transition hover:border-chalk hover:bg-white/15"
              >
                Index in Match Tracker
              </button>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {opening && <MatchLoader fullscreen />}
      </AnimatePresence>
    </div>
  );
}

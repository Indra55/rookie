"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { setPrefs } from "@/lib/learn";

const STEPS = ["Watching the highlight", "Finding the match", "Lining up the moments", "Ready"];
const SAVED = "rookie.indexJob";

interface JobState { status: "running" | "done" | "error" | "cancelled"; step: number; progress: number; bundleId?: string; error?: string; retryable?: boolean; startedAt?: number }
type Phase = { kind: "idle" } | { kind: "starting" } | { kind: "running"; jobId: string; job?: JobState } | { kind: "error"; message: string; retryable: boolean };

/** Paste a YouTube highlight, watch it get indexed, land on its watch page. A running job survives a reload. */
export function IndexBox() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [now, setNow] = useState(() => Date.now());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const open = useCallback((bundleId: string) => {
    localStorage.removeItem(SAVED);
    setPrefs({});
    router.push(`/watch/${bundleId}`);
  }, [router]);

  const poll = useCallback((jobId: string) => {
    const tick = async () => {
      const r = await fetch(`/api/index/${jobId}`, { cache: "no-store" }).catch(() => null);
      if (!r) { timer.current = setTimeout(tick, 4000); return; } // offline for a moment: keep trying
      const j = (await r.json().catch(() => ({}))) as JobState & { error?: string };
      if (!r.ok) { localStorage.removeItem(SAVED); setPhase({ kind: "error", message: j.error ?? "That indexing job is gone. Paste the link again.", retryable: true }); return; }
      if (j.status === "done" && j.bundleId) { setPhase({ kind: "running", jobId, job: j }); open(j.bundleId); return; }
      if (j.status === "error") { localStorage.removeItem(SAVED); setPhase({ kind: "error", message: j.error ?? "Indexing failed.", retryable: j.retryable ?? true }); return; }
      if (j.status === "cancelled") { localStorage.removeItem(SAVED); setPhase({ kind: "idle" }); return; }
      setPhase({ kind: "running", jobId, job: j });
      timer.current = setTimeout(tick, 2000);
    };
    void tick();
  }, [open]);

  // resume a job started before a reload
  useEffect(() => {
    const saved = (() => { try { return JSON.parse(localStorage.getItem(SAVED) ?? "null") as { jobId: string; url: string } | null; } catch { return null; } })();
    if (saved?.jobId) {
      setUrl(saved.url); setPhase({ kind: "running", jobId: saved.jobId }); poll(saved.jobId);
    }
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [poll]);

  useEffect(() => {
    if (phase.kind !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase.kind]);

  const start = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!url.trim() || phase.kind === "starting" || phase.kind === "running") return;
    setPhase({ kind: "starting" });
    const r = await fetch("/api/index", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url.trim() }) }).catch(() => null);
    const j = r ? ((await r.json().catch(() => ({}))) as { jobId?: string; bundleId?: string; error?: string }) : {};
    if (j.bundleId) return open(j.bundleId);
    if (!r?.ok || !j.jobId) return setPhase({ kind: "error", message: j.error ?? "Couldn't reach Rookie. Check your connection and try again.", retryable: (r?.status ?? 500) >= 500 });
    localStorage.setItem(SAVED, JSON.stringify({ jobId: j.jobId, url: url.trim() }));
    setPhase({ kind: "running", jobId: j.jobId });
    poll(j.jobId);
  };

  const cancel = async () => {
    if (phase.kind !== "running") return;
    if (timer.current) clearTimeout(timer.current);
    localStorage.removeItem(SAVED);
    setPhase({ kind: "idle" });
    await fetch(`/api/index/${phase.jobId}`, { method: "DELETE" }).catch(() => null);
  };

  const busy = phase.kind === "starting" || phase.kind === "running";
  const step = phase.kind === "running" ? phase.job?.step ?? 0 : -1;
  const elapsed = phase.kind === "running" && phase.job?.startedAt ? Math.max(0, Math.round((now - phase.job.startedAt) / 1000)) : null;

  return (
    <div>
      <form onSubmit={start} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="yt" className="sr-only">YouTube highlight link</label>
        <input id="yt" value={url} onChange={(e) => setUrl(e.target.value)} disabled={busy} inputMode="url" autoComplete="off" spellCheck={false}
          placeholder="https://www.youtube.com/watch?v=…"
          className="h-12 min-w-0 flex-1 rounded-full border hair bg-white/[.04] px-5 text-[15px] text-chalk placeholder:text-mist/70 focus:border-white/40 focus:outline-none disabled:opacity-60" />
        <button type="submit" disabled={busy || !url.trim()}
          className="inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-chalk px-6 text-base font-semibold text-black transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40">
          {phase.kind === "starting" ? "Checking…" : "Index it"}
        </button>
      </form>
      <p className="mt-2 text-xs text-mist">Any public football highlight, up to 15 minutes. Official league or broadcaster channels work best.</p>

      {phase.kind === "running" && (
        <div className="mt-5" aria-live="polite">
          <ol className="space-y-2">
            {STEPS.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 text-[15px] ${i < step ? "text-mist" : i === step ? "text-chalk" : "text-mist/50"}`}>
                <span className={`grid size-5 place-items-center rounded-full border text-[10px] ${i < step ? "border-white/30 bg-white/15" : i === step ? "border-chalk" : "hair"}`}>
                  {i < step ? "✓" : i === step ? <i className="block size-1.5 animate-pulse rounded-full bg-chalk" /> : ""}
                </span>
                {s}
              </li>
            ))}
          </ol>
          <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-chalk transition-[width] duration-700" style={{ width: `${Math.round((phase.job?.progress ?? 0.03) * 100)}%` }} />
          </div>
          <div className="mt-3 flex items-center gap-4">
            <p className="text-xs text-mist">This usually takes about a minute{elapsed != null ? ` · ${elapsed}s so far` : ""}. You can leave this page and come back.</p>
            <button onClick={cancel} className="label ml-auto rounded-full border hair px-3 py-1.5 hover:border-white/35 hover:text-chalk">Cancel</button>
          </div>
        </div>
      )}

      {phase.kind === "error" && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-heat/50 px-4 py-3" role="alert">
          <p className="text-sm text-chalk">{phase.message}</p>
          {phase.retryable && <button onClick={() => start()} className="label ml-auto rounded-full border hair px-3 py-1.5 hover:border-white/35 hover:text-chalk">Try again</button>}
        </div>
      )}
    </div>
  );
}

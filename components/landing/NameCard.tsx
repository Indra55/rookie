"use client";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { saveName } from "@/lib/viewer";

const ID = "rookie.visitor";
const EASE = [0.22, 1, 0.36, 1] as const;

export { savedName } from "@/lib/viewer";

let memVisitorId: string | null = null;
const visitorId = () => {
  let id: string | null = null;
  try { id = localStorage.getItem(ID); } catch { id = memVisitorId; }
  if (!id) {
    // randomUUID only exists on https and localhost; build a v4 by hand elsewhere
    id = crypto.randomUUID?.() ??
      "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
    memVisitorId = id;
    try { localStorage.setItem(ID, id); } catch { /* ignore */ }
  }
  return id;
};

const COUNTED = "rookie.counted";
let memCounted = false;

function clientMeta() {
  try {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const screen = typeof window !== "undefined" && window.screen ? `${window.screen.width}x${window.screen.height}` : "";
    const viewport = typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : "";
    const platform = nav.userAgentData?.platform || nav.platform || "";
    return {
      timezone,
      language: nav.language || "",
      screen,
      viewport,
      platform,
      touch: (nav.maxTouchPoints ?? 0) > 0,
      referrer: typeof document !== "undefined" ? document.referrer.slice(0, 300) : "",
      path: typeof window !== "undefined" ? window.location.pathname.slice(0, 120) : "",
    };
  } catch {
    return {};
  }
}

/**
 * Tell the server who's here. One visit per browser session: the match menu and the watch page both call
 * this, and only the first call in a session counts. `force` (a name just typed) always saves.
 * Resolves to an error message, or null.
 */
export async function reportVisit(name: string, force = false): Promise<string | null> {
  let already = memCounted;
  if (!already) {
    try { already = Boolean(sessionStorage.getItem(COUNTED)); } catch { /* ignore */ }
  }
  if (!force && already) return null;
  const r = await fetch("/api/visitor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: visitorId(), name, ...clientMeta() }),
  }).catch(() => null);
  if (r?.status === 400) return ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "That name didn't work. Try another.";
  if (r?.ok) {
    memCounted = true;
    try { sessionStorage.setItem(COUNTED, "1"); } catch { /* ignore */ }
  }
  return null; // offline or a server hiccup shouldn't keep anyone from the match
}

/**
 * The card the match menu and the name gate share: the picture blurred behind, a dark card with the
 * picture on the left, and whatever goes on the right. Escape and the backdrop close it; the page
 * behind doesn't scroll while it's open. Its root animates out, so it can sit in an AnimatePresence.
 */
export function GateCard({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
      onClick={onClose}
      className="fixed inset-0 z-[80] grid place-items-center overflow-hidden p-3 sm:p-6"
      role="dialog" aria-modal="true" aria-labelledby="watch-modal-title"
    >
      {/* behind the card: the same picture, blown up and soft */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-black">
        <img src="/gate/ceiling.jpg" alt="" className="absolute inset-0 size-full scale-110 object-cover blur-[14px]" />
        <div className="absolute inset-0 bg-black/55" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.5, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
        className="relative grid max-h-[94vh] w-full max-w-[1040px] grid-cols-1 overflow-y-auto rounded-[28px] border border-white/10 bg-[#0b0b0c] p-2.5 text-chalk shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] scroll-thin md:h-[min(760px,92vh)] md:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] md:overflow-hidden"
      >
        <div className="relative h-40 overflow-hidden rounded-[20px] bg-[#9cc5d8] md:h-auto">
          <motion.img
            src="/gate/ceiling.jpg" alt="" aria-hidden draggable={false}
            initial={{ scale: 1.12 }} animate={{ scale: 1 }} transition={{ duration: 1.6, ease: EASE }}
            className="absolute inset-0 size-full select-none object-cover object-[50%_45%]"
          />
        </div>

        <button
          type="button" onClick={onClose} aria-label="Close"
          className="absolute right-4 top-4 z-10 grid size-9 place-items-center rounded-full text-mist transition-colors hover:bg-white/[.08] hover:text-chalk max-md:bg-black/70"
        >
          <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>

        <div className="relative min-h-0 min-w-0 px-4 pb-5 pt-4 sm:px-7 md:px-9 md:pb-6 md:pt-6">{children}</div>
      </motion.div>
    </motion.div>
  );
}

/** Just the name question, for pages reached without the match menu (the hero's button, a shared link). */
export function NameGate({ onDone, onLeave }: { onDone: (name: string) => void; onLeave: () => void }) {
  return (
    <GateCard onClose={onLeave}>
      <NameStep onBack={onLeave} onDone={onDone} />
    </GateCard>
  );
}

const up = (delay: number) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.55, ease: EASE, delay } });

/** First step of the match menu: "what should Rookie call you?". Lives in the right half of the card. */
export function NameStep({ initial = "", onDone, onBack }: { initial?: string; onDone: (name: string) => void; onBack: () => void }) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim().replace(/\s+/g, " ");
    if (!n || busy) return;
    setBusy(true); setError(null);
    const err = await reportVisit(n, true);
    setBusy(false);
    if (err) return setError(err);
    saveName(n);
    onDone(n);
  };

  return (
    <div className="flex h-full flex-col">
      <button type="button" onClick={onBack} className="label -ml-1 inline-flex w-fit items-center gap-2 rounded-md px-1 py-1 transition-colors hover:text-chalk">
        <Arrow back /> Back
      </button>

      <div className="mt-8 md:mt-auto">
        <motion.p {...up(0.1)} className="label">Before kick-off</motion.p>
        <motion.h2 {...up(0.16)} id="watch-modal-title" className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-6xl">
          What should Rookie call you?
        </motion.h2>
      </div>

      <motion.form {...up(0.24)} onSubmit={submit} className="mt-9 space-y-3">
        <label htmlFor="rookie-name" className="sr-only">Your first name</label>
        <input id="rookie-name" autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(null); }}
          maxLength={40} autoComplete="given-name" spellCheck={false} placeholder="Your first name"
          aria-invalid={!!error} aria-describedby="rookie-name-note"
          className="h-[52px] w-full rounded-full bg-white/[.06] px-5 text-[15px] text-chalk outline-none transition-colors placeholder:text-mist focus:bg-white/[.09] focus-visible:rounded-full! focus-visible:outline-none!" />
        <button type="submit" disabled={!name.trim() || busy}
          className="group inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-chalk text-[15px] font-bold text-black transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-white/[.08] disabled:text-mist">
          {busy ? "One sec…" : "Continue"}
          <span className="transition-transform group-enabled:group-hover:translate-x-0.5"><Arrow /></span>
        </button>
        <p id="rookie-name-note" className={`pl-5 text-xs ${error ? "text-heat" : "text-mist"}`} role={error ? "alert" : undefined}>
          {error ?? "Just so Rookie can say hi."}
        </p>
      </motion.form>

      <motion.div {...up(0.32)} className="mt-10 md:mt-auto md:pt-12">
        <Wordmark />
      </motion.div>
    </div>
  );
}

export function Wordmark() {
  return (
    <div className="flex items-center gap-4">
      <span className="flex items-center gap-2">
        <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden>
          <circle cx="12" cy="12" r="11" fill="#f1efe9" />
          <path d="M12 7.2l4.2 3-1.6 5h-5.2l-1.6-5z" fill="#000" />
          <path d="M12 7.2V2M16.2 10.2l4.6-1.8M14.6 15.2l2.8 4.2M9.4 15.2l-2.8 4.2M7.8 10.2L3.2 8.4" stroke="#000" strokeWidth="1.3" />
        </svg>
        <span className="display text-[28px] font-black uppercase leading-none tracking-tight">Rookie</span>
      </span>
      <p className="serif text-[14px] leading-[1.2] text-mist">The friend who explains<br />football as it happens.</p>
    </div>
  );
}

export const Arrow = ({ back = false }: { back?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
    <path d={back ? "M12 7H2M6 3L2 7l4 4" : "M2 7h10M8 3l4 4-4 4"} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { IndexBox } from "@/components/IndexBox";
import { Arrow, GateCard, NameStep, reportVisit, savedName } from "@/components/landing/NameCard";
import { Sticker } from "@/components/landing/Sticker";
import { setPrefs } from "@/lib/learn";

interface MatchSummary {
  id: string;
  href: string;
  home: { name: string; code: string; color: string };
  away: { name: string; code: string; color: string };
  competition: string;
  round: string;
  date: string;
  momentCount: number;
  durationSec: number;
  featured: boolean;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const fmtDate = (iso: string) => {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

const fmtDur = (sec: number) => {
  if (!sec || sec <= 0) return "";
  const m = Math.round(sec / 60);
  return `${m} min`;
};

/**
 * The match menu, opened from "Watch now" or "Bring your own match". One dark card: a picture on the left,
 * and on the right first "what should Rookie call you?" (once per browser), then the matches and the paste box.
 */
export function WatchModal({
  open,
  focusUpload = false,
  onClose,
}: {
  open: boolean;
  focusUpload?: boolean;
  onClose: () => void;
}) {
  const [matches, setMatches] = useState<MatchSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  // who's watching: asked once per browser, then every later open just counts a visit
  const [name, setName] = useState<string | null>(null);
  const [step, setStep] = useState<"name" | "pick" | null>(null);

  useEffect(() => {
    if (!open) return setStep(null);
    const n = savedName();
    setName(n);
    setStep(n ? "pick" : "name");
    if (n) void reportVisit(n);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setLoading(true);
    fetch("/api/matches", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { matches?: MatchSummary[] } | null) => {
        if (live && d?.matches) setMatches(d.matches);
      })
      .catch(() => {})
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <GateCard onClose={onClose}>
          <AnimatePresence mode="wait" initial={false}>
            {step === "name" && (
              <motion.div key="name" className="h-full" exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.25, ease: EASE }}>
                <NameStep initial={name ?? ""} onBack={onClose} onDone={(n) => { setName(n); setStep("pick"); }} />
              </motion.div>
            )}
            {step === "pick" && (
              <motion.div key="pick" className="flex h-full min-h-0 flex-col"
                initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: EASE }}>
                <p className="label pr-10">
                  Hey <span className="text-chalk">{name}</span>
                  <button type="button" onClick={() => setStep("name")} className="ml-2 underline decoration-white/20 underline-offset-4 transition-colors hover:text-chalk">not you?</button>
                </p>
                <h2 id="watch-modal-title" className="display mt-3 text-4xl font-black uppercase leading-[.9] sm:text-5xl">
                  Pick a match, or bring{" "}
                  <span className="whitespace-nowrap">
                    <span className="relative inline-block text-heat">
                      your own.
                      {/* hand-drawn underline, same as the hero's "mad." */}
                      <svg viewBox="0 0 180 18" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute -bottom-2 left-0 h-2.5 w-full text-heat/85">
                        <motion.path d="M3 13 C 48 4, 128 3, 177 11" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"
                          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: EASE, delay: 0.45 }} />
                      </svg>
                    </span>
                    {/* a ball that pops in, then keeps floating */}
                    <motion.span aria-hidden className="ml-3 inline-block align-middle"
                      animate={{ y: [0, -5, 0] }} transition={{ duration: 3.2, ease: "easeInOut", repeat: Infinity, delay: 1 }}>
                      <Sticker src="/stickers/brazuca.png" size={52} rotate={12} delay={0.6} className="-my-4" />
                    </motion.span>
                  </span>
                </h2>

                {/* ready to watch */}
                <div className="mt-6 flex items-baseline justify-between">
                  <h3 className="label text-chalk">Ready to watch</h3>
                  <span className="label tabular">{matches ? `${matches.length} matches` : "Loading"}</span>
                </div>
                <ul className="-mx-3 mt-2 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 scroll-thin max-md:max-h-[340px]">
                  {loading && !matches && [0, 1, 2].map((k) => (
                    <li key={k} className="border-t border-white/[.07] py-3.5"><div className="h-4 w-2/3 animate-pulse rounded bg-white/[.06]" /><div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-white/[.04]" /></li>
                  ))}
                  {matches?.map((m, i) => (
                    <motion.li key={m.id} className="border-t border-white/[.07] first:border-t-0"
                      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE, delay: 0.1 + i * 0.04 }}>
                      <Link
                        href={m.href}
                        onClick={() => {
                          setPrefs({});
                          onClose();
                        }}
                        className="group -mx-3 flex items-center gap-3.5 rounded-xl px-3 py-3 transition-colors hover:bg-white/[.04]"
                      >
                        <span className="flex h-8 shrink-0 gap-[3px]" aria-hidden>
                          <i className="block w-[3px] rounded-full ring-1 ring-white/10" style={{ backgroundColor: m.home.color || "#75aadb" }} />
                          <i className="block w-[3px] rounded-full ring-1 ring-white/10" style={{ backgroundColor: m.away.color || "#5a78ff" }} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="display truncate text-[21px] font-extrabold leading-none">
                            {m.home.name} <span className="mx-0.5 font-semibold text-dim">v</span> {m.away.name}
                          </p>
                          <p className="label mt-1.5 truncate">
                            {m.featured && <span className="mr-2 text-heat">Featured</span>}
                            {[m.competition, m.round, fmtDate(m.date)].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <span className="label hidden shrink-0 tabular lg:block">
                          {m.momentCount} moments{m.durationSec ? ` · ${fmtDur(m.durationSec)}` : ""}
                        </span>
                        <span className="shrink-0 -translate-x-1 opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100"><Arrow /></span>
                      </Link>
                    </motion.li>
                  ))}
                </ul>

                {/* bring your own */}
                <div className="mt-4 border-t border-white/10 pt-5">
                  <div className="mb-3 flex items-baseline justify-between gap-4">
                    <h3 className="label text-chalk">Or bring your own</h3>
                    <span className="label hidden sm:block">Any highlight on YouTube</span>
                  </div>
                  <IndexBox autoFocus={focusUpload} onNavigate={onClose} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </GateCard>
      )}
    </AnimatePresence>
  );
}

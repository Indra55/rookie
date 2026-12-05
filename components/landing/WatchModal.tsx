"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { IndexBox } from "@/components/IndexBox";
import { MatchLoader, type MatchLoaderProps } from "@/components/MatchLoader";
import { Arrow, GateCard, NameStep, reportVisit, savedName } from "@/components/landing/NameCard";
import { Sticker } from "@/components/landing/Sticker";
import { flagCode, flagUrl } from "@/lib/flags";
import { setPrefs } from "@/lib/learn";

interface TeamSummary {
  name: string;
  code: string;
  color: string;
  crest?: string;
}

interface MatchSummary {
  id: string;
  href: string;
  home: TeamSummary;
  away: TeamSummary;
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

function TeamBadge({ team, size = "md" }: { team: TeamSummary; size?: "sm" | "md" }) {
  const [failed, setFailed] = useState(false);
  const code = flagCode(team.name);
  const src = !failed ? team.crest || (code ? flagUrl(code) : null) : null;
  const isFlag = !team.crest && !!code;
  const dim = size === "sm" ? "size-7" : "size-8";

  if (src) {
    return (
      <span
        className={`relative grid ${dim} shrink-0 place-items-center overflow-hidden rounded-full border border-white/15 bg-black/70 shadow-sm`}
        title={team.name}
      >
        <img
          src={src}
          alt={team.name}
          draggable={false}
          onError={() => setFailed(true)}
          className={isFlag ? "size-full object-cover" : "size-5 object-contain"}
        />
      </span>
    );
  }

  return (
    <span
      className={`relative grid ${dim} shrink-0 place-items-center rounded-full border border-white/15 text-[9px] font-black tracking-tight text-chalk shadow-sm`}
      style={{ backgroundColor: team.color || "#2a2a30" }}
      title={team.name}
    >
      <span className="rounded-full bg-black/45 px-1 py-0.5 leading-none">{(team.code || team.name.slice(0, 3)).toUpperCase()}</span>
    </span>
  );
}

/**
 * The match menu, opened from "Watch now", "Start watching", or "Bring your own match".
 * One dark card: a picture on the left, and on the right first "what should Rookie call you?" (once per browser),
 * then the Featured showcase match, Indexed matches, and the paste box to index any YouTube highlight.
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
  const pathname = usePathname();
  const [matches, setMatches] = useState<MatchSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<Omit<MatchLoaderProps, "fullscreen"> | null>(null);
  // who's watching: asked once per browser, then every later open just counts a visit
  const [name, setName] = useState<string | null>(null);
  const [step, setStep] = useState<"name" | "pick" | null>(null);

  useEffect(() => {
    setOpening(null);
  }, [pathname]);

  const handleOpenMatch = (e: React.MouseEvent, m: MatchSummary) => {
    setPrefs({});
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    setOpening({
      title: `${m.home.name} v ${m.away.name}`,
      subtitle: [m.competition, m.round, fmtDate(m.date)].filter(Boolean).join(" · ") || undefined,
      homeColor: m.home.color,
      awayColor: m.away.color,
    });
  };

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

  const featured = matches?.find((m) => m.featured) ?? null;
  const indexed = matches?.filter((m) => !m.featured) ?? [];

  return (
    <>
      <AnimatePresence>
        {open && !opening && (
          <GateCard onClose={onClose}>
          <AnimatePresence mode="wait" initial={false}>
            {step === "name" && (
              <motion.div key="name" className="h-full" exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.25, ease: EASE }}>
                <NameStep initial={name ?? ""} onBack={onClose} onDone={(n) => { setName(n); setStep("pick"); }} />
              </motion.div>
            )}
            {step === "pick" && (
              <motion.div
                key="pick"
                className="flex h-full min-h-0 flex-col"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: EASE }}
              >
                <p className="label pr-10">
                  Hey <span className="text-chalk">{name}</span>
                  <button
                    type="button"
                    onClick={() => setStep("name")}
                    className="ml-2 underline decoration-white/20 underline-offset-4 transition-colors hover:text-chalk"
                  >
                    not you?
                  </button>
                </p>
                <h2 id="watch-modal-title" className="display mt-1.5 text-3xl font-black uppercase leading-[.9] sm:text-[42px]">
                  Pick a match, or bring{" "}
                  <span className="whitespace-nowrap">
                    <span className="relative inline-block text-heat">
                      your own.
                      {/* hand-drawn underline, same as the hero's "mad." */}
                      <svg viewBox="0 0 180 18" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute -bottom-2 left-0 h-2.5 w-full text-heat/85">
                        <motion.path
                          d="M3 13 C 48 4, 128 3, 177 11"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="5"
                          strokeLinecap="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.7, ease: EASE, delay: 0.45 }}
                        />
                      </svg>
                    </span>
                    {/* a ball that pops in, then keeps floating */}
                    <motion.span
                      aria-hidden
                      className="ml-2.5 inline-block align-middle"
                      animate={{ y: [0, -5, 0] }}
                      transition={{ duration: 3.2, ease: "easeInOut", repeat: Infinity, delay: 1 }}
                    >
                      <Sticker src="/stickers/brazuca.png" size={44} rotate={12} delay={0.6} className="-my-4" />
                    </motion.span>
                  </span>
                </h2>

                {/* Scrollable match list: Featured highlight card + Indexed match cards */}
                <div className="-mx-2 mt-3.5 min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-2 scroll-thin max-md:max-h-[420px]">
                  {loading && !matches && (
                    <div className="space-y-2.5">
                      <div className="h-28 animate-pulse rounded-2xl border border-white/10 bg-white/[.04]" />
                      <div className="h-16 animate-pulse rounded-xl border border-white/[.07] bg-white/[.03]" />
                    </div>
                  )}

                  {/* Featured match visual showcase card */}
                  {featured && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, ease: EASE, delay: 0.06 }}
                    >
                      <Link
                        href={featured.href}
                        onClick={(e) => handleOpenMatch(e, featured)}
                        className="group relative block overflow-hidden rounded-2xl border border-white/15 bg-[#121317] p-3.5 transition duration-300 hover:border-heat/50 sm:p-4"
                      >
                        {/* Ambient stadium photo + team-color glow */}
                        <img
                          src="/stadium/collage.jpg"
                          alt=""
                          aria-hidden
                          draggable={false}
                          className="pointer-events-none absolute inset-0 size-full select-none object-cover opacity-20 transition duration-500 group-hover:scale-[1.03] group-hover:opacity-28"
                        />
                        <div
                          aria-hidden
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background: `radial-gradient(circle at 12% 20%, ${featured.home.color || "#75aadb"}38, transparent 52%), radial-gradient(circle at 88% 80%, ${featured.away.color || "#5a78ff"}38, transparent 52%), linear-gradient(90deg, rgba(11,11,12,0.92) 0%, rgba(11,11,12,0.72) 62%, rgba(11,11,12,0.45) 100%)`,
                          }}
                        />

                        {/* Subtle hero head cutouts on the right (screen blend removes the black studio matte cleanly) */}
                        <div aria-hidden className="pointer-events-none absolute -bottom-2 right-10 hidden items-end sm:flex">
                          <img
                            src="/hero/heads/messi.png"
                            alt=""
                            draggable={false}
                            className="h-20 w-auto select-none object-contain opacity-85 mix-blend-screen transition duration-300 group-hover:scale-105"
                          />
                          <img
                            src="/hero/heads/mbappe.png"
                            alt=""
                            draggable={false}
                            className="-ml-5 h-19 w-auto select-none object-contain opacity-80 mix-blend-screen transition duration-300 group-hover:scale-105"
                          />
                        </div>

                        <div className="relative flex items-center justify-between gap-2.5 sm:gap-3">
                          <div className="min-w-0 flex-1 sm:pr-28">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-heat px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
                                Featured
                              </span>
                              <span className="label text-[10px] text-chalk/75">
                                {featured.momentCount} moments{featured.durationSec ? ` · ${fmtDur(featured.durationSec)}` : ""}
                              </span>
                            </div>

                            <div className="mt-2 flex items-center gap-2">
                              <div className="flex shrink-0 items-center -space-x-2">
                                <TeamBadge team={featured.home} size="sm" />
                                <TeamBadge team={featured.away} size="sm" />
                              </div>
                              <p className="display text-[20px] font-black leading-[1.05] text-chalk sm:text-[24px]">
                                {featured.home.name} <span className="mx-0.5 font-semibold text-mist">v</span> {featured.away.name}
                              </p>
                            </div>

                            <p className="label mt-1.5 truncate text-chalk/70">
                              {[featured.competition, featured.round, fmtDate(featured.date)].filter(Boolean).join(" · ")}
                            </p>
                          </div>

                          <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-chalk text-black transition duration-300 group-hover:scale-105 group-hover:bg-white">
                            <Arrow />
                          </span>
                        </div>
                      </Link>
                    </motion.div>
                  )}

                  {/* Indexed matches */}
                  {matches && (
                    <div>
                      <div className="mb-2 flex items-baseline justify-between">
                        <h3 className="label text-chalk">Indexed matches</h3>
                        <span className="label tabular">
                          {indexed.length > 0 ? `${indexed.length} ready` : "Any YouTube highlight"}
                        </span>
                      </div>

                      {indexed.length > 0 ? (
                        <ul className="space-y-1.5">
                          {indexed.map((m, i) => (
                            <motion.li
                              key={m.id}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.35, ease: EASE, delay: 0.1 + i * 0.04 }}
                            >
                              <Link
                                href={m.href}
                                onClick={(e) => handleOpenMatch(e, m)}
                                className="group relative flex items-center gap-2.5 overflow-hidden rounded-xl border border-white/[.08] bg-white/[.025] px-3 py-2 transition duration-200 hover:border-white/20 hover:bg-white/[.055] sm:gap-3 sm:px-3.5"
                              >
                                <span
                                  aria-hidden
                                  className="pointer-events-none absolute inset-y-0 left-0 w-1"
                                  style={{
                                    background: `linear-gradient(180deg, ${m.home.color || "#75aadb"} 0%, ${m.away.color || "#5a78ff"} 100%)`,
                                  }}
                                />
                                <div className="flex shrink-0 items-center -space-x-2 pl-1">
                                  <TeamBadge team={m.home} size="sm" />
                                  <TeamBadge team={m.away} size="sm" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <p className="display line-clamp-2 text-[16px] font-extrabold leading-[1.1] text-chalk sm:text-[18px]">
                                      {m.home.name} <span className="mx-0.5 font-semibold text-dim">v</span> {m.away.name}
                                    </p>
                                    <span className="hidden shrink-0 rounded-full border border-white/10 bg-white/[.06] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-mist sm:inline-block">
                                      Indexed
                                    </span>
                                  </div>
                                  <p className="label mt-0.5 truncate">
                                    {[m.competition, m.round, fmtDate(m.date)].filter(Boolean).join(" · ")}
                                  </p>
                                </div>
                                <span className="label hidden shrink-0 tabular lg:block">
                                  {m.momentCount} moments{m.durationSec ? ` · ${fmtDur(m.durationSec)}` : ""}
                                </span>
                                <span className="hidden shrink-0 -translate-x-1 text-mist opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:text-chalk group-hover:opacity-100 sm:inline-flex">
                                  <Arrow />
                                </span>
                              </Link>
                            </motion.li>
                          ))}
                        </ul>
                      ) : (
                        <p className="rounded-xl border border-dashed border-white/10 px-3.5 py-3 text-xs text-mist">
                          Paste any public football highlight below — once indexed, it shows up here for everyone.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* bring your own */}
                <div className="mt-3 border-t border-white/10 pt-3">
                  <div className="mb-2 flex items-baseline justify-between gap-4">
                    <h3 className="label text-chalk">Index any match</h3>
                    <span className="label hidden sm:block">Paste any YouTube highlight</span>
                  </div>
                  <IndexBox autoFocus={focusUpload} onNavigate={() => setOpening({})} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </GateCard>
      )}
    </AnimatePresence>
    <AnimatePresence>
      {opening && <MatchLoader fullscreen {...opening} />}
    </AnimatePresence>
    </>
  );
}

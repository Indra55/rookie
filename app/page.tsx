"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { HT } from "@/components/Halftone";
import { IndexBox } from "@/components/IndexBox";
import { Setup } from "@/components/Setup";
import { Features } from "@/components/landing/Features";
import { Footer, StadiumCta } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { PenaltyGame } from "@/components/landing/PenaltyGame";
import { Sticker } from "@/components/landing/Sticker";
import { SwipeRow } from "@/components/landing/SwipeRow";
import { Ticker } from "@/components/landing/Ticker";
import { WatchModal } from "@/components/landing/WatchModal";
import { setPrefs, useProfile } from "@/lib/learn";
import { useSarvam } from "@/lib/voice";

const rise = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-80px" }, transition: { duration: 0.6 } };


export default function Landing() {
  const { prefs } = useProfile();
  const indic = useSarvam();
  const [watchMenu, setWatchMenu] = useState<{ open: boolean; focusUpload: boolean }>({ open: false, focusUpload: false });

  const openWatchMenu = (focusUpload = false) => setWatchMenu({ open: true, focusUpload });
  const closeWatchMenu = () => setWatchMenu((s) => ({ ...s, open: false }));

  return (
    <div className="overflow-x-clip">
      <Nav onWatchNow={() => openWatchMenu(false)} />

      <Hero onStartWatching={() => openWatchMenu(false)} />

      <Ticker />

      {/* ---------- THE PROBLEM ---------- */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24 lg:py-32">
        <div className="flex items-end justify-between gap-6">
          <motion.div {...rise} className="max-w-3xl">
            <p className="label text-heat">Sound familiar?</p>
            <h2 className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-7xl">The whole room knows something you don&apos;t.</h2>
          </motion.div>
          <Sticker
            src="/stickers/siuuu.png"
            size={96}
            rotate={-8}
            delay={0.15}
            className="hidden shrink-0 md:block"
          />
        </div>
        <div className="mt-10 sm:mt-12">
          <SwipeRow label="Moments that lose new fans" className="md:grid-cols-3 md:gap-4">
            {[
              { q: "Everyone jumps up. You jump up a second later.", a: "You can tell something big happened. You just have no idea what.", big: "?!" },
              { q: "Wait… why doesn't that goal count?", a: "Offside, VAR, handball. The rules always turn up exactly when you're lost.", big: "VAR" },
              { q: "“Great xG from the half-space there.”", a: "The commentators are talking to people who already know the game. Not to you.", big: "xG" },
            ].map((c, i) => (
              <motion.figure key={c.q} {...rise} viewport={{ once: true, amount: 0 }} transition={{ duration: 0.6, delay: i * 0.1 }}
                className="relative overflow-hidden rounded-2xl border hair bg-turf p-7">
                <span className="display pointer-events-none absolute -bottom-6 -right-2 text-[140px] font-black leading-none outline-text">{c.big}</span>
                <blockquote className="display relative text-3xl font-extrabold leading-[1.02]">{c.q}</blockquote>
                <figcaption className="serif relative mt-4 text-[16px] leading-snug text-mist">{c.a}</figcaption>
              </motion.figure>
            ))}
          </SwipeRow>
        </div>
        <motion.p {...rise} className="serif mx-auto mt-12 max-w-[34ch] text-center text-[28px] sm:mt-16 sm:text-3xl leading-tight sm:text-4xl">
          Rookie is the friend who leans over and tells you. <span className="text-mist">And gets quieter as you catch on.</span>
        </motion.p>
      </section>

      {/* ---------- HOW IT WORKS ---------- */}
      <HowItWorks />

      {/* ---------- FEATURES ---------- */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8 sm:py-24 lg:py-32">
        <motion.div {...rise} className="mb-10 flex flex-wrap items-end justify-between gap-4 sm:mb-12 sm:gap-6">
          <div>
            <p className="label">What you get</p>
            <h2 className="display mt-3 max-w-[18ch] text-5xl font-black uppercase leading-[.9] sm:text-7xl">Your own pundit, on your side.</h2>
          </div>
          <p className="serif max-w-[40ch] text-lg leading-snug text-mist">Everything on screen is worked out from real match data. The AI only puts it into friendly words.</p>
        </motion.div>
        <Features />
      </section>

      {/* ---------- MINI GAME (halfway down) ---------- */}
      <section id="play" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24 lg:py-28">
        <PenaltyGame />
      </section>

      {/* ---------- THE FINAL ---------- */}
      <section id="final" className="relative scroll-mt-20 overflow-hidden py-16 sm:py-24">
        <div className="dot-field dot-fade absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <motion.div {...rise} className="mb-10 text-center">
            <p className="label text-arg">Your first match</p>
            <h2 className="display mx-auto mt-3 max-w-[16ch] text-5xl font-black uppercase leading-[.9] sm:text-7xl">Start with the greatest final ever played.</h2>
          </motion.div>
          <div className="relative">
            <Sticker
              src="/stickers/brazuca.png"
              size={70}
              rotate={11}
              delay={0.2}
              className="pointer-events-auto absolute -right-4 -top-7 z-10 hidden sm:block"
            />
            <motion.div {...rise} className="ticket grid overflow-hidden rounded-3xl border hair bg-turf lg:grid-cols-[64fr_36fr]">
              <FinalTicket />
              <div className="relative border-t hair p-6 sm:p-7 lg:border-l lg:border-t-0 lg:border-transparent">
                <div className="perf absolute inset-y-6 -left-px hidden w-1 lg:block" aria-hidden />
                <p className="label text-chalk">Your seat</p>
                <p className="serif mt-1 text-[15px] text-mist">Two quick choices so Rookie talks at your level. You can change them during the match.</p>
                <div className="mt-5"><Setup prefs={{ ...prefs, team: "NEU" }} onChange={(p) => setPrefs(p)} compact /></div>
                <Link href="/watch" onClick={() => setPrefs({})}
                  className="mt-6 flex h-14 w-full items-center justify-center gap-3 rounded-full bg-chalk text-lg font-bold text-black transition hover:bg-white">
                  <Play /> Start the final
                </Link>
                <p className="mt-3 text-center text-xs text-mist">No sign up. Your choices stay on this device.</p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ---------- ANY MATCH ---------- */}
      <section id="any" className="scroll-mt-20 border-y hair bg-turf">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:gap-12 sm:px-8 sm:py-24 lg:grid-cols-2">
          <motion.div {...rise}>
            <p className="label text-heat">Bring your own match</p>
            <h2 className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-6xl">Watched a different game? Bring it along.</h2>
            <p className="serif mt-5 max-w-[46ch] text-lg leading-snug text-chalk/85">
              Your league, your club, last night&apos;s derby. If its highlights are on YouTube, Rookie can explain them.
            </p>
            <ol className="mt-8 space-y-5">
              {[
                ["Paste the link", "Any public football highlight on YouTube, up to 15 minutes long."],
                ["Rookie watches it once", "It works out which match it is and spots every goal, card and chance. Takes about a minute."],
                ["Watch with Rookie", "Every moment is lined up with the video, ready to explain as it plays."],
              ].map(([t, b], i) => (
                <li key={t} className="flex gap-4">
                  <span className="display grid size-9 shrink-0 place-items-center rounded-full bg-heat text-lg font-black text-black">{i + 1}</span>
                  <div><p className="display text-xl font-bold leading-tight">{t}</p><p className="serif text-[15px] text-mist">{b}</p></div>
                </li>
              ))}
            </ol>
          </motion.div>
          <motion.div {...rise} className="relative self-center rounded-3xl border border-heat/35 bg-black p-6 shadow-[0_24px_60px_-24px_rgba(255,107,61,0.28)] sm:p-8">
            <Sticker
              src="/stickers/jabulani.png"
              size={66}
              rotate={-10}
              delay={0.2}
              className="pointer-events-auto absolute -right-4 -top-7 hidden sm:block"
            />
            <div className="mb-5 flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-[#ff0033] text-white"><Play /></span>
              <div><p className="display text-2xl font-extrabold leading-none">Paste a YouTube highlight</p><p className="label mt-1">Official league or broadcaster channels work best</p></div>
            </div>
            <IndexBox />
          </motion.div>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="mx-auto grid max-w-7xl scroll-mt-20 gap-8 px-5 py-16 sm:gap-12 sm:px-8 sm:py-24 lg:grid-cols-[1fr_1.4fr] lg:py-32">
        <motion.div {...rise}>
          <p className="label">Questions</p>
          <h2 className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-7xl">Before you kick off.</h2>
        </motion.div>
        <div className="divide-y divide-white/10 border-y hair">
          <Faq q="Do I need to know anything about football?">
            Nothing at all. Choose “Never watched” and Rookie explains everything from what a goal is. If you already know a bit, pick a higher level and it skips the obvious.
          </Faq>
          <Faq q="Will it spoil the match?">
            No. Rookie only talks about what has already happened in the video. Ask it anything and it still won&apos;t tell you what comes next.
          </Faq>
          <Faq q="Do I need an account?">
            No. Your level, your language and the rules you&apos;ve learned are saved in this browser, on this device. Nothing to sign up for.
          </Faq>
          <Faq q="Which languages does it speak?">
            {indic
              ? "English and Hinglish, plus Hindi, Bengali, Tamil, Telugu, Marathi, Kannada, Malayalam, Gujarati, Punjabi and Odia in their own script. It can read the big moments out loud, and you can ask questions with your voice."
              : "Plain English, or Hinglish the way friends actually talk. It can read the big moments out loud as they happen."}
          </Faq>
          <Faq q="How does “Bring your own match” work?">
            Paste a YouTube link to a football highlight. Rookie&apos;s AI watches it once, works out which match it is, and finds every goal, card and big chance in the video. That takes about a minute. After that it plays just like the final, and anyone can watch it.
          </Faq>
          <Faq q="Where do the facts come from?">
            Scores, minutes, players and positions come from match data (StatsBomb&apos;s open data for the 2022 final). The AI only rewrites those facts into friendly sentences, and any line with a number that isn&apos;t in the data is thrown away.
          </Faq>
        </div>
      </section>

      {/* ---------- FINAL CTA ---------- */}
      <StadiumCta onWatchNow={() => openWatchMenu(false)} onBringMatch={() => openWatchMenu(true)} />

      <Footer onWatchNow={() => openWatchMenu(false)} />

      <WatchModal open={watchMenu.open} focusUpload={watchMenu.focusUpload} onClose={closeWatchMenu} />
    </div>
  );
}

/* ---------- pieces ---------- */

/** A floating pill that stays at the top. It firms up once you start scrolling. */
function Nav({ onWatchNow }: { onWatchNow: () => void }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const links = [["How it works", "#how"], ["Features", "#features"], ["Play", "#play"], ["The final", "#final"], ["Any match", "#any"], ["FAQ", "#faq"]];
  return (
    <header className="pointer-events-none sticky top-0 z-50 px-3 pt-3">
      <nav className={`pointer-events-auto mx-auto flex h-14 w-full max-w-4xl items-center gap-1 rounded-full border pl-4 pr-1.5 backdrop-blur-xl transition-[background-color,border-color,box-shadow] duration-300 ${
        scrolled || open ? "border-white/15 bg-black/80 shadow-[0_12px_40px_-12px_#000]" : "border-white/10 bg-white/[.04]"}`}>
        <Logo />
        <ul className="mx-auto hidden items-center md:flex">
          {links.map(([t, h]) => <li key={h}><a href={h} className="rounded-full px-3 py-2 text-sm text-mist transition hover:bg-white/[.08] hover:text-chalk">{t}</a></li>)}
        </ul>
        <button
          type="button"
          onClick={() => { setOpen(false); onWatchNow(); }}
          className="ml-auto inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-chalk px-4 text-sm font-bold sm:px-5 text-black transition hover:bg-white md:ml-0"
        >
          <Play small /> Watch now
        </button>
        <button onClick={() => setOpen((o) => !o)} className="ml-1 grid size-11 place-items-center rounded-full hover:bg-white/[.08] md:hidden" aria-label="Menu" aria-expanded={open}>
          <span className="space-y-1.5"><i className={`block h-0.5 w-5 bg-chalk transition ${open ? "translate-y-1 rotate-45" : ""}`} /><i className={`block h-0.5 w-5 bg-chalk transition ${open ? "-translate-y-1 -rotate-45" : ""}`} /></span>
        </button>
      </nav>
      {open && (
        <motion.ul initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          className="pointer-events-auto mx-auto mt-2 max-w-4xl rounded-3xl border border-white/15 bg-black/90 p-2 backdrop-blur-xl md:hidden">
          {links.map(([t, h]) => <li key={h}><a href={h} onClick={() => setOpen(false)} className="block rounded-2xl px-4 py-3 text-lg hover:bg-white/[.06]">{t}</a></li>)}
        </motion.ul>
      )}
    </header>
  );
}

function Logo({ big = false }: { big?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="Rookie home">
      <Ball size={big ? 34 : 24} />
      <span className={`display font-black uppercase tracking-tight ${big ? "text-4xl" : "text-2xl"}`}>Rookie</span>
    </Link>
  );
}

function Ball({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="11" fill="#f1efe9" />
      <path d="M12 7.2l4.2 3-1.6 5h-5.2l-1.6-5z" fill="#000" />
      <path d="M12 7.2V2M16.2 10.2l4.6-1.8M14.6 15.2l2.8 4.2M9.4 15.2l-2.8 4.2M7.8 10.2L3.2 8.4" stroke="#000" strokeWidth="1.3" />
    </svg>
  );
}

/** Straight from the match data, all before the hour mark, so nothing is given away. */
const FIRST_HOUR = [["3'", "Offside"], ["8'", "Big chances"], ["21'", "Penalty"], ["23'", "Goal"], ["49'", "Save"], ["52'", "Yellow card"]];

function FinalTicket() {
  const [reveal, setReveal] = useState(false);
  return (
    <div className="relative flex flex-col overflow-hidden p-6 sm:p-10">
      <HT cell={10} blur={30} tint="linear-gradient(90deg, #75aadb 0%, #f1efe9 50%, #5a78ff 100%)" className="absolute inset-x-0 top-0 h-72 opacity-30">
        <i className="spot" style={{ left: "6%", top: "10%", width: "34%" }} />
        <i className="spot" style={{ left: "94%", top: "10%", width: "34%" }} />
      </HT>
      <div className="relative">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="label text-chalk">World Cup 2022 · Final</span>
          <span className="label">Lusail Stadium, Qatar</span>
          <span className="label">18 Dec 2022</span>
        </div>
        <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <Team name="Argentina" code="ARG" color="bg-arg" stripe />
          <button onClick={() => setReveal((r) => !r)} className="group text-center" aria-label={reveal ? "Hide the result" : "Reveal the result"}>
            <span className={`display block text-6xl font-black tabular transition sm:text-8xl ${reveal ? "" : "blur-md select-none"}`}>3–3</span>
            <span className={`label mt-1 block ${reveal ? "text-chalk" : ""}`}>{reveal ? "Argentina win 4–2 on penalties" : "Tap to reveal the result"}</span>
          </button>
          <Team name="France" code="FRA" color="bg-fra" right />
        </div>
        <p className="serif mt-8 max-w-[52ch] text-lg leading-snug text-chalk/85">
          Goals, cards, VAR, offsides, penalties: almost every rule in football turns up in this one match. That&apos;s what makes it the perfect first one.
          Full match data means every Rookie feature works.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {["Moment cards", "Explain it", "Fantasy points", "Player cards", "Call it"].map((t) => (
            <span key={t} className="rounded-full border border-white/15 bg-black/40 px-3 py-1 text-sm">{t}</span>
          ))}
        </div>
      </div>
      <div className="relative mt-10 border-t border-dashed border-white/15 pt-6 lg:mt-auto">
        <p className="label text-chalk">Rules you&apos;ll meet in the first hour</p>
        <ol className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {FIRST_HOUR.map(([min, rule]) => (
            <li key={rule} className="flex items-baseline gap-3">
              <span className="label w-7 shrink-0 text-heat">{min}</span>
              <span className="display text-xl font-bold leading-none">{rule}</span>
            </li>
          ))}
        </ol>
        <p className="label mt-5">…and a few more after that. We won&apos;t say which.</p>
      </div>
    </div>
  );
}

function Team({ name, code, color, right = false, stripe = false }: { name: string; code: string; color: string; right?: boolean; stripe?: boolean }) {
  return (
    <div className={`flex flex-col gap-3 ${right ? "items-end text-right" : "items-start"}`}>
      <span className={`relative block h-14 w-12 overflow-hidden rounded-b-2xl rounded-t-md ${color}`} aria-hidden>
        {stripe && <i className="absolute inset-y-0 left-1/2 w-3 -translate-x-1/2 bg-chalk" />}
      </span>
      <div>
        <p className="display text-3xl font-black uppercase leading-none sm:text-4xl">{code}</p>
        <p className="label">{name}</p>
      </div>
    </div>
  );
}

function Faq({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group py-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
        <span className="display text-xl font-bold leading-tight sm:text-2xl">{q}</span>
        <span className="grid size-9 shrink-0 place-items-center rounded-full border hair text-xl transition-transform group-open:rotate-45">+</span>
      </summary>
      <p className="serif mt-3 max-w-[60ch] text-[17px] leading-snug text-mist">{children}</p>
    </details>
  );
}

const Play = ({ small = false }: { small?: boolean }) => (
  <svg width={small ? 10 : 14} height={small ? 10 : 14} viewBox="0 0 14 14" aria-hidden><path d="M3 1.5v11l9.5-5.5z" fill="currentColor" /></svg>
);

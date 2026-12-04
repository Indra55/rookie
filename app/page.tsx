"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { HT } from "@/components/Halftone";
import { IndexBox } from "@/components/IndexBox";
import { Setup } from "@/components/Setup";
import { Features } from "@/components/landing/Features";
import { Hero } from "@/components/landing/Hero";
import { setPrefs, useProfile } from "@/lib/learn";
import { useSarvam } from "@/lib/voice";

const rise = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-80px" }, transition: { duration: 0.6 } };

const JARGON = ["Offside", "VAR", "Extra time", "Penalty shootout", "xG", "Added time", "Handball", "Advantage", "Red card", "Free kick", "Big chance", "Yellow card"];

export default function Landing() {
  const { prefs } = useProfile();
  const indic = useSarvam();

  return (
    <div className="overflow-x-clip">
      <Nav />

      <Hero />

      {/* ---------- TICKER ---------- */}
      <section aria-label="Words Rookie explains" className="marquee-wrap relative border-y hair bg-chalk py-4 text-black">
        <div className="marquee" style={{ ["--speed" as string]: "45s" }}>
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0 items-center" aria-hidden={k === 1}>
              {JARGON.map((w) => (
                <span key={w} className="display flex items-center gap-6 px-6 text-3xl font-black uppercase sm:text-4xl">
                  {w}?<i className="block size-2.5 rounded-full bg-black" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* ---------- THE PROBLEM ---------- */}
      <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:py-32">
        <motion.div {...rise} className="max-w-3xl">
          <p className="label">Sound familiar?</p>
          <h2 className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-7xl">The whole room knows something you don't.</h2>
        </motion.div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {[
            { q: "Everyone jumps up. You jump up a second later.", a: "You can tell something big happened. You just have no idea what.", big: "?!" },
            { q: "Wait… why doesn't that goal count?", a: "Offside, VAR, handball. The rules always turn up exactly when you're lost.", big: "VAR" },
            { q: "“Great xG from the half-space there.”", a: "The commentators are talking to people who already know the game. Not to you.", big: "xG" },
          ].map((c, i) => (
            <motion.figure key={c.q} {...rise} transition={{ duration: 0.6, delay: i * 0.1 }}
              className="relative overflow-hidden rounded-2xl border hair bg-turf p-7">
              <span className="display pointer-events-none absolute -bottom-6 -right-2 text-[140px] font-black leading-none outline-text">{c.big}</span>
              <blockquote className="display relative text-3xl font-extrabold leading-[1.02]">{c.q}</blockquote>
              <figcaption className="serif relative mt-4 text-[16px] leading-snug text-mist">{c.a}</figcaption>
            </motion.figure>
          ))}
        </div>
        <motion.p {...rise} className="serif mx-auto mt-16 max-w-[34ch] text-center text-3xl leading-tight sm:text-4xl">
          Rookie is the friend who leans over and tells you. <span className="text-mist">And gets quieter as you catch on.</span>
        </motion.p>
      </section>

      {/* ---------- HOW IT WORKS ---------- */}
      <section id="how" className="relative scroll-mt-20 border-y hair bg-turf">
        <div className="mown absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-5 py-24 sm:px-8">
          <motion.div {...rise}>
            <p className="label">How it works</p>
            <h2 className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-7xl">Three steps to kick-off.</h2>
          </motion.div>
          <ol className="relative mt-14 grid gap-10 md:grid-cols-3 md:gap-6">
            <div className="absolute left-0 right-0 top-[52px] hidden border-t-2 border-dashed border-white/15 md:block" aria-hidden />
            {[
              { n: "1", t: "Pick a match", b: "Start with the 2022 World Cup final, or paste any football highlight from YouTube." },
              { n: "2", t: "Tell Rookie about you", b: "Never watched, know the basics, or a regular? And which language do you want it in?" },
              { n: "3", t: "Press play", b: "As the video hits each goal, card or chance, Rookie explains it. Tap any moment to go deeper." },
            ].map((s, i) => (
              <motion.li key={s.n} {...rise} transition={{ duration: 0.6, delay: i * 0.12 }} className="relative">
                <span className="display relative grid size-[104px] place-items-center rounded-full border-2 border-chalk bg-black text-6xl font-black">
                  {s.n}
                </span>
                <h3 className="display mt-6 text-3xl font-extrabold leading-none">{s.t}</h3>
                <p className="serif mt-2 max-w-[34ch] text-[16px] leading-snug text-mist">{s.b}</p>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- FEATURES ---------- */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-24 sm:px-8 lg:py-32">
        <motion.div {...rise} className="mb-12 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="label">What you get</p>
            <h2 className="display mt-3 max-w-[18ch] text-5xl font-black uppercase leading-[.9] sm:text-7xl">Your own pundit, on your side.</h2>
          </div>
          <p className="serif max-w-[40ch] text-lg leading-snug text-mist">Everything on screen is worked out from real match data. The AI only puts it into friendly words.</p>
        </motion.div>
        <Features />
      </section>

      {/* ---------- THE FINAL ---------- */}
      <section id="final" className="relative scroll-mt-20 overflow-hidden py-24">
        <div className="dot-field dot-fade absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <motion.div {...rise} className="mb-10 text-center">
            <p className="label">Your first match</p>
            <h2 className="display mx-auto mt-3 max-w-[16ch] text-5xl font-black uppercase leading-[.9] sm:text-7xl">Start with the greatest final ever played.</h2>
          </motion.div>
          <motion.div {...rise} className="ticket grid overflow-hidden rounded-3xl border hair bg-turf lg:grid-cols-[64fr_36fr]">
            <FinalTicket />
            <div className="relative border-t hair p-7 lg:border-l lg:border-t-0 lg:border-transparent">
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
      </section>

      {/* ---------- ANY MATCH ---------- */}
      <section id="any" className="scroll-mt-20 border-y hair bg-turf">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2">
          <motion.div {...rise}>
            <p className="label">Bring your own match</p>
            <h2 className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-6xl">Watched a different game? Bring it along.</h2>
            <p className="serif mt-5 max-w-[46ch] text-lg leading-snug text-chalk/85">
              Your league, your club, last night's derby. If its highlights are on YouTube, Rookie can explain them.
            </p>
            <ol className="mt-8 space-y-5">
              {[
                ["Paste the link", "Any public football highlight on YouTube, up to 15 minutes long."],
                ["Rookie watches it once", "It works out which match it is and spots every goal, card and chance. Takes about a minute."],
                ["Watch with Rookie", "Every moment is lined up with the video, ready to explain as it plays."],
              ].map(([t, b], i) => (
                <li key={t} className="flex gap-4">
                  <span className="display grid size-9 shrink-0 place-items-center rounded-full bg-chalk text-lg font-black text-black">{i + 1}</span>
                  <div><p className="display text-xl font-bold leading-tight">{t}</p><p className="serif text-[15px] text-mist">{b}</p></div>
                </li>
              ))}
            </ol>
          </motion.div>
          <motion.div {...rise} className="self-center rounded-3xl border hair bg-black p-6 sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-[#ff0033] text-white"><Play /></span>
              <div><p className="display text-2xl font-extrabold leading-none">Paste a YouTube highlight</p><p className="label mt-1">Official league or broadcaster channels work best</p></div>
            </div>
            <IndexBox />
          </motion.div>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="mx-auto grid max-w-7xl scroll-mt-20 gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.4fr] lg:py-32">
        <motion.div {...rise}>
          <p className="label">Questions</p>
          <h2 className="display mt-3 text-5xl font-black uppercase leading-[.9] sm:text-7xl">Before you kick off.</h2>
        </motion.div>
        <div className="divide-y divide-white/10 border-y hair">
          <Faq q="Do I need to know anything about football?">
            Nothing at all. Choose “Never watched” and Rookie explains everything from what a goal is. If you already know a bit, pick a higher level and it skips the obvious.
          </Faq>
          <Faq q="Will it spoil the match?">
            No. Rookie only talks about what has already happened in the video. Ask it anything and it still won't tell you what comes next.
          </Faq>
          <Faq q="Do I need an account?">
            No. Your level, your language and the rules you've learned are saved in this browser, on this device. Nothing to sign up for.
          </Faq>
          <Faq q="Which languages does it speak?">
            {indic
              ? "English and Hinglish, plus Hindi, Bengali, Tamil, Telugu, Marathi, Kannada, Malayalam, Gujarati, Punjabi and Odia in their own script. It can read the big moments out loud, and you can ask questions with your voice."
              : "Plain English, or Hinglish the way friends actually talk. It can read the big moments out loud as they happen."}
          </Faq>
          <Faq q="How does “Bring your own match” work?">
            Paste a YouTube link to a football highlight. Rookie's AI watches it once, works out which match it is, and finds every goal, card and big chance in the video. That takes about a minute. After that it plays just like the final, and anyone can watch it.
          </Faq>
          <Faq q="Where do the facts come from?">
            Scores, minutes, players and positions come from match data (StatsBomb's open data for the 2022 final). The AI only rewrites those facts into friendly sentences, and any line with a number that isn't in the data is thrown away.
          </Faq>
        </div>
      </section>

      {/* ---------- FINAL CTA ---------- */}
      <section className="relative overflow-hidden border-t hair">
        <HT cell={13} blur={36} tint="linear-gradient(90deg, #75aadb, #f1efe9 50%, #ff6b3d)" className="absolute inset-0 opacity-40" >
          <i className="spot" style={{ left: "50%", top: "120%", width: "90%" }} />
        </HT>
        <motion.div {...rise} className="relative mx-auto max-w-7xl px-5 py-28 text-center sm:px-8">
          <p className="label text-chalk/80">The stadium is waiting</p>
          <h2 className="display mx-auto mt-4 max-w-[12ch] text-6xl font-black uppercase leading-[.86] sm:text-8xl">Kick-off is whenever you are.</h2>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/watch" onClick={() => setPrefs({})}
              className="inline-flex h-14 items-center gap-3 rounded-full bg-chalk px-8 text-lg font-bold text-black transition hover:scale-[1.03] hover:bg-white">
              <Play /> Watch the final
            </Link>
            <a href="#any" className="inline-flex h-14 items-center rounded-full border border-white/30 bg-black/50 px-7 text-base font-semibold backdrop-blur transition hover:border-white/60">Bring your own match</a>
          </div>
        </motion.div>
      </section>

      <Footer />
    </div>
  );
}

/* ---------- pieces ---------- */

function Nav() {
  const [open, setOpen] = useState(false);
  const links = [["How it works", "#how"], ["Features", "#features"], ["The final", "#final"], ["Any match", "#any"], ["FAQ", "#faq"]];
  return (
    <header className="sticky top-0 z-50 border-b hair bg-black/75 backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 sm:px-8">
        <Logo />
        <ul className="ml-6 hidden gap-6 md:flex">
          {links.map(([t, h]) => <li key={h}><a href={h} className="text-sm text-mist transition hover:text-chalk">{t}</a></li>)}
        </ul>
        <Link href="/watch" onClick={() => setPrefs({})} className="ml-auto hidden h-10 items-center gap-2 rounded-full bg-chalk px-5 text-sm font-bold text-black transition hover:bg-white sm:inline-flex">
          <Play small /> Watch now
        </Link>
        <button onClick={() => setOpen((o) => !o)} className="ml-auto grid size-10 place-items-center rounded-full border hair md:hidden sm:ml-0" aria-label="Menu" aria-expanded={open}>
          <span className="space-y-1.5"><i className={`block h-0.5 w-5 bg-chalk transition ${open ? "translate-y-1 rotate-45" : ""}`} /><i className={`block h-0.5 w-5 bg-chalk transition ${open ? "-translate-y-1 -rotate-45" : ""}`} /></span>
        </button>
      </nav>
      {open && (
        <ul className="border-t hair px-5 py-3 md:hidden">
          {links.map(([t, h]) => <li key={h}><a href={h} onClick={() => setOpen(false)} className="block py-2.5 text-lg">{t}</a></li>)}
        </ul>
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
    <div className="relative flex flex-col overflow-hidden p-7 sm:p-10">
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
          Goals, cards, VAR, offsides, penalties: almost every rule in football turns up in this one match. That's what makes it the perfect first one.
          Full match data means every Rookie feature works.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {["Moment cards", "Explain it", "Fantasy points", "Player cards", "Call it"].map((t) => (
            <span key={t} className="rounded-full border border-white/15 bg-black/40 px-3 py-1 text-sm">{t}</span>
          ))}
        </div>
      </div>
      <div className="relative mt-10 border-t border-dashed border-white/15 pt-6 lg:mt-auto">
        <p className="label text-chalk">Rules you'll meet in the first hour</p>
        <ol className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {FIRST_HOUR.map(([min, rule]) => (
            <li key={rule} className="flex items-baseline gap-3">
              <span className="label w-7 shrink-0 text-heat">{min}</span>
              <span className="display text-xl font-bold leading-none">{rule}</span>
            </li>
          ))}
        </ol>
        <p className="label mt-5">…and a few more after that. We won't say which.</p>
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
        <span className="display text-2xl font-bold leading-tight">{q}</span>
        <span className="grid size-9 shrink-0 place-items-center rounded-full border hair text-xl transition-transform group-open:rotate-45">+</span>
      </summary>
      <p className="serif mt-3 max-w-[60ch] text-[17px] leading-snug text-mist">{children}</p>
    </details>
  );
}

function Footer() {
  return (
    <footer className="relative overflow-hidden border-t hair bg-black">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 pb-10 pt-16 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo big />
          <p className="serif mt-4 max-w-[34ch] text-[16px] leading-snug text-mist">Football, explained as it happens. Made for anyone watching with fans and wondering what's going on.</p>
        </div>
        <FooterCol title="Watch" links={[["The 2022 final", "/watch"], ["Bring your own match", "#any"], ["How it works", "#how"]]} />
        <FooterCol title="Learn" links={[["What you get", "#features"], ["Questions", "#faq"], ["Your first match", "#final"]]} />
        <div>
          <p className="label text-chalk">Data from</p>
          <ul className="mt-4 space-y-2 text-sm text-mist">
            <li><a className="hover:text-chalk" href="https://github.com/statsbomb/open-data" target="_blank" rel="noreferrer">StatsBomb Open Data</a></li>
            <li><a className="hover:text-chalk" href="https://github.com/dcaribou/transfermarkt-datasets" target="_blank" rel="noreferrer">Transfermarkt datasets</a></li>
            <li>Player photos: API-Football</li>
          </ul>
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 border-t hair px-5 py-6 text-xs text-mist sm:px-8">
        <span>© {new Date().getFullYear()} Rookie</span>
        <span>An independent fan project, not affiliated with any league, club or federation.</span>
        <span className="ml-auto">Your choices stay on this device.</span>
      </div>
      <p className="display pointer-events-none select-none whitespace-nowrap text-center text-[26vw] font-black uppercase leading-[.75] outline-text" aria-hidden>Rookie</p>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: string[][] }) {
  return (
    <div>
      <p className="label text-chalk">{title}</p>
      <ul className="mt-4 space-y-2">
        {links.map(([t, h]) => (
          <li key={t}>{h.startsWith("/") ? <Link href={h} className="text-sm text-mist hover:text-chalk">{t}</Link> : <a href={h} className="text-sm text-mist hover:text-chalk">{t}</a>}</li>
        ))}
      </ul>
    </div>
  );
}

const Play = ({ small = false }: { small?: boolean }) => (
  <svg width={small ? 10 : 14} height={small ? 10 : 14} viewBox="0 0 14 14" aria-hidden><path d="M3 1.5v11l9.5-5.5z" fill="currentColor" /></svg>
);

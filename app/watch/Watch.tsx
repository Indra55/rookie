"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CONCEPT_IDS, type ConceptId } from "@/config/concepts";
import { AskPanel } from "@/components/AskPanel";
import { BetweenCuts } from "@/components/BetweenCuts";
import { CallIt, isRight, callOptions } from "@/components/CallIt";
import { FanDex } from "@/components/FanDex";
import { FantasyBoard } from "@/components/FantasyLens";
import { MomentCard } from "@/components/MomentCard";
import { MomentumBar } from "@/components/MomentumBar";
import { Player, type PlayerHandle } from "@/components/Player";
import { PlayerCard } from "@/components/PlayerCard";
import { RecapCard } from "@/components/RecapCard";
import { RoomMeter } from "@/components/RoomMeter";
import { Setup } from "@/components/Setup";
import { StakesPanel } from "@/components/StakesPanel";
import { TeamShape } from "@/components/TeamShape";
import { Telestrator } from "@/components/Telestrator";
import { TensionLine } from "@/components/TensionLine";
import { TrackerPitch } from "@/components/TrackerPitch";
import { clockLabel, periodName, videoToMatch } from "@/lib/clock";
import type { MatchBundle } from "@/lib/bundle";
import { teamStyle } from "@/lib/colors";
import { MatchProvider, useMatch } from "@/lib/useMatch";
import { buildFeed, HighlightSource } from "@/lib/feed";
import { learn, prefsFor, recordCall, setMuted, setPrefs, useProfile } from "@/lib/learn";
import { depthFor, explainable, type Depth } from "@/lib/moments";
import { moodAt } from "@/lib/mood";
import { stateAt } from "@/lib/state";
import { stopSpeech } from "@/lib/speech";
import type { Moment } from "@/lib/types";

type Tab = "feed" | "ask" | "dex" | "fantasy";

/** One watch page for every match: the featured final and anything indexed from YouTube. */
export default function Watch({ bundle }: { bundle: MatchBundle }) {
  return (
    <MatchProvider bundle={bundle}>
      <div style={teamStyle(bundle.match)}><WatchMatch /></div>
    </MatchProvider>
  );
}

function WatchMatch() {
  const mx = useMatch();
  const profile = useProfile();
  const { known, calls, muted } = profile;
  const prefs = useMemo(() => prefsFor(profile, mx.id), [profile, mx.id]);
  const choose = useCallback((p: Parameters<typeof setPrefs>[0]) => setPrefs(p, mx.id), [mx.id]);
  const MOMENTS = mx.moments;
  const player = useRef<PlayerHandle>(null);
  const [videoT, setVideoT] = useState(0);
  const [mode, setMode] = useState<"local" | "youtube" | "tracker">("youtube");
  const [explaining, setExplaining] = useState<Moment | null>(null);
  const [calling, setCalling] = useState<Moment | null>(null);
  const [who, setWho] = useState<number | null>(null);
  const [dexOpen, setDexOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [recap, setRecap] = useState(false);
  const [tab, setTab] = useState<Tab>("feed");
  const [openGap, setOpenGap] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [learnedNow, setLearnedNow] = useState<ConceptId[]>([]);
  const wasPlaying = useRef(false);
  const depths = useRef(new Map<string, Depth>());
  const called = useRef(new Set<string>());
  const recapShown = useRef(false);
  const lastT = useRef(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The only thing that knows the data comes from a highlight.
  const source = useMemo(() => new HighlightSource(mx, () => player.current?.time() ?? 0), [mx]);

  useEffect(() => source.subscribe((m) => {
    const t = source.now().videoT;
    setVideoT((v) => (Math.abs(v - t) > 0.12 ? t : v));
    const prev = lastT.current;
    lastT.current = t;
    if (m && (m.type === "goal" || m.card === "red" || (m.type === "penalty_kick" && m.outcome === "Goal"))) navigator.vibrate?.([60, 40, 120]);
    // Call it: pause just before the reveal, only on natural playback
    const natural = t > prev && t - prev < 3;
    if (natural) {
      const c = MOMENTS.find((x) => x.callable && x.callAt != null && x.callAt > prev && x.callAt <= t && !called.current.has(x.id));
      if (c) { called.current.add(c.id); player.current?.pause(); setCalling(c); }
    }
    if (t >= mx.info.recapAt && !recapShown.current) { recapShown.current = true; setTimeout(() => setRecap(true), 2500); }
  }), [source, mx, MOMENTS]);

  const now = useMemo(() => videoToMatch(mx, videoT), [mx, videoT]);
  const state = useMemo(() => stateAt(mx, now), [mx, now]);
  const mood = useMemo(() => moodAt(mx, state, prefs.team), [mx, state, prefs.team]);
  const feed = useMemo(() => buildFeed(mx, videoT).reverse(), [mx, videoT]);
  const knownIds = useMemo(() => CONCEPT_IDS.filter((c) => known[c]), [known]);
  const counts = useMemo(() => Object.fromEntries(Object.entries(known).map(([k, v]) => [k, v!.count])) as Partial<Record<ConceptId, number>>, [known]);

  // A card keeps the depth it was first shown at, so seeking never rewrites what you read.
  const depthOf = (m: Moment) => {
    let d = depths.current.get(m.id);
    if (!d) { d = depthFor(prefs.level, counts[m.concept] ?? 0); depths.current.set(m.id, d); }
    return d;
  };
  useEffect(() => { depths.current.clear(); }, [prefs.level]);

  const flash = (t: string) => { setToast(t); setTimeout(() => setToast((x) => (x === t ? null : x)), 2600); };
  const onLearned = useCallback((c: ConceptId) => {
    if (learn(c, now.matchT)) { setLearnedNow((l) => [...l, c]); }
  }, [now.matchT]);
  const gotIt = (c: ConceptId) => { onLearned(c); flash(prefs.lang === "hi" ? "Fan Dex mein add ho gaya" : "Added to your Fan Dex"); };

  const openExplain = useCallback((m: Moment) => {
    wasPlaying.current = !(player.current?.paused() ?? true);
    player.current?.pause();
    setExplaining(m);
  }, []);
  const closeExplain = useCallback(() => {
    stopSpeech();
    setExplaining(null);
    if (wasPlaying.current) player.current?.play();
  }, []);

  const pickCall = useCallback((pick: string | null) => {
    const c = calling;
    if (c && pick) recordCall({ bundleId: mx.id, momentId: c.id, pick: callOptions(c, prefs.lang).find((o) => o.id === pick)?.label ?? pick, right: isRight(c, pick) });
    setCalling(null);
    player.current?.play();
  }, [calling, prefs.lang, mx.id]);

  const jump = (m: Moment) => {
    if (m.videoT != null) { player.current?.seek(Math.max(0, m.videoT - 6)); player.current?.play(); setTab("feed"); return; }
    const entry = buildFeed(mx, 1e9).find((e) => e.kind === "gap" && e.gap!.some((g) => g.id === m.id));
    if (entry) {
      const shownAfter = MOMENTS.find((x) => x.videoT != null && x.matchT >= m.matchT);
      if (shownAfter && shownAfter.videoT! > videoT) player.current?.seek(shownAfter.videoT! - 1);
      setOpenGap(entry.id); setTab("feed");
      setTimeout(() => document.getElementById(entry.id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 350);
    }
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || explaining || calling) return;
      if (e.key === " ") { e.preventDefault(); if (player.current?.paused()) player.current.play(); else player.current?.pause(); }
      else if (e.key.toLowerCase() === "e") {
        const m = feed.find((f) => f.moment && explainable(f.moment))?.moment;
        if (m) openExplain(m);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [feed, explaining, calling, openExplain]);

  const jargon = mx.b.jargon.find((j) => videoT >= j.videoT && videoT < j.videoT + 9);
  const calls$ = calls.filter((c) => (c.bundleId ?? "featured") === mx.id);
  const hasShapes = mx.b.shapes.length > 0;
  const hi = prefs.lang === "hi";
  const badge = mx.featured ? "Featured" : mx.info.verified ? (hi ? "YouTube se index" : "Indexed from YouTube") : (hi ? "AI ne events dhoondhe" : "AI-detected events");
  const learnedCount = knownIds.length;
  const callFor = (id: string) => calls$.find((c) => c.momentId === id);

  const feedList = (
    <div>
      <AnimatePresence initial={false}>
        {feed.length === 0 && (
          <motion.p key="empty" className="serif py-4 text-[16px] text-mist" exit={{ opacity: 0 }}>
            {hi ? "Play dabao. Jo bhi hoga, yahan samjhaaya jaayega." : "Press play. Every moment will show up here, explained for you."}
          </motion.p>
        )}
        {feed.map((f, i) => (
          <div key={f.id} id={f.id}>
            {f.kind === "moment" ? (
              <MomentCard m={f.moment!} prefs={prefs} known={known} depth={depthOf(f.moment!)} onExplain={openExplain} onPlayer={setWho} onGotIt={gotIt} callResult={callFor(f.id)} ai={i < 3} />
            ) : (
              <BetweenCuts moments={f.gap!} minutes={f.minutes!} prefs={prefs} open={openGap === f.id} />
            )}
          </div>
        ))}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1500px] flex-col px-3 pb-6 lg:px-5">
      {/* header */}
      <header className="sticky top-0 z-30 -mx-3 mb-3 flex items-center gap-4 border-b hair bg-black/90 px-3 py-2.5 backdrop-blur lg:static lg:mx-0 lg:mb-5 lg:bg-transparent lg:px-0 lg:py-4">
        <Link href="/" className="display hidden text-[22px] font-extrabold sm:block" aria-label="Rookie home">Rookie</Link>
        <div className="flex items-baseline gap-2" aria-live="polite" aria-label="Score">
          <span className="display text-[15px] font-bold text-mist" title={mx.teamName("home")}>{mx.code("home")}</span>
          <span className="display text-[30px] font-extrabold leading-none tabular">{state.score.home}</span>
          <span className="display text-[30px] font-extrabold leading-none tabular">{state.score.away}</span>
          <span className="display text-[15px] font-bold text-mist" title={mx.teamName("away")}>{mx.code("away")}</span>
          {state.kicks.length > 0 && <span className="label ml-1 text-chalk tabular">Pens {state.pens.home}-{state.pens.away}</span>}
        </div>
        <p className="label hidden items-center gap-2 sm:flex">
          {now.kind !== "intro" && <i className="block size-[7px] rounded-full bg-live" />}
          <span className="text-chalk tabular">{now.kind === "intro" ? "Pre-match" : mx.clockKnown ? clockLabel(now.period, now.clock) : "Clock not shown"}</span>
          <span>· {now.kind === "replay" ? "Replay" : periodName(now.period)}</span>
        </p>
        <span className={`label hidden rounded-full border px-2 py-0.5 normal-case tracking-normal md:inline ${mx.info.verified ? "border-white/15" : "border-heat/60 text-chalk"}`}
          title={mx.info.verified ? undefined : mx.info.note ?? "No match data provider confirmed these events. An AI spotted them in the highlight."}>{badge}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <button onClick={() => setSetupOpen(true)} className="label flex min-h-9 items-center gap-2 rounded-full border hair px-3 hover:border-white/35 hover:text-chalk" aria-label="Change setup">
            <span className={`size-2 rounded-full ${prefs.team === "home" ? "bg-home" : prefs.team === "away" ? "bg-away" : "bg-mist"}`} />
            <span className="hidden md:inline">{prefs.team === "NEU" ? "Neutral" : `${mx.teamName(prefs.team)} fan`} · {({ new: "New to this", basics: "Basics", pro: "I get it" })[prefs.level]} · {hi ? "Hinglish" : "English"}</span>
            <span className="md:hidden">{mx.code(prefs.team)} · {prefs.lang.toUpperCase()}</span>
          </button>
          <button onClick={() => setDexOpen(true)} className="hidden min-h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm font-semibold hover:bg-white/15 lg:flex">
            Fan Dex <span className="font-mono text-xs text-mist tabular">{learnedCount}/{CONCEPT_IDS.length}</span>
          </button>
          {recapShown.current && <button onClick={() => setRecap(true)} className="min-h-9 rounded-full bg-chalk px-3.5 text-sm font-semibold text-black">Recap</button>}
        </div>
      </header>

      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,62fr)_minmax(340px,38fr)] lg:gap-7">
        {/* left: video and timeline */}
        <div className="min-w-0 space-y-5">
          <div className="sticky top-[57px] z-20 -mx-3 bg-night px-3 pb-2 pt-1 lg:static lg:mx-0 lg:bg-transparent lg:p-0">
            <div className="relative overflow-hidden rounded-xl">
              <Player ref={player} onMode={setMode} tracker={<TrackerPitch moment={feed.find((f) => f.moment)?.moment ?? null} lang={prefs.lang} clock={now.kind === "intro" ? "0:00" : clockLabel(now.period, now.clock)} />}>
                <AnimatePresence>{calling && <CallIt key={calling.id} m={calling} lang={prefs.lang} onPick={pickCall} />}</AnimatePresence>
                <AnimatePresence>
                  {jargon && !explaining && !calling && (
                    <motion.button key={jargon.phrase} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      onClick={() => flash(`"${jargon.phrase}": ${hi ? jargon.meaning_hinglish : jargon.meaning_rookie}`)}
                      className="absolute left-3 top-3 z-10 max-w-[80%] rounded-full border border-white/20 bg-black/85 px-3 py-1.5 text-left text-xs backdrop-blur">
                      <span className="font-semibold text-chalk">&ldquo;{jargon.phrase}&rdquo;</span> <span className="text-chalk/90">{hi ? jargon.meaning_hinglish : jargon.meaning_rookie}</span>
                    </motion.button>
                  )}
                </AnimatePresence>
              </Player>
              <AnimatePresence>
                {explaining && (
                  <Telestrator key={explaining.id} moment={explaining} prefs={prefs} known={knownIds} muted={muted} onMute={setMuted}
                    onClose={closeExplain} onLearned={onLearned} onPlayer={setWho} />
                )}
              </AnimatePresence>
            </div>
            {mode === "tracker" && <TrackerControls player={player} videoT={videoT} duration={mx.video.duration} />}
          </div>
          <div className="space-y-3 lg:hidden">
            <RoomMeter mood={mood} prefs={prefs} compact />
            <StakesPanel state={state} prefs={prefs} known={knownIds} />
          </div>
          <div className="hidden border-t hair pt-4 lg:block"><TensionLine matchT={now.matchT} lang={prefs.lang} onPick={jump} /></div>
          <div className="hidden gap-4 lg:flex lg:flex-row lg:items-center">
            <div className="flex-1"><MomentumBar matchT={now.matchT} lang={prefs.lang} /></div>
            <div className="hidden md:block md:max-w-[55%]"><FantasyBoard matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} rows={4} strip /></div>
          </div>
          {hasShapes && (
            <div className="hidden gap-3 lg:grid lg:grid-cols-2">
              <div className="panel p-3"><TeamShape team="home" matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} /></div>
              <div className="panel p-3"><TeamShape team="away" matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} /></div>
            </div>
          )}
        </div>

        {/* right: live panel on desktop, tabs on mobile */}
        <aside className="min-w-0">
          <div className="hidden h-[calc(100dvh-100px)] flex-col gap-4 lg:sticky lg:top-4 lg:flex">
            <RoomMeter mood={mood} prefs={prefs} />
            <StakesPanel state={state} prefs={prefs} known={knownIds} />
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">{feedList}</div>
            <AskPanel matchT={now.matchT} minute={now.kind === "intro" ? "0'" : mx.minute(now.period, now.clock)} prefs={prefs} known={knownIds} />
          </div>
          <div className="lg:hidden">
            <nav className="sticky top-[57px] z-10 -mx-3 mb-1 grid grid-cols-4 border-b hair bg-black/90 backdrop-blur" role="tablist">
              {([["feed", hi ? "Feed" : "Feed"], ["ask", hi ? "Poocho" : "Ask"], ["dex", `Fan Dex ${learnedCount}`], ["fantasy", "Match"]] as [Tab, string][]).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  className={`min-h-12 text-sm font-semibold ${tab === id ? "text-chalk shadow-[inset_0_-2px_0_var(--color-chalk)]" : "text-mist"}`}>{label}</button>
              ))}
            </nav>
            {tab === "feed" && feedList}
            {tab === "ask" && <AskPanel matchT={now.matchT} minute={now.kind === "intro" ? "0'" : mx.minute(now.period, now.clock)} prefs={prefs} known={knownIds} compact />}
            {tab === "dex" && <div className="panel p-4"><FanDex known={known} lang={prefs.lang} inline /></div>}
            {tab === "fantasy" && (
              <div className="space-y-3">
                <TensionLine matchT={now.matchT} lang={prefs.lang} onPick={jump} />
                <div className="py-2"><MomentumBar matchT={now.matchT} lang={prefs.lang} /></div>
                <FantasyBoard matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} rows={10} />
                {hasShapes && <div className="panel p-3"><TeamShape team="home" matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} /></div>}
                {hasShapes && <div className="panel p-3"><TeamShape team="away" matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} /></div>}
              </div>
            )}
          </div>
        </aside>
      </div>

      <p className="mt-8 border-t hair pt-4 text-center font-mono text-[11px] text-dim">
        Video: {mx.video.title}. Match data: {mx.info.credit}.{mx.b.points.length ? " Fantasy points are approx. Dream11 points." : ""} Keys: space to play or pause, E to explain the latest moment.
      </p>

      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status"
            className="fixed bottom-5 left-1/2 z-[80] max-w-[92vw] -translate-x-1/2 rounded-full bg-chalk px-4 py-2 text-sm font-semibold text-black">{toast}</motion.div>
        )}
      </AnimatePresence>
      {who != null && <PlayerCard id={who} matchT={now.matchT} past={state.past} lang={prefs.lang} onClose={() => setWho(null)} />}
      {dexOpen && <FanDex known={known} lang={prefs.lang} onClose={() => setDexOpen(false)} />}
      {recap && <RecapCard prefs={prefs} learned={learnedNow} calls={calls} onClose={() => setRecap(false)} />}
      {(setupOpen || (mounted && (!profile.ready || !(mx.id in profile.support)))) && (
        <div className="fixed inset-0 z-[70] grid place-items-end bg-black/80 sm:place-items-center" onClick={() => { choose({}); setSetupOpen(false); }}>
          <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} onClick={(e) => e.stopPropagation()} className="panel w-full max-w-xl rounded-b-none p-5 sm:rounded-2xl sm:p-6">
            <h2 className="display mb-4 text-3xl font-extrabold">{hi ? "Aapki setting" : "Your setup"}</h2>
            <Setup prefs={prefs} onChange={choose} match={mx.info} compact />
            <button onClick={() => { choose({}); setSetupOpen(false); }} className="mt-5 h-12 w-full rounded-full bg-chalk text-base font-semibold text-black">{hi ? "Ho gaya" : "Done"}</button>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function TrackerControls({ player, videoT, duration }: { player: React.RefObject<PlayerHandle | null>; videoT: number; duration: number }) {
  const [, force] = useState(0);
  const paused = player.current?.paused() ?? true;
  return (
    <div className="mt-3 flex items-center gap-3">
      <button onClick={() => { if (paused) player.current?.play(); else player.current?.pause(); force((x) => x + 1); }} aria-label={paused ? "Play" : "Pause"}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-chalk text-black">
        {paused
          ? <svg viewBox="0 0 10 12" width="10" height="12" aria-hidden><path d="M1 0 L10 6 L1 12 Z" fill="currentColor" /></svg>
          : <svg viewBox="0 0 10 12" width="10" height="12" aria-hidden><rect width="3" height="12" rx="1" fill="currentColor" /><rect x="7" width="3" height="12" rx="1" fill="currentColor" /></svg>}
      </button>
      <input type="range" min={0} max={duration} step={1} value={videoT} aria-label="Match tracker position"
        onChange={(e) => player.current?.seek(Number(e.target.value))} className="flex-1 accent-[#f1efe9]" />
    </div>
  );
}

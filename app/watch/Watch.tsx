"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CONCEPT_IDS, type ConceptId } from "@/config/concepts";
import { Ambient } from "@/components/Ambient";
import { AskPanel, type AskHandle } from "@/components/AskPanel";
import { BetweenCuts } from "@/components/BetweenCuts";
import { Celebrate, celebrate, type Burst } from "@/components/Celebrate";
import { CallIt, isRight, callOptions } from "@/components/CallIt";
import { FanDex } from "@/components/FanDex";
import { FantasyPanel } from "@/components/FantasyLens";
import { COMPANION_NAME, KicksRailCard } from "@/components/KicksCompanion";
import { NameGate, reportVisit } from "@/components/landing/NameCard";
import { LivingPitch } from "@/components/LivingPitch";
import { MomentCard } from "@/components/MomentCard";
import { MomentumBar } from "@/components/MomentumBar";
import { Player, openYouTubePopout, type PlayerHandle } from "@/components/Player";
import { PlayerCard } from "@/components/PlayerCard";
import { RecapCard } from "@/components/RecapCard";
import { RoomMeter } from "@/components/RoomMeter";
import { Setup } from "@/components/Setup";
import { StakesPanel } from "@/components/StakesPanel";
import { Lineups } from "@/components/TeamShape";
import { Telestrator } from "@/components/Telestrator";
import { TensionLine } from "@/components/TensionLine";
import { TheaterCards } from "@/components/TheaterCards";
import { TrackerPitch } from "@/components/TrackerPitch";
import { clockLabel, periodName, videoFor, videoToMatch } from "@/lib/clock";
import type { MatchBundle } from "@/lib/bundle";
import { teamStyle } from "@/lib/colors";
import { MatchProvider, useMatch } from "@/lib/useMatch";
import { buildFeed, HighlightSource } from "@/lib/feed";
import { learn, prefsFor, recordCall, setCommentary, setMuted, setPrefs, setSound, useProfile } from "@/lib/learn";
import { cardLine, depthFor, explainable, headline, type Depth } from "@/lib/moments";
import { tongueName } from "@/lib/tongues";
import { commentate, onVoiceIssue, quiet, translateNow, useSarvam, voiceOf, type VoiceIssue } from "@/lib/voice";
import { unlockAudio } from "@/lib/sfx";
import { moodAt } from "@/lib/mood";
import { stateAt } from "@/lib/state";
import { stopSpeech } from "@/lib/speech";
import type { Moment } from "@/lib/types";
import { savedName, useViewerName } from "@/lib/viewer";

type Tab = "feed" | "ask" | "fantasy" | "match" | "dex";
type Rail = "feed" | "ask" | "fantasy";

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
  const [explainingAuto, setExplainingAuto] = useState(false);
  const [calling, setCalling] = useState<Moment | null>(null);
  const [who, setWho] = useState<number | null>(null);
  const [dexOpen, setDexOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [recap, setRecap] = useState(false);
  const [recapReady, setRecapReady] = useState(false);
  const [tab, setTab] = useState<Tab>("feed");
  const [rail, setRail] = useState<Rail>("feed");
  const [quick, setQuick] = useState("");
  const askDesk = useRef<AskHandle>(null);
  const headerRef = useRef<HTMLElement>(null);
  const videoWrapRef = useRef<HTMLDivElement>(null);
  const [stickyTop, setStickyTop] = useState({ video: 57, tabs: 280 });
  const [openGap, setOpenGap] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [learnedNow, setLearnedNow] = useState<ConceptId[]>([]);
  // every way in (the hero's button, a shared link) asks for a name once; the match menu may already have
  const router = useRouter();
  const name = useViewerName();
  const [askName, setAskName] = useState(false);
  useEffect(() => {
    const n = savedName();
    if (n) void reportVisit(n);
    else setAskName(true);
  }, []);
  const wasPlaying = useRef(false);
  const depths = useRef(new Map<string, Depth>());
  const called = useRef(new Set<string>());
  const autoExplained = useRef(new Set<ConceptId>());
  const recapShown = useRef(false);
  const lastT = useRef(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // view prefs, kept per browser like YouTube does
  const [ambient, setAmbient] = useState(true);
  const [theater, setTheater] = useState(false);
  const [cards, setCards] = useState(true); // small moment cards over the video in theater mode
  const [autoExplain, setAutoExplain] = useState(true); // auto-open Telestrator for newbies on unlearned rules
  useEffect(() => {
    try {
      setAmbient(localStorage.getItem("rookie.ambient") !== "0");
      setTheater(localStorage.getItem("rookie.theater") === "1");
      setCards(localStorage.getItem("rookie.cards") !== "0");
      setAutoExplain(localStorage.getItem("rookie.autoExplain") !== "0");
    } catch { /* storage disabled (private browsing / sandboxed iframe) */ }
  }, []);
  const setStorage = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
  const toggleCards = () => setCards((v) => { setStorage("rookie.cards", v ? "0" : "1"); return !v; });
  const toggleAmbient = () => setAmbient((v) => { setStorage("rookie.ambient", v ? "0" : "1"); return !v; });
  const toggleTheater = useCallback(() => setTheater((v) => { setStorage("rookie.theater", v ? "0" : "1"); return !v; }), []);

  // keep mobile sticky video + tab bar stacked flush without overlapping at any screen width
  useEffect(() => {
    const hEl = headerRef.current, vEl = videoWrapRef.current;
    if (!hEl || !vEl) return;
    const measure = () => {
      const hh = Math.ceil(hEl.getBoundingClientRect().height);
      const vh = Math.ceil(vEl.getBoundingClientRect().height);
      setStickyTop((prev) => (prev.video === hh && prev.tabs === hh + vh ? prev : { video: hh, tabs: hh + vh }));
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(hEl); ro?.observe(vEl);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [mode]);

  const sound = profile.sound ?? true, commentary = profile.commentary ?? false;
  // the subscription below is set up once; it reads the latest prefs through this ref
  const live = useRef({ prefs, sound, commentary, known, autoExplain, busy: false });
  live.current = { prefs, sound, commentary, known, autoExplain, busy: Boolean(explaining || calling || recap || askName || setupOpen) };

  /** The page answering a moment as it plays: a celebration, and Rookie saying it out loud when commentary is on. */
  const react = useCallback((m: Moment) => {
    const { prefs: p, commentary: talk, busy } = live.current;
    if (busy || m.period === 5 && m.type !== "shootout_kick") return;
    const side = (t: Moment["team"]): Burst["side"] => (p.team === "NEU" || !t ? "neutral" : t === p.team ? "us" : "them");
    const other = (t: Moment["team"]) => (t === "home" ? "away" : t === "away" ? "home" : null);
    const who = m.player != null ? mx.short(m.player) : undefined;
    const scored = m.type === "goal" || ((m.type === "penalty_kick" || m.type === "shootout_kick") && m.outcome === "Goal");
    let b: Burst | null = null;
    if (scored && m.team && m.type !== "shootout_kick") b = { kind: "goal", side: side(m.team), team: m.team, who };
    else if ((m.type === "penalty_kick" && m.outcome === "Saved") || (m.type === "big_save" && m.importance >= 2)) b = { kind: "saved", side: side(other(m.team)), team: other(m.team) };
    else if (m.type === "penalty_kick") b = { kind: "chance", side: side(m.team), team: m.team };
    else if (m.type === "big_chance" && m.importance >= 2) b = { kind: "chance", side: side(m.team), team: m.team };
    else if (m.type === "card") b = { kind: "card", side: side(m.team), team: m.team, red: m.card !== "yellow", who };
    else if (m.type === "offside") b = { kind: "offside", side: side(m.team), team: m.team };
    else if (m.type === "penalty_awarded") b = { kind: "penalty", side: side(m.team), team: m.team };
    else if (m.type === "var_check") b = { kind: m.outcome === "Overturned" ? "no_goal" : "var", side: side(m.team), team: m.team };
    if (b) celebrate(b);
    if (talk && (m.importance >= 2 || m.type === "card")) {
      const line = `${headline(mx, m, p.lang)}. ${cardLine(mx, m, p.level, p.lang, "short")}`;
      void translateNow(line, p.tongue).then((l) => commentate(l, voiceOf(p)));
    }
  }, [mx]);
  useEffect(() => () => quiet(), []);
  const sarvam = useSarvam();
  useEffect(() => onVoiceIssue((i) => flash(VOICE_ISSUE[i][prefs.lang === "hi" ? 1 : 0])), [prefs.lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // The only thing that knows the data comes from a highlight.
  const source = useMemo(() => new HighlightSource(mx, () => player.current?.time() ?? 0), [mx]);

  useEffect(() => source.subscribe((m) => {
    const t = source.now().videoT;
    setVideoT((v) => (Math.abs(v - t) > 0.12 ? t : v));
    const prev = lastT.current;
    lastT.current = t;
    if (m && (m.type === "goal" || m.card === "red" || (m.type === "penalty_kick" && m.outcome === "Goal"))) navigator.vibrate?.([60, 40, 120]);
    if (m) react(m);
    // Call it & Newbie auto-explain: only on natural playback (never while scrubbing)
    const natural = t > prev && t - prev < 3;
    if (natural) {
      const c = MOMENTS.find((x) => x.callable && x.callAt != null && x.callAt > prev && x.callAt <= t && !called.current.has(x.id));
      if (c) {
        called.current.add(c.id);
        player.current?.pause();
        setCalling(c);
      } else {
        const st = live.current;
        if (!st.busy && st.autoExplain && st.prefs.level === "new") {
          const DELAY = 2.5;
          const exp = MOMENTS.find((x) => {
            if (!explainable(x) || x.videoT == null) return false;
            const triggerAt = x.videoT + DELAY;
            if (!(triggerAt > prev && triggerAt <= t)) return false;
            if (st.known[x.concept] || autoExplained.current.has(x.concept)) return false;
            // don't collide with a Call It prompt about to fire
            const nearCall = MOMENTS.some(
              (k) => k.callable && k.callAt != null && !called.current.has(k.id) && k.callAt >= triggerAt - 0.5 && k.callAt <= triggerAt + 4,
            );
            return !nearCall;
          });
          if (exp) {
            autoExplained.current.add(exp.concept);
            wasPlaying.current = !(player.current?.paused() ?? true);
            player.current?.pause();
            setExplainingAuto(true);
            setExplaining(exp);
          }
        }
      }
    }
    if (t >= mx.info.recapAt && !recapShown.current) { recapShown.current = true; setRecapReady(true); setTimeout(() => setRecap(true), 2500); }
  }), [source, mx, MOMENTS, react]);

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
    autoExplained.current.add(m.concept);
    wasPlaying.current = !(player.current?.paused() ?? true);
    player.current?.pause();
    setExplainingAuto(false);
    setExplaining(m);
  }, []);
  const closeExplain = useCallback(() => {
    stopSpeech();
    setExplainingAuto(false);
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
    if (m.videoT != null) { player.current?.seek(Math.max(0, m.videoT - 6)); player.current?.play(); setTab("feed"); setRail("feed"); return; }
    const entry = buildFeed(mx, 1e9).find((e) => e.kind === "gap" && e.gap!.some((g) => g.id === m.id));
    if (entry) {
      const shownAfter = MOMENTS.find((x) => x.videoT != null && x.matchT >= m.matchT);
      if (shownAfter && shownAfter.videoT! > videoT) player.current?.seek(shownAfter.videoT! - 1);
      setOpenGap(entry.id); setTab("feed"); setRail("feed");
      setTimeout(() => document.getElementById(entry.id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 350);
    }
  };

  const scrubTo = useCallback((t: number) => { player.current?.seek(videoFor(mx, t)); }, [mx]);

  const showSetup = !askName && (setupOpen || (mounted && (!profile.ready || !(mx.id in profile.support))));
  useEffect(() => {
    if (!showSetup) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { choose({}); setSetupOpen(false); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [showSetup, choose]);

  const modalOpen = Boolean(explaining || calling || askName || showSetup || dexOpen || who != null || recap);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable || modalOpen) return;
      if (e.key === " ") { e.preventDefault(); if (player.current?.paused()) player.current.play(); else player.current?.pause(); }
      else if (e.key.toLowerCase() === "e") {
        const m = feed.find((f) => f.moment && explainable(f.moment))?.moment;
        if (m) openExplain(m);
      }
      else if (e.key.toLowerCase() === "t" && !e.metaKey && !e.ctrlKey && !e.altKey) toggleTheater();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [feed, modalOpen, openExplain, toggleTheater]);

  const jargon = mx.b.jargon.find((j) => videoT >= j.videoT && videoT < j.videoT + 9);
  const calls$ = calls.filter((c) => (c.bundleId ?? "featured") === mx.id);
  const hasShapes = mx.b.shapes.length > 0;
  const hi = prefs.lang === "hi";
  const badge = mx.featured ? "Featured" : mx.info.verified ? (hi ? "YouTube se index" : "Indexed from YouTube") : (hi ? "AI ne events dhoondhe" : "AI-detected events");
  const learnedCount = knownIds.length;
  const callFor = (id: string) => calls$.find((c) => c.momentId === id);
  const latest = feed.find((f) => f.moment)?.moment ?? null;
  const minuteNow = now.kind === "intro" ? "0'" : mx.minute(now.period, now.clock);

  const feedList = (
    <div className="space-y-2.5">
      <AnimatePresence initial={false}>
        {feed.length === 0 && (
          <motion.p key="empty" className="serif py-4 text-[16px] text-mist" exit={{ opacity: 0 }}>
            {hi ? "Play dabao. Jo bhi hoga, yahan samjhaaya jaayega." : "Press play. Every moment will show up here, explained for you."}
          </motion.p>
        )}
        {feed.map((f, i) => (
          <div key={f.id} id={f.id}>
            {f.kind === "moment" ? (
              <MomentCard m={f.moment!} prefs={prefs} known={known} depth={depthOf(f.moment!)} onExplain={openExplain} onPlayer={setWho} onGotIt={gotIt} callResult={callFor(f.id)} ai={i < 3} fresh={f.moment === latest} />
            ) : (
              <BetweenCuts moments={f.gap!} minutes={f.minutes!} prefs={prefs} open={openGap === f.id} onClose={() => setOpenGap((g) => (g === f.id ? null : g))} />
            )}
          </div>
        ))}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1500px] flex-col px-3 pb-6 lg:px-5">
      {/* header */}
      <header ref={headerRef} className="sticky top-0 z-30 -mx-3 mb-3 flex items-center gap-2 overflow-x-clip border-b hair bg-black/90 px-3 py-2.5 backdrop-blur sm:gap-4 lg:static lg:mx-0 lg:mb-5 lg:overflow-visible lg:bg-transparent lg:px-0 lg:py-4">
        <Link href="/" className="display hidden text-[22px] font-extrabold sm:block" aria-label="Rookie home">Rookie</Link>
        <div className="flex shrink-0 items-baseline gap-1.5 sm:gap-2" aria-live="polite" aria-label="Score">
          <span className="display text-[13px] font-bold text-mist sm:text-[15px]" title={mx.teamName("home")}>{mx.code("home")}</span>
          <Digit n={state.score.home} />
          <Digit n={state.score.away} />
          <span className="display text-[13px] font-bold text-mist sm:text-[15px]" title={mx.teamName("away")}>{mx.code("away")}</span>
          {state.kicks.length > 0 && (
            <span className="label ml-0.5 whitespace-nowrap text-chalk tabular sm:ml-1">
              <span className="sm:hidden">P {state.pens.home}-{state.pens.away}</span>
              <span className="hidden sm:inline">Pens {state.pens.home}-{state.pens.away}</span>
            </span>
          )}
        </div>
        <p className="label hidden items-center gap-2 sm:flex">
          {now.kind !== "intro" && <i className="block size-[7px] rounded-full bg-live" />}
          <span className="text-chalk tabular">{now.kind === "intro" ? "Pre-match" : mx.clockKnown ? clockLabel(now.period, now.clock) : "Clock not shown"}</span>
          <span>· {now.kind === "replay" ? "Replay" : periodName(now.period)}</span>
        </p>
        <span className={`label hidden rounded-full border px-2 py-0.5 normal-case tracking-normal md:inline ${mx.info.verified ? "border-white/15" : "border-heat/60 text-chalk"}`}
          title={mx.info.verified ? undefined : mx.info.note ?? "No match data provider confirmed these events. An AI spotted them in the highlight."}>{badge}</span>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button onClick={() => setSetupOpen(true)} className="label flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border hair px-2 hover:border-white/35 hover:text-chalk sm:gap-2 sm:px-3" aria-label="Change setup">
            <span className={`size-2 shrink-0 rounded-full ${prefs.team === "home" ? "bg-home" : prefs.team === "away" ? "bg-away" : "bg-mist"}`} />
            <span className="hidden md:inline">{name && <span className="text-chalk">{name} · </span>}{prefs.team === "NEU" ? "Neutral" : `${mx.teamName(prefs.team)} fan`} · {({ new: "New to this", basics: "Basics", pro: "I get it" })[prefs.level]} · {tongueName(prefs.tongue) ?? (hi ? "Hinglish" : "English")}</span>
            <span className="md:hidden">{mx.code(prefs.team)}·{tongueName(prefs.tongue) ?? prefs.lang.toUpperCase()}</span>
          </button>
          <Toggle on={sound} onClick={() => { unlockAudio(); setSound(!sound); }} label={sound ? "Stadium sound on" : "Stadium sound off"}>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor" />{sound ? <path d="M11.5 5.5a3.5 3.5 0 0 1 0 5M13 3.5a6 6 0 0 1 0 9" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" /> : <path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />}</svg>
          </Toggle>
          <Toggle on={commentary} onClick={() => {
            unlockAudio();
            if (commentary) { quiet(); setCommentary(false); return; }
            setCommentary(true);
            const line = latest
              ? `${headline(mx, latest, prefs.lang)}. ${cardLine(mx, latest, prefs.level, prefs.lang, "short")}`
              : (hi ? `${COMPANION_NAME} commentary on hai. Har bada moment bol ke bataunga.` : `${COMPANION_NAME} commentary is on. I'll call every big moment.`);
            void translateNow(line, prefs.tongue).then((l) => commentate(l, voiceOf(prefs)));
          }} label={commentary ? `${COMPANION_NAME} commentary on: big moments are read out` : `${COMPANION_NAME} commentary off`} wide>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" /><path d="M3 8a5 5 0 0 0 10 0M8 13v2" /></svg>
            <span className="hidden xl:inline">{hi ? "Commentary" : "Commentary"}</span>
          </Toggle>
          <Toggle on={ambient} onClick={toggleAmbient} label={ambient ? "Ambient glow on" : "Ambient glow off"} className="hidden lg:flex">
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><rect x="4" y="5" width="8" height="6" rx="1" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" /></svg>
          </Toggle>
          <Toggle on={theater} onClick={toggleTheater} label={theater ? "Theater mode on (t)" : "Theater mode off (t)"} className="hidden lg:flex">
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="1.5" y="4" width="13" height="8" rx="1.5" /></svg>
          </Toggle>
          {theater && (
            <Toggle on={cards} onClick={toggleCards} label={cards ? "Moment cards on the video: on" : "Moment cards on the video: off"} className="hidden lg:flex">
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><rect x="1.5" y="3" width="13" height="10" rx="1.5" /><rect x="8" y="5" width="4.5" height="3" rx=".6" fill="currentColor" stroke="none" /></svg>
            </Toggle>
          )}
          <button onClick={() => setDexOpen(true)} className="hidden min-h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm font-semibold hover:bg-white/15 lg:flex">
            Fan Dex <span className="font-mono text-xs text-mist tabular">{learnedCount}/{CONCEPT_IDS.length}</span>
          </button>
          {recapReady && <button onClick={() => setRecap(true)} className="min-h-9 shrink-0 whitespace-nowrap rounded-full bg-chalk px-2.5 text-xs font-semibold text-black sm:px-3.5 sm:text-sm">Recap</button>}
        </div>
      </header>

      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,62fr)_minmax(340px,38fr)] lg:grid-rows-[auto_1fr] lg:gap-x-7 lg:gap-y-5"
        style={{ ["--sticky-video-top" as string]: `${stickyTop.video}px`, ["--sticky-tabs-top" as string]: `${stickyTop.tabs}px` }}>
        {/* video: left column normally, full width in theater mode; elevate z-index when Telestrator is fullscreen on mobile */}
        <div ref={videoWrapRef} className={`sticky top-[var(--sticky-video-top)] ${explaining ? "z-40" : "z-20"} -mx-3 min-w-0 bg-night px-3 pb-2 pt-1 lg:relative lg:top-0 lg:z-0 lg:mx-0 lg:bg-transparent lg:p-0 lg:row-start-1 ${theater ? "lg:col-span-2" : "lg:col-start-1"}`}>
          <div className={`mx-auto ${theater ? "lg:max-w-[calc((100dvh-150px)*16/9)]" : ""}`}>
            <div className="relative lg:isolate">
              <div className="hidden lg:contents"><Ambient player={player} mode={mode} youtubeId={mx.video.youtubeId} on={ambient} /></div>
              <div className="relative overflow-hidden rounded-xl">
                <Player ref={player} onMode={setMode} tracker={<TrackerPitch moment={feed.find((f) => f.moment)?.moment ?? null} lang={prefs.lang} clock={now.kind === "intro" ? "0:00" : clockLabel(now.period, now.clock)} videoT={videoT} />}>
                  {theater && cards && (
                    <div className={explaining || calling ? "hidden" : "hidden lg:contents"}><TheaterCards latest={latest} videoT={videoT} lang={prefs.lang} level={prefs.level} onExplain={openExplain} /></div>
                  )}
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
                      onClose={closeExplain} onLearned={onLearned} onPlayer={setWho} suspended={who != null}
                      auto={explainingAuto}
                      onDisableAuto={() => { setAutoExplain(false); setStorage("rookie.autoExplain", "0"); flash(hi ? "Auto-explain band kar diya" : "Auto-explain turned off"); }} />
                  )}
                </AnimatePresence>
              </div>
            </div>
            {mode === "tracker" && <TrackerControls player={player} videoT={videoT} duration={mx.video.duration} youtubeId={mx.video.youtubeId} />}
          </div>
        </div>

        {/* left: timeline and shapes; raised so the glow stays behind them */}
        <div className="min-w-0 space-y-5 lg:relative lg:z-10 lg:col-start-1 lg:row-start-2">
          <div className="panel divide-y divide-white/[.08] lg:hidden [&>*]:p-3">
            <RoomMeter mood={mood} prefs={prefs} compact />
            <StakesPanel state={state} prefs={prefs} known={knownIds} />
          </div>
          <div className="hidden rounded-xl border hair bg-turf p-4 lg:block">
            <TensionLine matchT={now.matchT} lang={prefs.lang} onPick={jump} onScrub={scrubTo} />
            <div className="mt-4 border-t hair pt-4"><MomentumBar matchT={now.matchT} lang={prefs.lang} /></div>
          </div>
          <div className="hidden rounded-xl border hair bg-turf p-4 lg:block"><LivingPitch matchT={now.matchT} latest={latest} lang={prefs.lang} pens={state.kicks.length ? state.pens : null} /></div>
          {hasShapes && (
            <div className="panel hidden p-4 lg:block"><Lineups matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} /></div>
          )}
        </div>

        {/* right: one status card, then one tabbed area that scrolls, on desktop; tabs on mobile */}
        <aside className={`min-w-0 lg:relative lg:z-10 lg:col-start-2 ${theater ? "lg:row-start-2" : "lg:row-span-2 lg:row-start-1"}`}>
          <div className="hidden h-[calc(100dvh-100px)] flex-col gap-3 lg:sticky lg:top-4 lg:flex">
            <div className="panel shrink-0 divide-y divide-white/[.08] [&>*]:px-4 [&>*]:py-3.5">
              <RoomMeter mood={mood} prefs={prefs} />
              <StakesPanel state={state} prefs={prefs} known={knownIds} />
            </div>
            <KicksRailCard lang={prefs.lang} hidden={rail === "ask"} onAsk={() => setRail("ask")} />
            <nav className="flex shrink-0 gap-1 rounded-full border hair bg-turf p-1" role="tablist" aria-label="Panels">
              {([["feed", hi ? "Moments" : "Moments", feed.filter((f) => f.kind === "moment").length], ["ask", hi ? `${COMPANION_NAME} se poocho` : `Ask ${COMPANION_NAME}`, null], ["fantasy", "Fantasy", null]] as [Rail, string, number | null][]).map(([id, label, n]) => (
                <button key={id} role="tab" aria-selected={rail === id} onClick={() => setRail(id)}
                  className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition ${rail === id ? "bg-chalk text-black" : "text-mist hover:text-chalk"}`}>
                  {label}{n != null && n > 0 && <span className={`font-mono text-[11px] tabular ${rail === id ? "text-black/60" : "text-dim"}`}>{n}</span>}
                </button>
              ))}
            </nav>
            <div className={`scroll-thin min-h-0 flex-1 overflow-y-auto pr-1 ${rail === "feed" ? "" : "hidden"}`}>{feedList}</div>
            {rail === "feed" && (
              <form className="flex shrink-0 gap-2" onSubmit={(e) => { e.preventDefault(); if (!quick.trim()) return; setRail("ask"); askDesk.current?.ask(quick); setQuick(""); }}>
                <input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder={hi ? `${COMPANION_NAME} se poocho...` : `Ask ${COMPANION_NAME} about this match...`} aria-label="Quick question"
                  className="h-10 min-w-0 flex-1 rounded-full border border-white/15 bg-transparent px-4 text-[14px] placeholder:text-dim focus:border-white/40 focus:outline-none" />
                {sarvam && <button type="button" onClick={() => { setRail("ask"); askDesk.current?.listen(); }} aria-label="Ask by voice" title={hi ? "Bol ke poocho, kisi bhi language mein" : "Ask out loud, in any Indian language"}
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/15"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" /><path d="M3 8a5 5 0 0 0 10 0M8 13v2" /></svg></button>}
                <button disabled={!quick.trim()} className="h-10 rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/15 disabled:opacity-40">{hi ? "Poocho" : "Ask"}</button>
              </form>
            )}
            {/* kept mounted so the conversation survives switching tabs */}
            <div className={`min-h-0 flex-1 ${rail === "ask" ? "flex flex-col" : "hidden"}`}>
              <AskPanel ref={askDesk} matchT={now.matchT} minute={minuteNow} prefs={prefs} known={knownIds} last={latest} onJump={jump} fill />
            </div>
            {rail === "fantasy" && <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1"><FantasyPanel matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} /></div>}
          </div>
          <div className="lg:hidden">
            <nav className="sticky top-[var(--sticky-tabs-top)] z-20 -mx-3 mb-3 grid grid-cols-5 border-b hair bg-black/95 backdrop-blur" role="tablist">
              {([["feed", "Feed"], ["ask", COMPANION_NAME], ["fantasy", "Fantasy"], ["match", "Match"], ["dex", `Dex ${learnedCount}`]] as [Tab, string][]).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  className={`min-h-12 text-[13px] font-semibold ${tab === id ? "text-chalk shadow-[inset_0_-2px_0_var(--color-chalk)]" : "text-mist"}`}>{label}</button>
              ))}
            </nav>
            {tab === "feed" && feedList}
            <div className={tab === "ask" ? "" : "hidden"}><AskPanel matchT={now.matchT} minute={minuteNow} prefs={prefs} known={knownIds} last={latest} onJump={jump} /></div>
            {tab === "fantasy" && <FantasyPanel matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} />}
            {tab === "dex" && <div className="panel p-4"><FanDex known={known} lang={prefs.lang} inline /></div>}
            {tab === "match" && (
              <div className="space-y-3">
                <div className="panel p-3"><TensionLine matchT={now.matchT} lang={prefs.lang} onPick={jump} onScrub={scrubTo} /></div>
                <div className="py-2"><MomentumBar matchT={now.matchT} lang={prefs.lang} /></div>
                <div className="panel p-3"><LivingPitch matchT={now.matchT} latest={latest} lang={prefs.lang} pens={state.kicks.length ? state.pens : null} /></div>
                {hasShapes && <div className="panel p-3"><Lineups matchT={now.matchT} lang={prefs.lang} onPlayer={setWho} /></div>}
              </div>
            )}
          </div>
        </aside>
      </div>

      <p className="mt-8 border-t hair pt-4 text-center font-mono text-[11px] text-dim">
        Video: {mx.video.title}. Match data: {mx.info.credit}.{mx.b.points.length ? " Fantasy points are approx. Dream11 points." : ""} Player season numbers: Transfermarkt open data (CC0). Photos: API-Football. Keys: space to play or pause, E to explain the latest moment, T for theater mode.
      </p>

      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status"
            className="fixed bottom-5 left-1/2 z-[80] max-w-[92vw] -translate-x-1/2 rounded-full bg-chalk px-4 py-2 text-sm font-semibold text-black">{toast}</motion.div>
        )}
      </AnimatePresence>
      {who != null && <PlayerCard id={who} matchT={now.matchT} past={state.past} lang={prefs.lang} tongue={prefs.tongue} onClose={() => setWho(null)} />}
      <Celebrate sound={sound} />
      {dexOpen && <FanDex known={known} lang={prefs.lang} onClose={() => setDexOpen(false)} />}
      <AnimatePresence>
        {askName && <NameGate onDone={() => setAskName(false)} onLeave={() => router.push("/")} />}
      </AnimatePresence>
      {recap && <RecapCard prefs={prefs} learned={learnedNow} calls={calls$} onClose={() => setRecap(false)} />}
      {showSetup && (
        <div className="fixed inset-0 z-[70] grid place-items-end bg-black/80 sm:place-items-center" onClick={() => { choose({}); setSetupOpen(false); }}>
          <motion.div role="dialog" aria-modal="true" aria-label={hi ? "Aapki setting" : "Your setup"} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} onClick={(e) => e.stopPropagation()} className="panel w-full max-w-xl rounded-b-none p-5 sm:rounded-2xl sm:p-6">
            <h2 className="display mb-4 text-3xl font-extrabold">{hi ? "Aapki setting" : "Your setup"}</h2>
            <Setup prefs={prefs} onChange={choose} match={mx.info} compact />
            <button onClick={() => { choose({}); setSetupOpen(false); }} className="mt-5 h-12 w-full rounded-full bg-chalk text-base font-semibold text-black">{hi ? "Ho gaya" : "Done"}</button>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function TrackerControls({ player, videoT, duration, youtubeId }: { player: React.RefObject<PlayerHandle | null>; videoT: number; duration: number; youtubeId: string }) {
  const [, force] = useState(0);
  const paused = player.current?.paused() ?? true;
  const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  return (
    <div className="mt-3 flex items-center gap-3">
      <button onClick={() => { if (paused) player.current?.play(); else player.current?.pause(); force((x) => x + 1); }} aria-label={paused ? "Play" : "Pause"}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-chalk text-black">
        {paused
          ? <svg viewBox="0 0 10 12" width="10" height="12" aria-hidden><path d="M1 0 L10 6 L1 12 Z" fill="currentColor" /></svg>
          : <svg viewBox="0 0 10 12" width="10" height="12" aria-hidden><rect width="3" height="12" rx="1" fill="currentColor" /><rect x="7" width="3" height="12" rx="1" fill="currentColor" /></svg>}
      </button>
      <input type="range" min={0} max={duration} step={1} value={videoT} aria-label="Match tracker position"
        onChange={(e) => player.current?.seek(Number(e.target.value))} className="min-w-0 flex-1 accent-[#f1efe9]" />
      <span className="hidden shrink-0 font-mono text-xs tabular text-mist sm:inline">
        {fmt(videoT)} / {fmt(duration)}
      </span>
      <button
        type="button"
        onClick={() => openYouTubePopout(youtubeId, videoT)}
        title="Opens a compact 16:9 video popup synced to this timestamp (tip: double right-click the video for Picture-in-Picture)"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[.06] px-3 text-xs font-semibold text-chalk transition hover:border-heat/70 hover:bg-white/10"
      >
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 3h4v4M13 3L7 9M12 9.5V12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h2.5" />
        </svg>
        Sync YT {fmt(videoT)}
      </button>
    </div>
  );
}

/** A score digit that flips when it changes, like a stadium board. */
function Digit({ n }: { n: number }) {
  return (
    <span className="relative inline-grid overflow-hidden" style={{ perspective: 200 }}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={n} className="display text-[22px] font-extrabold leading-none tabular sm:text-[30px]"
          initial={{ rotateX: -90, y: -10, opacity: 0 }} animate={{ rotateX: 0, y: 0, opacity: 1 }} exit={{ rotateX: 90, y: 10, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>{n}</motion.span>
      </AnimatePresence>
    </span>
  );
}

function Toggle({ on, onClick, label, wide, className = "flex", children }: { on: boolean; onClick: () => void; label: string; wide?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={label} title={label}
      className={`${className} min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-2 text-sm font-semibold transition sm:px-2.5 ${wide ? "xl:px-3.5" : ""} ${on ? "border-transparent bg-chalk text-black" : "hair text-mist hover:border-white/35 hover:text-chalk"}`}>{children}</button>
  );
}

const VOICE_ISSUE: Record<VoiceIssue, [string, string]> = {
  blocked: ["Your browser blocked the sound. Tap anywhere on the page, then try again.", "Browser ne awaaz rok di. Page pe kahin tap karo, phir try karo."],
  no_voice: ["Couldn't play the voice. Check your sound output or restart your browser.", "Awaaz nahi chal payi. Sound output check karo ya browser restart karo."],
  mic_blocked: ["The mic is blocked. Allow it from the icon in the address bar, then tap the mic again.", "Mic blocked hai. Address bar ke icon se allow karo, phir mic dabao."],
  mic_missing: ["No microphone found by the browser. Check your OS mic or restart the browser.", "Browser ko koi mic nahi mila. OS mic check karo ya browser restart karo."],
  mic_busy: ["The mic is busy or unavailable in another app.", "Mic kisi aur app mein busy hai ya available nahi hai."],
  not_heard: ["Didn't catch that. Tap the mic and speak a little louder.", "Sunai nahi diya. Mic dabao aur thoda zor se bolo."],
  stt_failed: ["Couldn't make out the question. Try again, or type it.", "Sawaal samajh nahi aaya. Phir try karo ya type karo."],
};

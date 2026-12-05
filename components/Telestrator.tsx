"use client";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CONCEPTS, type ConceptId } from "@/config/concepts";
import { Pitch, TEAM_FILL, TEAM_RING } from "./Pitch";
import { preload, speak, stopSpeech, translateNow, useTr, voiceOf } from "@/lib/voice";
import { useMatch } from "@/lib/useMatch";
import type { El, Scene, Script } from "@/lib/scenes";
import type { Lang, Moment, Prefs, Team, XY } from "@/lib/types";

const TELE = "var(--color-mark)";
const AUTO_RESUME_MS = 5000;

export function Telestrator({ moment, prefs, known, muted, onMute, onClose, onLearned, onPlayer, suspended = false, auto = false, onDisableAuto }: {
  moment: Moment; prefs: Prefs; known: ConceptId[]; muted: boolean; onMute: (m: boolean) => void;
  onClose: () => void; onLearned: (c: ConceptId) => void; onPlayer: (id: number) => void; suspended?: boolean;
  auto?: boolean; onDisableAuto?: () => void;
}) {
  const mx = useMatch();
  const [data, setData] = useState<{ scene: Scene; script: Script; source: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [done, setDone] = useState(false);
  const [resumeLeft, setResumeLeft] = useState<number | null>(null);
  const speech = useRef<{ cancel: () => void } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/explain", { method: "POST", signal: ctrl.signal, body: JSON.stringify({ bundleId: mx.id, momentId: moment.id, ...prefs, known }) })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setData)
      .catch((e) => { if ((e as Error)?.name !== "AbortError") setFailed(true); });
    return () => ctrl.abort();
    // the script is fetched once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moment.id]);

  const steps = data?.script.steps ?? [];
  const finish = useCallback(() => {
    setDone(true); setPlaying(false);
    onLearned(moment.concept);
  }, [moment.concept, onLearned]);

  useEffect(() => {
    if (!data || !playing || done) return;
    const s = steps[step];
    if (!s) return;
    let live = true, cancel = () => {};
    const voice = voiceOf(prefs);
    // in an Indian language the line is translated first; the next one is fetched while this one plays
    void translateNow(s.say, prefs.tongue).then((line) => {
      if (!live) return;
      const sp = speak(line, voice, muted);
      speech.current = sp; cancel = sp.cancel;
      const after = steps[step + 1];
      if (after && !muted) void translateNow(after.say, prefs.tongue).then((l) => preload(l, voice));
      sp.done.then(() => {
        if (!live) return;
        if (step < steps.length - 1) setTimeout(() => live && setStep((i) => i + 1), 350);
        else finish();
      });
    });
    return () => { live = false; cancel(); };
    // prefs is read for its language only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, step, playing, muted, done, prefs.lang, prefs.tongue, steps, finish]);

  const next = useCallback(() => { speech.current?.cancel(); if (step < steps.length - 1) setStep(step + 1); else finish(); }, [step, steps.length, finish]);
  const prev = useCallback(() => { speech.current?.cancel(); setDone(false); setStep(Math.max(0, step - 1)); }, [step]);
  const replay = () => { setDone(false); setStep(0); setPlaying(true); };

  // Auto-resume the match 5s after the walkthrough finishes (cancels if user replays, steps back, or opens a PlayerCard)
  useEffect(() => {
    if (!done || suspended) {
      setResumeLeft(null);
      return;
    }
    const start = performance.now();
    setResumeLeft(Math.ceil(AUTO_RESUME_MS / 1000));
    const tick = setInterval(() => {
      const rem = Math.max(0, AUTO_RESUME_MS - (performance.now() - start));
      setResumeLeft(Math.ceil(rem / 1000));
    }, 200);
    const timer = setTimeout(() => onCloseRef.current(), AUTO_RESUME_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, [done, suspended]);

  useEffect(() => () => stopSpeech(), []);
  useEffect(() => {
    if (suspended) return;
    const k = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
      else if (e.key === " ") { e.preventDefault(); e.stopPropagation(); setPlaying((p) => !p); }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [suspended, onClose, next, prev]);

  const visible = useMemo(() => new Set(steps.slice(0, step + 1).flatMap((s) => s.show)), [steps, step]);
  const focus = steps[step]?.focus ?? null;
  const caption = useTr(steps[step]?.say ?? "", prefs.tongue);
  const attack: Team = data?.scene.attack ?? moment.team ?? "home";
  const hi = prefs.lang === "hi";
  const view = data ? viewFor(data.scene) : null;

  return (
    <motion.div
      role="dialog" aria-modal="true" aria-label="Explain it"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col bg-black lg:absolute lg:rounded-xl"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-3">
        <div className="min-w-0">
          <p className="label flex flex-wrap items-center gap-2">
            <span>Explain it · {CONCEPTS[moment.concept].name}</span>
            {auto && (
              <span className="rounded-full bg-heat/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-heat">
                {hi ? "Naya rule" : "New rule"}
              </span>
            )}
            {data && data.scene.quality !== "real" && (
              <span className="rounded-full border border-white/25 px-2 py-0.5 normal-case tracking-normal text-chalk/85">
                {data.scene.quality === "approx" ? (hi ? "video se andaaza" : "reconstructed from video") : (hi ? "sirf illustration" : "illustration")}
              </span>
            )}
          </p>
          <h3 className="display truncate text-2xl font-extrabold leading-tight sm:text-[30px]">{data?.script.title ?? (hi ? "Ek second..." : "Setting up the board...")}</h3>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {auto && onDisableAuto && (
            <button
              type="button"
              onClick={() => { onDisableAuto(); onClose(); }}
              className="hidden h-9 items-center rounded-full border border-white/15 px-3 text-xs font-medium text-mist transition hover:border-white/35 hover:text-chalk sm:inline-flex"
            >
              {hi ? "Auto-pause band karo" : "Don't auto-pause"}
            </button>
          )}
          <button onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-lg hover:bg-white/20" aria-label="Close and resume video">✕</button>
        </div>
      </div>

      <div className="relative mx-auto min-h-0 w-full max-w-4xl flex-1 px-3 py-2">
        {!data && !failed && <div className="size-full animate-pulse-soft rounded-xl bg-turf-2" />}
        {failed && <p className="grid size-full place-items-center text-center text-mist">{hi ? "Abhi board load nahi hua. Video wapas chalate hain." : "Couldn't set up the board this time. Close to carry on watching."}</p>}
        {data && (
          <Pitch view={view!} className="rounded-xl">
            {Object.entries(data.scene.elements).map(([id, el]) => (
              <AnimatePresence key={id}>
                {visible.has(id) && <Element el={el} id={id} focus={focus === id} attack={attack} onPlayer={onPlayer} vb={view!.split(" ").map(Number)} name={mx.short} />}
              </AnimatePresence>
            ))}
          </Pitch>
        )}
      </div>

      <div className="px-4 pb-4">
        <div className="mx-auto max-w-3xl">
          <AnimatePresence mode="wait">
            {done ? (
              <motion.div key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-2 text-center">
                <motion.span initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}
                  className="rounded-full bg-chalk px-3.5 py-1 text-sm font-semibold text-black">
                  {hi ? "Fan Dex mein add" : "Added to your Fan Dex"}: {CONCEPTS[moment.concept].name}
                </motion.span>
                <p className="serif text-xl leading-snug sm:text-2xl">{data?.script.takeaway}</p>
              </motion.div>
            ) : (
              <motion.p key={step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} aria-live="polite"
                className="serif min-h-14 text-center text-xl leading-snug sm:text-[26px]">
                {caption}
              </motion.p>
            )}
          </AnimatePresence>
          <div className="mt-3 flex items-center justify-center gap-2">
            <Ctrl onClick={prev} label="Previous step" disabled={step === 0 && !done}>‹</Ctrl>
            {done
              ? <Ctrl onClick={replay} label="Replay" wide>{hi ? "Phir se" : "Replay"}</Ctrl>
              : <Ctrl onClick={() => setPlaying((p) => !p)} label={playing ? "Pause" : "Play"} wide>{playing ? "Pause" : "Play"}</Ctrl>}
            <Ctrl onClick={next} label="Next step" disabled={done}>›</Ctrl>
            <Ctrl onClick={() => onMute(!muted)} label={muted ? "Unmute voice" : "Mute voice"} wide outline>{muted ? (hi ? "Awaaz on" : "Sound on") : (hi ? "Awaaz off" : "Sound off")}</Ctrl>
            <BackToMatchButton
              onClick={onClose}
              label={hi ? "Match pe wapas" : "Back to match"}
              counting={done && !suspended}
              secondsLeft={resumeLeft}
            />
          </div>
          <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
            {steps.map((_, i) => <span key={i} className={`size-2 rounded-full transition-colors ${i <= step ? "bg-chalk" : "bg-white/20"}`} />)}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

/** Frame the elements that matter (not the whole crowd), keeping the pitch's aspect ratio. */
function viewFor(s: Scene): string {
  const pts: XY[] = [];
  for (const el of Object.values(s.elements)) {
    if (el.kind === "players" || el.kind === "meter") continue;
    if ("at" in el) pts.push(el.at);
    if (el.kind === "arrow") pts.push(el.from, el.to);
    if (el.kind === "chain") pts.push(...el.legs.flatMap((l) => [l.from, l.to]));
    if (el.kind === "zone") pts.push([102, 18], [120, 62]);
  }
  if (!pts.length) return "-3 -3 126 86";
  const x0 = Math.max(-3, Math.min(...pts.map((p) => p[0])) - 10);
  const w = Math.max(56, 123 - x0), h = (w * 86) / 126;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const y0 = Math.min(Math.max(-3, cy - h / 2), 83 - h);
  return `${(123 - w).toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
}

function Ctrl({ children, onClick, label, disabled, wide, accent, outline }: { children: React.ReactNode; onClick: () => void; label: string; disabled?: boolean; wide?: boolean; accent?: boolean; outline?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className={`grid h-11 place-items-center rounded-full text-sm font-semibold transition disabled:opacity-30 ${wide ? "px-4" : "w-11 text-lg"} ${accent ? "bg-chalk text-black hover:bg-white" : outline ? "border border-white/25 hover:border-white/50" : "bg-white/10 hover:bg-white/20"}`}>
      {children}
    </button>
  );
}

/** Back to match pill with an animated 5s perimeter countdown ring when auto-resuming. */
function BackToMatchButton({
  onClick,
  label,
  counting,
  secondsLeft,
}: {
  onClick: () => void;
  label: string;
  counting: boolean;
  secondsLeft: number | null;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={counting && secondsLeft != null ? `${label} in ${secondsLeft}s` : label}
      title={label}
      className="relative inline-flex h-11 items-center justify-center gap-1.5 overflow-hidden rounded-full bg-chalk px-4.5 text-sm font-semibold text-black transition hover:bg-white"
    >
      {/* Subtle 5s progress wash filling across the pill */}
      {counting && (
        <motion.span
          aria-hidden
          key="wash"
          className="pointer-events-none absolute inset-y-0 left-0 bg-heat/22"
          initial={{ width: "0%" }}
          animate={{ width: "100%" }}
          transition={{ duration: AUTO_RESUME_MS / 1000, ease: "linear" }}
        />
      )}

      {/* Animated SVG border loop sweeping around the pill perimeter */}
      {counting && (
        <svg
          aria-hidden
          viewBox="0 0 180 44"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <rect
            x="2"
            y="2"
            width="176"
            height="40"
            rx="20"
            ry="20"
            fill="none"
            stroke="rgba(0,0,0,0.12)"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
          />
          <motion.rect
            x="2"
            y="2"
            width="176"
            height="40"
            rx="20"
            ry="20"
            fill="none"
            stroke="#ff6b3d"
            strokeWidth="3.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: AUTO_RESUME_MS / 1000, ease: "linear" }}
          />
        </svg>
      )}

      <span className="relative z-10">{label}</span>
      {counting && secondsLeft != null && (
        <span className="relative z-10 font-mono text-xs font-bold tabular text-black/70">
          {secondsLeft}s
        </span>
      )}
    </button>
  );
}

const pop = { initial: { opacity: 0, scale: 0.4 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0 }, transition: { type: "spring" as const, stiffness: 260, damping: 18 } };

function Element({ el, id, focus, attack, onPlayer, vb, name }: { el: El; id: string; focus: boolean; attack: Team; onPlayer: (id: number) => void; vb?: number[]; name: (id: number) => string }) {
  const team = (side: "att" | "def"): Team => (side === "att" ? attack : attack === "home" ? "away" : "home");
  const fill = (side: "att" | "def") => TEAM_FILL[team(side)];
  switch (el.kind) {
    case "players":
      return (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: focus ? 1 : 0.85 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
          {el.dots.map((d, i) => (
            <circle key={i} cx={d.at[0]} cy={d.at[1]} r={1.25} fill={d.gk ? "#f1efe9" : fill(el.side)} stroke={d.gk ? "#fff" : TEAM_RING[team(el.side)]} strokeWidth={0.25}
              className={d.pl ? "cursor-pointer" : ""} onClick={() => d.pl && onPlayer(d.pl)}>
              {d.pl && <title>{name(d.pl)}</title>}
            </circle>
          ))}
        </motion.g>
      );
    case "dot":
      return (
        <motion.g {...pop} style={{ transformOrigin: `${el.at[0]}px ${el.at[1]}px` }} onClick={() => el.pl && onPlayer(el.pl)} className={el.pl ? "cursor-pointer" : ""}>
          {focus && <circle cx={el.at[0]} cy={el.at[1]} r={3.2} fill="none" stroke={TELE} strokeWidth={0.35} className="animate-pulse-soft" />}
          <circle cx={el.at[0]} cy={el.at[1]} r={el.ghost ? 1.5 : 1.7} fill={el.ghost ? "none" : el.gk ? "#f1efe9" : fill(el.side)}
            stroke={el.ghost ? TELE : el.gk ? "#fff" : TEAM_RING[team(el.side)]} strokeWidth={el.ghost ? 0.3 : 0.35} strokeDasharray={el.ghost ? "0.8 0.6" : undefined} />
          {el.label && <Label at={[el.at[0], el.at[1] - 3]} text={el.label} />}
        </motion.g>
      );
    case "ball":
      return <motion.circle {...pop} cx={el.at[0]} cy={el.at[1]} r={0.9} fill="#fff" stroke="#000" strokeWidth={0.15} />;
    case "ring":
      return (
        <motion.g {...pop} style={{ transformOrigin: `${el.at[0]}px ${el.at[1]}px` }}>
          <circle cx={el.at[0]} cy={el.at[1]} r={3} fill="color-mix(in srgb, var(--color-mark) 13%, transparent)" stroke={TELE} strokeWidth={0.4} />
          {el.label && <Label at={[el.at[0], el.at[1] + 5.2]} text={el.label} />}
        </motion.g>
      );
    case "arrow":
      return <Arrow from={el.from} to={el.to} dashed={el.dashed} id={id} />;
    case "chain":
      return (
        <g>
          {el.legs.map((l, i) => <Arrow key={i} from={l.from} to={l.to} id={`${id}${i}`} delay={i * 0.35} thin />)}
        </g>
      );
    case "vline":
      return (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <defs>
            <pattern id="ht-off" width={1.4} height={1.4} patternUnits="userSpaceOnUse"><circle cx={0.7} cy={0.7} r={0.42} fill={TELE} /></pattern>
            <linearGradient id="ht-off-fade" x1="0" x2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity={0.15} /></linearGradient>
            <mask id="ht-off-mask"><rect x={el.x} y={0} width={Math.max(0, 120 - el.x)} height={80} fill="url(#ht-off-fade)" /></mask>
          </defs>
          {/* the illegal side of the line, in halftone dots */}
          <motion.rect x={el.x} y={0} width={Math.max(0, 120 - el.x)} height={80} fill="url(#ht-off)" mask="url(#ht-off-mask)" initial={{ opacity: 0 }} animate={{ opacity: 0.75 }} transition={{ duration: 0.8, delay: 0.4 }} />
          <motion.line x1={el.x} x2={el.x} y1={0} y2={80} stroke={TELE} strokeWidth={0.4} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }} />
          {el.label && <Label at={[el.x, 3]} text={el.label} />}
        </motion.g>
      );
    case "gap":
      return (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <rect x={Math.min(el.from, el.to)} y={el.y - 1.6} width={Math.abs(el.to - el.from)} height={3.2} fill="color-mix(in srgb, var(--color-mark) 33%, transparent)" />
          <Label at={[(el.from + el.to) / 2, el.y + 5]} text={el.label} strong />
        </motion.g>
      );
    case "zone":
      return (
        <motion.rect initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} x={102} y={18} width={18} height={44}
          fill={el.inside ? "color-mix(in srgb, var(--color-mark) 18%, transparent)" : "color-mix(in srgb, var(--color-mark) 7%, transparent)"} stroke={TELE} strokeWidth={0.45} />
      );
    case "goalmouth":
      return <motion.circle {...pop} cx={Math.min(el.at[0], 120.6)} cy={el.at[1]} r={1.8} fill="none" stroke={TELE} strokeWidth={0.5} />;
    case "meter": {
      const w = 26, x = vb ? vb[0] + vb[2] - 29 : 92, y = vb ? vb[1] + vb[3] - 6.5 : 73.5;
      return (
        <motion.g initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          <rect x={x} y={y} width={w} height={4.6} rx={1.2} fill="#000000aa" />
          <rect x={x + 1} y={y + 2.7} width={w - 2} height={1} rx={0.5} fill="#ffffff33" />
          <motion.rect x={x + 1} y={y + 2.7} height={1} rx={0.5} fill={el.tone === "card" ? (el.value >= 1 ? "#ff6b3d" : "#f1efe9") : TELE}
            initial={{ width: 0 }} animate={{ width: (w - 2) * Math.min(1, el.value) }} transition={{ duration: 0.9, ease: "easeOut" }} />
          <text x={x + 1} y={y + 1.9} fontSize={1.7} fill="#fff" fontWeight={600}>{el.label}</text>
        </motion.g>
      );
    }
  }
}

function Arrow({ from, to, dashed, id, delay = 0, thin }: { from: XY; to: XY; dashed?: boolean; id: string; delay?: number; thin?: boolean }) {
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]), h = thin ? 1.2 : 1.8;
  const head = `M ${to[0]} ${to[1]} L ${to[0] - h * Math.cos(a - 0.45)} ${to[1] - h * Math.sin(a - 0.45)} L ${to[0] - h * Math.cos(a + 0.45)} ${to[1] - h * Math.sin(a + 0.45)} Z`;
  return (
    <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} key={id}>
      <motion.path d={`M ${from[0]} ${from[1]} L ${to[0]} ${to[1]}`} stroke={TELE} strokeWidth={thin ? 0.3 : 0.5} fill="none" strokeLinecap="round"
        strokeDasharray={dashed ? "1.2 0.9" : undefined} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, delay }} />
      <motion.path d={head} fill={TELE} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delay + 0.6 }} />
    </motion.g>
  );
}

function Label({ at, text, strong }: { at: XY; text: string; strong?: boolean }) {
  const w = text.length * 0.95 + 2.2;
  return (
    <g pointerEvents="none">
      <rect x={at[0] - w / 2} y={at[1] - 1.7} width={w} height={2.7} rx={0.8} fill={strong ? TELE : "#000000c0"} />
      <text x={at[0]} y={at[1] + 0.25} fontSize={1.75} textAnchor="middle" fill={strong ? "#000" : "#fff"} fontWeight={600}>{text}</text>
    </g>
  );
}
export type { Lang };

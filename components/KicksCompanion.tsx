"use client";
import { useEffect, useRef, useState } from "react";
import { Kicks, type KicksMood } from "@/components/Kicks";
import { onCelebrate, type Burst } from "@/components/Celebrate";
import { useViewerName } from "@/lib/viewer";
import { onVoiceState, type VoiceState } from "@/lib/voice";
import type { Lang, Moment } from "@/lib/types";

/**
 * Single master switch for Kicks across the watch experience.
 * Flip to `false` (or delete this file + the minimal imports in Watch.tsx & AskPanel.tsx)
 * to revert cleanly back to Rookie with zero side effects.
 */
export const KICKS_ENABLED = true;
export const COMPANION_NAME = KICKS_ENABLED ? "Kicks" : "Rookie";

function moodForBurst(b: Burst): { mood: KicksMood; en: string; hi: string } {
  switch (b.kind) {
    case "goal":
      return b.side === "them"
        ? { mood: "goal", en: b.who ? `${b.who} scores!` : "Goal!", hi: b.who ? `${b.who} ka goal!` : "Goal!" }
        : { mood: "goal", en: b.who ? `BOOM! ${b.who}!` : "GOAL!! What a moment!", hi: b.who ? `BOOM! ${b.who} ne daag diya!` : "GOAL!! Kya shot tha!" };
    case "card":
      return b.red
        ? { mood: "red_card", en: b.who ? `Red card for ${b.who}! Off!` : "Straight red! Sent off!", hi: b.who ? `${b.who} ko red card! Bahar!` : "Seedha red card!" }
        : { mood: "yellow_card", en: b.who ? `Yellow for ${b.who} — careful!` : "Booked! Yellow card.", hi: b.who ? `${b.who} ko yellow — sambhal ke!` : "Yellow card mil gaya." };
    case "offside":
      return { mood: "offside", en: "Flag's up — offside!", hi: "Flag uth gaya — offside!" };
    case "var":
      return { mood: "var", en: "Hold on — VAR is checking!", hi: "Ruko — VAR check chal raha hai!" };
    case "no_goal":
      return { mood: "var", en: "Ruled out! No goal.", hi: "Goal cancel ho gaya!" };
    case "penalty":
      return { mood: "talking", en: "Penalty! Big moment.", hi: "Penalty! Bada moment hai." };
    case "saved":
      return { mood: "goal", en: "What a save!", hi: "Kya save tha!" };
    case "chance":
      return { mood: "talking", en: "Oooh, so close!", hi: "Oooh, bas thoda sa reh gaya!" };
  }
}

function moodForMoment(m: Moment | null): KicksMood {
  if (!m) return "idle";
  if (m.type === "goal" || ((m.type === "penalty_kick" || m.type === "shootout_kick") && m.outcome === "Goal")) return "goal";
  if (m.type === "card") return m.card === "red" ? "red_card" : "yellow_card";
  if (m.type === "offside") return "offside";
  if (m.type === "var_check") return "var";
  return "idle";
}

/**
 * In-flow companion strip for the Watch right rail (shown on Moments/Fantasy; hides on Ask
 * so Kicks appears front-and-center inside the Ask panel instead of duplicating).
 */
export function KicksRailCard({
  lang,
  hidden = false,
  onAsk,
}: {
  lang: Lang;
  hidden?: boolean;
  onAsk?: () => void;
}) {
  const [reaction, setReaction] = useState<{ mood: KicksMood; line: string } | null>(null);
  const [voice, setVoice] = useState<VoiceState>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hi = lang === "hi";
  const name = useViewerName();
  const to = name ? `, ${name}` : "";

  useEffect(() => {
    if (!KICKS_ENABLED) return;
    const offCelebrate = onCelebrate((b) => {
      const next = moodForBurst(b);
      setReaction({ mood: next.mood, line: hi ? next.hi : next.en });
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setReaction(null), b.kind === "goal" ? 3800 : 3200);
    });
    const offVoice = onVoiceState(setVoice);
    return () => {
      offCelebrate();
      offVoice();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [hi]);

  if (!KICKS_ENABLED || hidden) return null;

  const mood: KicksMood =
    voice === "listening"
      ? "listening"
      : voice === "speaking"
        ? "talking"
        : reaction?.mood ?? "idle";

  const status =
    voice === "listening"
      ? hi ? `Sun raha hoon${to}, bolo!` : `All ears${to}. Ask away!`
      : voice === "speaking"
        ? hi ? "Live bol raha hoon..." : "Calling the play..."
        : reaction?.line ?? (hi ? `Saath dekh raha hoon${to}. Kuch bhi poocho` : `Watching with you${to}. Click to ask anything`);

  return (
    <button
      type="button"
      onClick={onAsk}
      className="flex w-full shrink-0 items-center gap-3 rounded-xl border hair bg-turf px-3 py-1.5 text-left transition hover:border-white/30"
    >
      <Kicks mood={mood} size={58} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="display text-lg font-extrabold leading-none text-chalk">Kicks</span>
          <span className="rounded-full border hair bg-black/60 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-mist">
            {mood === "idle" ? (hi ? "live" : "watching") : mood.replace("_", " ")}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[13px] text-mist">{status}</p>
      </div>
    </button>
  );
}

/**
 * Live Kicks buddy rendered directly inside AskPanel on BOTH desktop & mobile.
 * Reacts to mic listening, streaming/spoken replies, live bursts, and recent moments.
 */
export function KicksAskBuddy({
  listening,
  talking,
  last,
  lang,
  compact = false,
}: {
  listening: boolean;
  talking: boolean;
  last: Moment | null;
  lang: Lang;
  compact?: boolean;
}) {
  const [recentMood, setRecentMood] = useState<KicksMood>("idle");
  const [burstLine, setBurstLine] = useState<string | null>(null);
  const lastIdRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hi = lang === "hi";
  const name = useViewerName();
  const to = name ? `, ${name}` : "";

  useEffect(() => {
    if (!KICKS_ENABLED) return;
    const offCelebrate = onCelebrate((b) => {
      const next = moodForBurst(b);
      setRecentMood(next.mood);
      setBurstLine(hi ? next.hi : next.en);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setRecentMood("idle");
        setBurstLine(null);
      }, b.kind === "goal" ? 3800 : 3200);
    });
    return () => {
      offCelebrate();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [hi]);

  useEffect(() => {
    if (!KICKS_ENABLED || !last || last.id === lastIdRef.current) return;
    lastIdRef.current = last.id;
    const m = moodForMoment(last);
    if (m === "idle") return;
    setRecentMood(m);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setRecentMood("idle"), 3400);
  }, [last]);

  if (!KICKS_ENABLED) return null;

  const mood: KicksMood = listening ? "listening" : talking ? "talking" : recentMood;
  const status = listening
    ? hi ? `Sun raha hoon${to}, bolo!` : `All ears${to}. Ask away!`
    : talking
      ? hi ? "Samjha raha hoon..." : "Breaking it down..."
      : burstLine ?? (hi ? `Saath dekh raha hoon${to} · koi spoiler nahi` : `Watching with you${to} · no spoilers`);

  return (
    <div className={`mb-2.5 flex shrink-0 items-center gap-3 rounded-xl border hair bg-turf px-3.5 ${compact ? "py-1.5" : "py-2.5"}`}>
      <Kicks mood={mood} size={compact ? 60 : 78} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`display font-extrabold leading-none text-chalk ${compact ? "text-xl" : "text-2xl"}`}>Kicks</span>
          <span className="rounded-full border hair bg-black/60 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-mist">
            {mood === "idle" ? (hi ? "ready" : "watching") : mood.replace("_", " ")}
          </span>
        </div>
        <p className="mt-1 text-[13.5px] leading-snug text-mist">{status}</p>
      </div>
    </div>
  );
}

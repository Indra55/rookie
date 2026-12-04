"use client";
import { motion } from "motion/react";
import type { MatchInfo } from "@/lib/bundle";
import { TONGUES } from "@/lib/tongues";
import { useSarvam } from "@/lib/voice";
import type { Lang, Level, Prefs, Support } from "@/lib/types";

/** Supporting: the match's two teams plus Neutral. */
const teamsOf = (m: Pick<MatchInfo, "home" | "away">): { id: Support; label: string; sub: string; swatch: string }[] => [
  { id: "home", label: m.home.name, sub: m.home.sub ?? "Home side", swatch: "var(--color-home)" },
  { id: "away", label: m.away.name, sub: m.away.sub ?? "Away side", swatch: "var(--color-away)" },
  { id: "NEU", label: "Neutral", sub: "Just here for it", swatch: "var(--color-mist)" },
];
const LEVELS: { id: Level; label: string; sub: string }[] = [
  { id: "new", label: "Never watched", sub: "Explain everything" },
  { id: "basics", label: "Know the basics", sub: "Skip the obvious" },
  { id: "pro", label: "I get it", sub: "Give me the angle" },
];
const LANGS: { id: Lang; label: string; sub: string }[] = [
  { id: "en", label: "English", sub: "Plain and simple" },
  { id: "hi", label: "Hinglish", sub: "Jaise dost baat karte hain" },
];

/** `match` absent (the landing page): only level and language, since support is chosen per match. */
export function Setup({ prefs, onChange, match, compact = false }: { prefs: Prefs; onChange: (p: Partial<Prefs>) => void; match?: Pick<MatchInfo, "home" | "away">; compact?: boolean }) {
  const n = match ? 1 : 0;
  // Indian languages need Sarvam for translation and voice: only offered when it is switched on
  const indic = useSarvam();
  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>
      {match && (
        <Group n={1} title="Supporting" compact={compact}>
          {teamsOf(match).map((t) => <Choice key={t.id} on={prefs.team === t.id} onClick={() => onChange({ team: t.id })} label={t.label} sub={t.sub} swatch={t.swatch} />)}
        </Group>
      )}
      <Group n={n + 1} title="Your level" compact={compact}>
        {LEVELS.map((l) => <Choice key={l.id} on={prefs.level === l.id} onClick={() => onChange({ level: l.id })} label={l.label} sub={l.sub} />)}
      </Group>
      <Group n={n + 2} title="Language" compact={compact}>
        {LANGS.map((l) => <Choice key={l.id} on={prefs.lang === l.id && !prefs.tongue} onClick={() => onChange({ lang: l.id, tongue: undefined })} label={l.label} sub={l.sub} />)}
        {indic && TONGUES.map((t) => <Choice key={t.code} on={prefs.tongue === t.code} onClick={() => onChange({ lang: "en", tongue: t.code })} label={t.name} sub={`${t.en} · read and spoken`} />)}
      </Group>
    </div>
  );
}

function Group({ n, title, children, compact }: { n: number; title: string; children: React.ReactNode; compact: boolean }) {
  return (
    <fieldset>
      <legend className="label mb-2">{!compact && <span className="mr-2 text-chalk">0{n}</span>}{title}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</div>
    </fieldset>
  );
}

function Choice({ on, onClick, label, sub, swatch }: { on: boolean; onClick: () => void; label: string; sub: string; swatch?: string }) {
  return (
    <motion.button
      type="button" whileTap={{ scale: 0.98 }} onClick={onClick} aria-pressed={on}
      className={`min-h-14 rounded-xl border px-3 py-2.5 text-left transition-colors ${on ? "border-transparent bg-chalk text-black" : "border-white/15 hover:border-white/35"}`}
    >
      <span className="flex items-center gap-2 text-[15px] font-semibold leading-tight">
        {swatch && <i className="block size-2 rounded-full" style={{ background: swatch }} />}{label}
      </span>
      <span className={`block text-xs ${on ? "text-black/60" : "text-mist"}`}>{sub}</span>
    </motion.button>
  );
}

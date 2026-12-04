"use client";
import { stakesAt } from "@/lib/stakes";
import { useMatch } from "@/lib/useMatch";
import { useTr } from "@/lib/voice";
import type { MatchState, Prefs } from "@/lib/types";

export function StakesPanel({ state, prefs }: { state: MatchState; prefs: Prefs; known?: string[] }) {
  // Stakes are pure facts (score, minutes left, what each side needs) that change every minute,
  // so code writes them. An AI rewrite here went stale within a minute and made the panel flicker.
  const mx = useMatch();
  const st = stakesAt(mx, state, prefs.lang);
  const line = useTr(st.line, prefs.tongue), next = useTr(st.next, prefs.tongue);
  return (
    <section aria-label="What happens next">
      <p className="label">{prefs.lang === "hi" ? "Ab kya daav pe hai" : "At stake"}</p>
      <p className="mt-1 text-[15px] font-medium leading-snug">{line}</p>
      <p className="mt-0.5 text-xs text-mist">{next}</p>
    </section>
  );
}

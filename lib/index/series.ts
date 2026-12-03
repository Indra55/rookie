import { isGoal } from "../state";
import type { Moment } from "../types";

/**
 * Tension (0..1) and momentum (-1 away .. 1 home) per minute, like scripts/build_series.py but from moments only:
 * an indexed match has no shot-by-shot xG or passes, so momentum is coarse and labelled "based on key moments".
 */
const SPIKE: Partial<Record<Moment["type"], number>> = { goal: 1, penalty_kick: 0.9, penalty_awarded: 0.9, shootout_kick: 0.6, var_check: 0.6, big_save: 0.5, big_chance: 0.4, card: 0.2, offside: 0.1 };
const PUSH: Partial<Record<Moment["type"], number>> = { goal: 3, penalty_kick: 2.5, penalty_awarded: 2, big_chance: 1, big_save: 1, offside: 0.5 };

export function buildSeries(moments: Moment[], total: number, shootoutFrom: number | null): { tension: number[]; momentum: number[] } {
  const n = Math.max(1, Math.ceil(total / 60));
  const goals = moments.filter((m) => isGoal(m) && m.period < 5);
  const tension: number[] = [], momentum: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 1) * 60;
    const diff = Math.abs(goals.filter((g) => g.matchT <= t).reduce((s, g) => s + (g.team === "home" ? 1 : -1), 0));
    const close = ({ 0: 1, 1: 0.75, 2: 0.3 } as Record<number, number>)[diff] ?? 0.1;
    const late = Math.min(t / total, 1) ** 1.5;
    const hit = moments.reduce((s, m) => (t - m.matchT >= 0 && t - m.matchT < 600 ? s + (SPIKE[m.type] ?? 0) * Math.exp(-(t - m.matchT) / 120) : s), 0);
    let raw = 0.45 * close * (0.35 + 0.65 * late) + 0.2 * late + 0.45 * Math.min(hit, 1.5);
    if (shootoutFrom != null && t > shootoutFrom) raw = Math.max(raw, 1.05);
    tension.push(raw);
    // who did the attacking in the last ten minutes, by key moments: a save counts for the side that shot
    const push = { home: 0, away: 0 };
    for (const m of moments) {
      if (m.period === 5 || !m.team || !(t - 600 < m.matchT && m.matchT <= t)) continue;
      const w = PUSH[m.type] ?? 0;
      // an own goal still came from the scoring side's pressure, near enough
      push[m.team] += w;
    }
    const tot = push.home + push.away;
    momentum.push(tot ? Math.round(((push.home - push.away) / tot) * 1000) / 1000 : 0);
  }
  const lo = Math.min(...tension), hi = Math.max(...tension);
  return { tension: tension.map((v) => (hi > lo ? Math.round(((v - lo) / (hi - lo)) * 1000) / 1000 : 0.2)), momentum };
}

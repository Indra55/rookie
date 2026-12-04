"use client";
import { useSyncExternalStore } from "react";
import type { ConceptId } from "@/config/concepts";
import type { Tongue } from "./tongues";
import type { Lang, Level, Prefs, Support } from "./types";

export interface Known { count: number; at: number; matchT: number }
export interface Call { momentId: string; pick: string; right: boolean; bundleId?: string }
/**
 * Level, language and what you've learned follow you across matches. Who you support is per match,
 * so it lives in `support` by bundle id.
 */
export interface Profile {
  ready: boolean; prefs: { level: Level; lang: Lang; tongue?: Tongue }; support: Record<string, Support>;
  /** Stadium sounds and celebrations, and Rookie reading each big moment out. */
  sound?: boolean; commentary?: boolean;
  known: Partial<Record<ConceptId, Known>>; calls: Call[]; muted: boolean;
}

const KEY = "rookie.v1";
const EMPTY: Profile = { ready: false, prefs: { level: "new", lang: "en" }, support: {}, known: {}, calls: [], muted: false };
let cur: Profile = EMPTY, loaded = false;
const subs = new Set<() => void>();

/** Profiles saved before "Any match" stored one team, as ARG or FRA. That was always the featured final. */
function migrate(raw: Record<string, unknown>): Profile {
  const p = { ...EMPTY, ...raw } as Profile & { prefs: Prefs | Profile["prefs"] };
  const old = (p.prefs as Partial<Prefs>).team as string | undefined;
  const support = { ...(p.support ?? {}) };
  if (old && !("featured" in support)) support.featured = old === "ARG" ? "home" : old === "FRA" ? "away" : "NEU";
  return { ...p, prefs: { level: p.prefs.level ?? "new", lang: p.prefs.lang ?? "en", tongue: (p.prefs as Profile["prefs"]).tongue }, support, calls: (p.calls ?? []).map((c) => ({ bundleId: "featured", ...c })) };
}

function load() {
  loaded = true;
  try { const raw = localStorage.getItem(KEY); if (raw) cur = migrate(JSON.parse(raw)); } catch { /* private mode: state lives in memory */ }
}
export function update(fn: (p: Profile) => Profile) {
  if (!loaded) load();
  cur = fn(cur);
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* same */ }
  subs.forEach((s) => s());
}
export function useProfile(): Profile {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => { if (!loaded) load(); return cur; }, () => EMPTY);
}
/** The prefs the rest of the app uses, for one match. */
export const prefsFor = (p: Profile, bundleId: string): Prefs => ({ ...p.prefs, team: p.support[bundleId] ?? "NEU" });
export const setPrefs = (prefs: Partial<Prefs>, bundleId?: string) => update((p) => ({
  ...p, ready: true,
  prefs: { level: prefs.level ?? p.prefs.level, lang: prefs.lang ?? p.prefs.lang, tongue: "tongue" in prefs ? prefs.tongue : p.prefs.tongue },
  support: bundleId && prefs.team ? { ...p.support, [bundleId]: prefs.team } : bundleId && !(bundleId in p.support) ? { ...p.support, [bundleId]: "NEU" } : p.support,
}));
export const setMuted = (muted: boolean) => update((p) => ({ ...p, muted }));
export const setSound = (sound: boolean) => update((p) => ({ ...p, sound }));
export const setCommentary = (commentary: boolean) => update((p) => ({ ...p, commentary }));
/** Returns true the first time a concept is learned. */
export function learn(c: ConceptId, matchT: number): boolean {
  const first = !cur.known[c];
  update((p) => ({ ...p, known: { ...p.known, [c]: { count: (p.known[c]?.count ?? 0) + 1, at: p.known[c]?.at ?? Date.now(), matchT: p.known[c]?.matchT ?? matchT } } }));
  return first;
}
export const recordCall = (c: Call) => update((p) => ({ ...p, calls: [...p.calls.filter((x) => !(x.momentId === c.momentId && x.bundleId === c.bundleId)), c] }));
export const resetSession = () => update((p) => ({ ...p, known: {}, calls: [] }));

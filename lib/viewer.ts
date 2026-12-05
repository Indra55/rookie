"use client";
import { useSyncExternalStore } from "react";

/**
 * The viewer's first name, typed into the match menu or the name gate. Kept in localStorage; every
 * component that shows it re-renders the moment it's saved or changed.
 */
const KEY = "rookie.name";
const EVENT = "rookie:name";
let memName: string | null = null;

export const savedName = (): string | null => {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem(KEY) ?? memName; } catch { return memName; }
};

export function saveName(name: string) {
  memName = name;
  try { localStorage.setItem(KEY, name); } catch { /* private browsing / restricted storage */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb); // another tab
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); };
};

/** The name, or null before it's known (and always on the server). */
export const useViewerName = () => useSyncExternalStore(subscribe, savedName, () => null);

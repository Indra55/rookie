"use client";
import { useSyncExternalStore } from "react";

/**
 * The viewer's first name, typed into the match menu or the name gate. Kept in localStorage; every
 * component that shows it re-renders the moment it's saved or changed.
 */
const KEY = "rookie.name";
const EVENT = "rookie:name";

export const savedName = (): string | null => (typeof window === "undefined" ? null : localStorage.getItem(KEY));

export function saveName(name: string) {
  localStorage.setItem(KEY, name);
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb); // another tab
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); };
};

/** The name, or null before it's known (and always on the server). */
export const useViewerName = () => useSyncExternalStore(subscribe, savedName, () => null);

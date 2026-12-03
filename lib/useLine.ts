"use client";
import { useEffect, useState } from "react";

const mem = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();

/** Show `fallback` at once, swap in the AI line when it lands. Never blocks, never throws. */
export function useAiText(route: string, body: Record<string, unknown> | null, fallback: string, field = "line"): { text: string; ai: boolean } {
  // `text` is a string for one-liners; for the recap it is the route's array, passed through as is
  const key = body ? route + JSON.stringify(body) : "";
  const [got, setGot] = useState<{ key: string; text: string } | null>(null);
  useEffect(() => {
    if (!body) return;
    let live = true;
    const hit = mem.get(key);
    if (hit) { setGot({ key, text: hit }); return; }
    let p = inflight.get(key);
    if (!p) {
      p = fetch(route, { method: "POST", body: JSON.stringify(body) })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => (j && j.source !== "template" && (typeof j[field] === "string" || Array.isArray(j[field])) && j[field]?.length ? (j[field] as string) : null))
        .catch(() => null)
        .finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    p.then((t) => { if (t) mem.set(key, t); if (live && t) setGot({ key, text: t }); });
    return () => { live = false; };
    // key captures body
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return got && got.key === key ? { text: got.text, ai: true } : { text: fallback, ai: false };
}

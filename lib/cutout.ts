"use client";
import { useEffect, useState } from "react";
import type { Match } from "./match";
import type { Player } from "./types";

/** API-Football's player photo, when we know the player's id there. */
export function photoOf(mx: Match, p: Player | undefined): string | null {
  if (!p) return null;
  const af = p.af ?? (mx.info.source === "youtube" && mx.info.verified && mx.info.provider !== "espn" && p.id > 0 ? p.id : undefined);
  return af ? `https://media.api-sports.io/football/players/${af}.png` : null;
}

const done = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();

/**
 * The photos are head-and-shoulders on flat white. Clear the white that touches the top and sides (never the
 * bottom, where a white shirt meets the edge), so the head stands on its own like a sticker.
 */
function cut(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const w = img.naturalWidth, h = img.naturalHeight;
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, w, h), px = d.data;
        const whiteish = (i: number) => { const r = px[i], gg = px[i + 1], b = px[i + 2]; return r > 236 && gg > 236 && b > 236 && Math.max(r, gg, b) - Math.min(r, gg, b) < 16; };
        const seen = new Uint8Array(w * h), stack: number[] = [];
        // the fill stops above the bottom fifth: a white kit touching the background would otherwise be erased with it
        const floor = Math.floor(h * 0.78);
        const push = (x: number, y: number) => { const k = y * w + x; if (y <= floor && !seen[k] && whiteish(k * 4)) { seen[k] = 1; stack.push(k); } };
        for (let x = 0; x < w; x++) push(x, 0);
        for (let y = 0; y < h * 0.8; y++) { push(0, y); push(w - 1, y); }
        while (stack.length) {
          const k = stack.pop()!, x = k % w, y = (k - x) / w;
          px[k * 4 + 3] = 0;
          if (x > 0) push(x - 1, y);
          if (x < w - 1) push(x + 1, y);
          if (y > 0) push(x, y - 1);
          if (y < h - 1) push(x, y + 1);
        }
        // soften the edge: light pixels next to the cleared area become half see-through
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const k = y * w + x;
          if (seen[k]) continue;
          if (seen[k - 1] || seen[k + 1] || seen[k - w] || seen[k + w]) {
            const i = k * 4, lum = (px[i] + px[i + 1] + px[i + 2]) / 3;
            if (lum > 200) px[i + 3] = Math.round(255 * (1 - (lum - 200) / 70));
          }
        }
        g.putImageData(d, 0, 0);
        resolve(c.toDataURL("image/png"));
      } catch { resolve(null); }
    };
    img.src = url;
  });
}

/** The cut-out photo as a data URL, or null while it loads or when there is none. */
export function useCutout(url: string | null): string | null {
  const [got, setGot] = useState<{ url: string; src: string | null } | null>(null);
  useEffect(() => {
    if (!url || done.has(url)) return;
    let live = true;
    let p = pending.get(url);
    if (!p) { p = cut(url).then((s) => { done.set(url, s); pending.delete(url); return s; }); pending.set(url, p); }
    p.then((src) => { if (live) setGot({ url, src }); });
    return () => { live = false; };
  }, [url]);
  if (!url) return null;
  if (done.has(url)) return done.get(url)!;
  return got?.url === url ? got.src : null;
}

import type { CSSProperties } from "react";
import type { MatchInfo } from "./bundle";

/** Team colours are only as good as the source (Gemini reads kits off the video), so check them before use. */
type RGB = [number, number, number];
const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export function parseHex(hex: string): RGB | null {
  const m = HEX.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}
const toHex = (c: RGB) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
/** WCAG relative luminance. */
export function luminance([r, g, b]: RGB): number {
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export const contrast = (a: RGB, b: RGB) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const BLACK: RGB = [0, 0, 0], WHITE: RGB = [255, 255, 255];
/** Text on a team colour: whichever of black or white reads better. */
export const inkFor = (c: RGB) => (contrast(c, BLACK) >= contrast(c, WHITE) ? "#000000" : "#ffffff");
const distance = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;

const FALLBACK: [RGB, RGB] = [[0xe8, 0x4a, 0x3c], [0x5a, 0x78, 0xff]];

/**
 * Two usable team colours on the black UI. A kit too dark to see on black is lifted towards white
 * (and gets a white outline); two kits that look alike keep home and swap away for a contrasting fallback.
 */
export function teamColors(home: string, away: string): { home: string; away: string; homeInk: string; awayInk: string; homeRing: string; awayRing: string } {
  let h = parseHex(home) ?? FALLBACK[0], a = parseHex(away) ?? FALLBACK[1];
  if (distance(h, a) < 90) a = FALLBACK.reduce((best, c) => (distance(c, h) > distance(best, h) ? c : best), FALLBACK[1]);
  const lift = (c: RGB) => { let x = c; for (let i = 0; i < 8 && contrast(x, BLACK) < 3; i++) x = mix(x, WHITE, 0.2); return x; };
  // a kit that had to be lifted keeps a white outline; a near-white kit gets a black one so it doesn't melt into white marks
  const ring = (orig: RGB) => (contrast(orig, BLACK) < 3 ? "#ffffff" : contrast(orig, WHITE) < 1.3 ? "#000000" : "#ffffff");
  const [hh, aa] = [lift(h), lift(a)];
  return { home: toHex(hh), away: toHex(aa), homeInk: inkFor(hh), awayInk: inkFor(aa), homeRing: ring(h), awayRing: ring(a) };
}

/** CSS variables for the watch page root. */
export function teamStyle(info: Pick<MatchInfo, "home" | "away">): CSSProperties {
  const c = teamColors(info.home.color, info.away.color);
  return {
    ["--color-home" as string]: c.home, ["--color-away" as string]: c.away,
    ["--color-home-ink" as string]: c.homeInk, ["--color-away-ink" as string]: c.awayInk,
    ["--color-home-ring" as string]: c.homeRing, ["--color-away-ring" as string]: c.awayRing,
  };
}

import type { PitchStyle } from "../MiniPitch";

export type ThemeId = "scoreboard" | "report" | "onair" | "frost" | "volt" | "riso" | "halftone";

export type Theme = {
  id: ThemeId; letter: string; name: string; ref: string; line: string;
  swatches: [string, string][];
  type: { head: string; body: string; label: string };
  pitch: PitchStyle; bare: boolean;
  beat: "line" | "dots" | "bars";
};

const dark = (o: Partial<PitchStyle>): PitchStyle => ({ bg: "#0e1310", a: "#121a15", b: "#101612", line: "#e9e7e0", lineOpacity: 0.35, arg: "#75aadb", fra: "#4f6dff", gk: "#d9d6cc", mark: "#ffd84a", ring: "#0b0c0c", ...o });

export const THEMES: Theme[] = [
  {
    id: "scoreboard", letter: "A", name: "Scoreboard", ref: "Apple Sports", line: "Calm and polished. One font at two widths, a faint wash of your team's colour, no boxes.",
    swatches: [["#0a0a0a", "Ink"], ["#f2f1ed", "Paper"], ["#a3a29c", "Grey"], ["#75aadb", "Argentina"], ["#4f6dff", "France"], ["#ffd84a", "Pitch drawings"]],
    type: { head: "Archivo condensed 700", body: "Archivo 400", label: "Archivo 500, 12px" },
    pitch: dark({}), bare: false, beat: "line",
  },
  {
    id: "report", letter: "B", name: "Match report", ref: "The Athletic, NYT live blogs", line: "Light and printed. Serif headlines and explanations, red only for minutes and live.",
    swatches: [["#f4f1ea", "Paper"], ["#16140f", "Ink"], ["#5f5a50", "Grey"], ["#3b7fc0", "Argentina"], ["#1d2f7a", "France"], ["#c8102e", "Red"]],
    type: { head: "Newsreader 600", body: "Newsreader 400", label: "Archivo 600 caps" },
    pitch: { bg: "#e9e5da", a: "#e4dfd3", b: "#e9e5da", line: "#1a1813", lineOpacity: 0.35, arg: "#3b7fc0", fra: "#1d2f7a", gk: "#8a857a", mark: "#c8102e", ring: "#f4f1ea" }, bare: false, beat: "line",
  },
  {
    id: "onair", letter: "C", name: "On air", ref: "Premier League TV graphics", line: "Broadcast graphics. Hard edges, flat blocks, huge condensed capitals, a monospace data strip.",
    swatches: [["#0a120e", "Pitch black"], ["#f5f5f2", "White"], ["#93a198", "Grey"], ["#75aadb", "Argentina"], ["#2f4bff", "France"], ["#ff5a1f", "Signal"]],
    type: { head: "Archivo condensed 900 caps", body: "Archivo 400", label: "IBM Plex Mono caps" },
    pitch: dark({ bg: "#0c1a12", a: "#10231a", b: "#0d1e15", line: "#ffffff", lineOpacity: 0.4, fra: "#3d5cff", ring: "#0a120e" }), bare: false, beat: "bars",
  },
  {
    id: "frost", letter: "D", name: "Frost", ref: "your glass image", line: "A drifting gradient as the room, one sheet of frosted glass, thin uppercase type.",
    swatches: [["#4f77a8", "Steel blue"], ["#e3e9ef", "Mist"], ["#e06a43", "Coral heat"], ["#121722", "Ink"], ["#9fd2f5", "Argentina"], ["#2a47c9", "France"]],
    type: { head: "Archivo 400 caps", body: "Archivo 400", label: "Archivo 400 caps, 11px" },
    pitch: { bg: "", a: "", b: "", line: "#ffffff", lineOpacity: 0.75, arg: "#9fd2f5", fra: "#2a47c9", gk: "#ffffff", mark: "#ffffff", ring: "#ffffff" }, bare: true, beat: "line",
  },
  {
    id: "volt", letter: "E", name: "Volt", ref: "your Nike image", line: "The page is the pitch. Mown stripes, a moving blue light, heavy grain, tight lowercase volt type.",
    swatches: [["#5cb33a", "Grass"], ["#a9a679", "Khaki"], ["#1f5cff", "Blue light"], ["#e4ff3a", "Volt"], ["#0b0f0a", "Ink"], ["#bfe6ff", "Argentina"]],
    type: { head: "Archivo 800, tight, lowercase", body: "Archivo 400", label: "Archivo 600 lowercase" },
    pitch: { bg: "", a: "", b: "", line: "#f4ffe0", lineOpacity: 0.55, arg: "#bfe6ff", fra: "#1236d6", gk: "#0b0f0a", mark: "#e4ff3a", ring: "#0b0f0a" }, bare: true, beat: "line",
  },
  {
    id: "riso", letter: "F", name: "Riso", ref: "risograph zines", line: "Two inks on warm paper, a halftone pitch, overprinted headlines slightly off-register.",
    swatches: [["#efe8d8", "Paper"], ["#1d1d1b", "Ink"], ["#ff6c2f", "Fluoro orange"], ["#00a95c", "Green screen"], ["#5ec8e5", "Argentina"], ["#0078bf", "France"]],
    type: { head: "Archivo condensed 900 caps", body: "Newsreader 400", label: "IBM Plex Mono caps" },
    pitch: { bg: "", a: "", b: "", line: "#1d1d1b", lineOpacity: 0.85, arg: "#5ec8e5", fra: "#0078bf", gk: "#1d1d1b", mark: "#ff6c2f", ring: "#1d1d1b" }, bare: true, beat: "dots",
  },
  {
    id: "halftone", letter: "G", name: "Halftone", ref: "newspaper photo screens", line: "Ink black and paper white. Drama is drawn in real halftone dots: score, heat, mood.",
    swatches: [["#0b0b0c", "Ink"], ["#f1efe9", "Paper"], ["#8e8d87", "Grey"], ["#75aadb", "Argentina, dots"], ["#5a78ff", "France, dots"], ["#ff6b3d", "Heat"]],
    type: { head: "Archivo condensed 800", body: "Newsreader 400", label: "IBM Plex Mono caps" },
    pitch: { bg: "", a: "", b: "", line: "#f1efe9", lineOpacity: 0.45, arg: "#75aadb", fra: "#5a78ff", gk: "#f1efe9", mark: "#ff6b3d", ring: "#0b0b0c" }, bare: true, beat: "dots",
  },
];
export const byId = Object.fromEntries(THEMES.map((t) => [t.id, t])) as Record<ThemeId, Theme>;

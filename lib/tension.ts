import type { Match } from "./match";
import type { Lang } from "./types";

const at = (series: number[], matchT: number) => {
  if (!series.length) return 0;
  const x = Math.max(0, Math.min(series.length - 1, matchT / 60 - 1));
  const i = Math.floor(x), j = Math.min(i + 1, series.length - 1);
  return series[i] + (series[j] - series[i]) * (x - i);
};
export const tensionAt = (mx: Match, matchT: number) => at(mx.b.series.tension, matchT);
/** -1 = all away, 1 = all home, over the last ten minutes. */
export const momentumAt = (mx: Match, matchT: number) => at(mx.b.series.momentum, matchT);

export function momentumLabel(mx: Match, v: number, lang: Lang): string {
  const t = mx.teamName(v > 0 ? "home" : "away"), a = Math.abs(v);
  if (a < 0.15) return lang === "hi" ? "Barabar ka khel" : "Even game";
  if (a < 0.45) return lang === "hi" ? `${t} thoda aage` : `${t} on top`;
  return lang === "hi" ? `${t} ka full pressure` : `${t} pushing hard`;
}

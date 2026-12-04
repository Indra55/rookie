import { KIT_PATTERNS, type Kit, type TeamInfo } from "./bundle";
import { inkFor, parseHex } from "./colors";
import { nameScore, normName } from "./index/teams";

/**
 * Every team gets a flag on the pitch. A national team gets its real flag (flagcdn sends CORS headers,
 * so WebGL can read the pixels). A club gets a banner painted from its kit: from the table below for
 * well-known clubs, else from the kit the indexer saw in the video, else from its main kit colour.
 */
const ALIAS: Record<string, string> = {
  england: "gb-eng", scotland: "gb-sct", wales: "gb-wls", "northern ireland": "gb-nir",
  usa: "us", "united states": "us", "korea republic": "kr", "south korea": "kr", "korea dpr": "kp", "north korea": "kp",
  "ir iran": "ir", iran: "ir", "ivory coast": "ci", "cote d'ivoire": "ci", turkey: "tr", turkiye: "tr",
  "czech republic": "cz", czechia: "cz", "republic of ireland": "ie", ireland: "ie", "cape verde": "cv", "cabo verde": "cv",
  "dr congo": "cd", "congo dr": "cd", "china pr": "cn", russia: "ru", holland: "nl", netherlands: "nl",
  "bosnia and herzegovina": "ba", "bosnia-herzegovina": "ba", "north macedonia": "mk", "trinidad and tobago": "tt",
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’`]/g, "'").toLowerCase().trim();

const SKIP = new Set(["EU", "EZ", "UN", "QO", "FX", "UK", "ZZ", "XA", "XB"]);
let byName: Map<string, string> | null = null;
function regions(): Map<string, string> {
  if (byName) return byName;
  byName = new Map();
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const name = dn.of(code);
      // first code wins: FR before FX (Metropolitan France), GB before UK; skip groupings like EU and UN
      if (name && name !== code && !SKIP.has(code) && !byName.has(norm(name))) byName.set(norm(name), code.toLowerCase());
    }
  } catch { /* no Intl region names: aliases only */ }
  return byName;
}

/** ISO-style flag code for a national team, or null for a club or anything unknown. */
export function flagCode(teamName: string): string | null {
  const n = norm(teamName).replace(/\s+(women|u-?\d+|national team)$/i, "");
  return ALIAS[n] ?? regions().get(n) ?? null;
}

export const flagUrl = (code: string) => `https://flagcdn.com/w320/${code}.png`;

/** Home shirts of well-known clubs, keyed by normName(). Better than what the indexer reads off a broadcast. */
const CLUBS: Record<string, Kit> = {
  "real madrid": { colors: ["#ffffff", "#00529f", "#febe10"], pattern: "solid" },
  barcelona: { colors: ["#a50044", "#004d98"], pattern: "stripes" },
  "atletico madrid": { colors: ["#cb3524", "#ffffff"], pattern: "stripes" },
  sevilla: { colors: ["#ffffff", "#d81920"], pattern: "solid" },
  "athletic club": { colors: ["#ee2523", "#ffffff"], pattern: "stripes" },
  "athletic bilbao": { colors: ["#ee2523", "#ffffff"], pattern: "stripes" },
  "real sociedad": { colors: ["#0067b1", "#ffffff"], pattern: "stripes" },
  villarreal: { colors: ["#ffe667", "#005187"], pattern: "solid" },
  valencia: { colors: ["#ffffff", "#000000", "#ee7203"], pattern: "solid" },
  "manchester united": { colors: ["#da291c", "#ffffff", "#000000"], pattern: "solid" },
  "manchester city": { colors: ["#6cabdd", "#ffffff", "#1c2c5b"], pattern: "solid" },
  liverpool: { colors: ["#c8102e", "#ffffff"], pattern: "solid" },
  arsenal: { colors: ["#ef0107", "#ffffff"], pattern: "solid" },
  chelsea: { colors: ["#034694", "#ffffff"], pattern: "solid" },
  tottenham: { colors: ["#ffffff", "#132257"], pattern: "solid" },
  newcastle: { colors: ["#241f20", "#ffffff"], pattern: "stripes" },
  "aston villa": { colors: ["#670e36", "#95bfe5"], pattern: "solid" },
  "west ham": { colors: ["#7a263a", "#1bb1e7"], pattern: "solid" },
  everton: { colors: ["#003399", "#ffffff"], pattern: "solid" },
  brighton: { colors: ["#0057b8", "#ffffff"], pattern: "stripes" },
  "bayern munich": { colors: ["#dc052d", "#ffffff"], pattern: "solid" },
  "borussia dortmund": { colors: ["#fde100", "#000000"], pattern: "solid" },
  "bayer leverkusen": { colors: ["#e32221", "#000000"], pattern: "solid" },
  "rb leipzig": { colors: ["#ffffff", "#dd0741"], pattern: "solid" },
  juventus: { colors: ["#000000", "#ffffff"], pattern: "stripes" },
  inter: { colors: ["#0068a8", "#000000"], pattern: "stripes" },
  "ac milan": { colors: ["#fb090b", "#000000"], pattern: "stripes" },
  napoli: { colors: ["#12a0d7", "#ffffff"], pattern: "solid" },
  roma: { colors: ["#8e1f2f", "#f0bc42"], pattern: "solid" },
  lazio: { colors: ["#87d8f7", "#ffffff"], pattern: "solid" },
  "paris saint germain": { colors: ["#004170", "#da291c", "#ffffff"], pattern: "band" },
  marseille: { colors: ["#ffffff", "#2faee0"], pattern: "solid" },
  "olympique marseille": { colors: ["#ffffff", "#2faee0"], pattern: "solid" },
  monaco: { colors: ["#e7192e", "#ffffff"], pattern: "diagonal" },
  ajax: { colors: ["#ffffff", "#d2122e"], pattern: "band" },
  "psv eindhoven": { colors: ["#ed1c24", "#ffffff"], pattern: "stripes" },
  feyenoord: { colors: ["#ff0000", "#ffffff"], pattern: "halves" },
  benfica: { colors: ["#e83030", "#ffffff"], pattern: "solid" },
  porto: { colors: ["#00428c", "#ffffff"], pattern: "stripes" },
  "sporting cp": { colors: ["#008057", "#ffffff"], pattern: "hoops" },
  celtic: { colors: ["#018749", "#ffffff"], pattern: "hoops" },
  rangers: { colors: ["#1b458f", "#ffffff"], pattern: "solid" },
  galatasaray: { colors: ["#a90432", "#fdb912"], pattern: "halves" },
  fenerbahce: { colors: ["#163962", "#ffed00"], pattern: "stripes" },
  "boca juniors": { colors: ["#103f79", "#f3b229"], pattern: "hband" },
  "river plate": { colors: ["#ffffff", "#e30613"], pattern: "sash" },
  flamengo: { colors: ["#c3281e", "#000000"], pattern: "hoops" },
  "inter miami": { colors: ["#f7b5cd", "#231f20"], pattern: "solid" },
  "al nassr": { colors: ["#fcd116", "#1b3c87"], pattern: "solid" },
  "al hilal": { colors: ["#005ba7", "#ffffff"], pattern: "solid" },
};

function knownClub(name: string): Kit | null {
  const n = normName(name);
  if (CLUBS[n]) return CLUBS[n];
  // "Real Madrid CF Castilla", "FC Barcelona Women"...: the closest close-enough name
  let best: [number, Kit | null] = [0, null];
  for (const [k, kit] of Object.entries(CLUBS)) { const s = nameScore(n, k); if (s >= 0.85 && s > best[0]) best = [s, kit]; }
  return best[1];
}

/** A kit with only colours that parse, or undefined. Used on what the indexer returns. */
export function cleanKit(k?: { colors?: string[]; pattern?: string } | null): Kit | undefined {
  const colors = (k?.colors ?? []).filter((c) => parseHex(c)).slice(0, 3).map((c) => (c.startsWith("#") ? c : `#${c}`));
  const pattern = KIT_PATTERNS.find((p) => p === k?.pattern);
  return colors.length && pattern ? { colors, pattern } : undefined;
}

/** The kit a club's banner is painted from. Always returns something. */
export function clubKit(team: Pick<TeamInfo, "name" | "color" | "kit">): Kit {
  const known = knownClub(team.name);
  if (known) return known;
  if (team.kit && team.kit.colors.length) return team.kit;
  const main = parseHex(team.color);
  return { colors: [team.color, main ? inkFor(main) : "#ffffff"], pattern: "solid" };
}

/**
 * Paint a club banner the size of a flag. "solid" shirts get a trim along the top and bottom in their
 * second colour, so even a one-colour kit reads as a flag rather than a blank.
 */
export function paintBanner(kit: Kit, w = 320, h = 200): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  const [a, b = a, third] = kit.colors;
  const fill = (col: string, x: number, y: number, ww: number, hh: number) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
  fill(a, 0, 0, w, h);
  switch (kit.pattern) {
    case "stripes": { const n = 9; for (let i = 1; i < n; i += 2) fill(b, (i * w) / n, 0, w / n, h); break; }
    case "hoops": { const n = 7; for (let i = 1; i < n; i += 2) fill(b, 0, (i * h) / n, w, h / n); break; }
    case "halves": fill(b, w / 2, 0, w / 2, h); break;
    case "band": {
      if (third) fill(third, w * 0.36, 0, w * 0.28, h);
      fill(b, w * 0.4, 0, w * 0.2, h); break;
    }
    case "hband": fill(b, 0, h * 0.36, w, h * 0.28); break;
    case "diagonal": g.fillStyle = b; g.beginPath(); g.moveTo(w, 0); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill(); break;
    case "sash": g.strokeStyle = b; g.lineWidth = h * 0.24; g.beginPath(); g.moveTo(-w * 0.05, -h * 0.1); g.lineTo(w * 1.05, h * 1.1); g.stroke(); break;
    case "solid": {
      const t = h * 0.12;
      fill(b, 0, 0, w, t); fill(b, 0, h - t, w, t);
      if (third) { fill(third, 0, t, w, t * 0.35); fill(third, 0, h - t * 1.35, w, t * 0.35); }
      break;
    }
  }
  return c;
}

/** A team's badge for the UI: a national team's flag, else its club crest (from the bundle, or looked up by name). */
export async function badgeUrl(team: Pick<TeamInfo, "name" | "crest">): Promise<{ url: string; kind: "flag" | "crest" } | null> {
  const code = flagCode(team.name);
  if (code) return { url: flagUrl(code), kind: "flag" };
  const url = team.crest ?? (await fetch(`/api/crest?name=${encodeURIComponent(team.name)}`).then((r) => r.json()).then((d: { logo?: string | null }) => d.logo ?? null).catch(() => null));
  return url ? { url, kind: "crest" } : null;
}

"use client";
import type { ReactNode } from "react";
import { featuredBundle } from "@/lib/featured";
const SERIES = featuredBundle().series;
import { DOT_PCT, MiniPitch } from "../MiniPitch";
import { HT, Spot } from "../halftone/HT";
import type { Theme, ThemeId } from "./themes";

export const GRAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
const HT_SCORE = "linear-gradient(120deg, #75aadb 0%, #f1efe9 42%, #f1efe9 58%, #5a78ff 100%)";
const HT_HEAT = "radial-gradient(circle at 84% 44%, #ff6b3d 0%, #ff6b3d 9%, #f1efe9 22%)";
const HT_ARG = "linear-gradient(160deg, #75aadb, #f1efe9)";

/** The background behind a frame: drifting glass blobs, mown stripes, paper grain, or nothing. */
export function Env({ t }: { t: ThemeId }) {
  if (t === "frost") return (
    <div className="env" aria-hidden>
      <div className="fr-field"><i className="b1" /><i className="b2" /><i className="b3" /><i className="b4" /></div>
      <div className="grain" style={{ backgroundImage: GRAIN, opacity: 0.22 }} />
    </div>
  );
  if (t === "volt") return (
    <div className="env" aria-hidden>
      <div className="vt-stripes" />
      <div className="vt-light"><i className="l1" /><i className="l2" /></div>
      <div className="grain" style={{ backgroundImage: GRAIN, opacity: 0.45 }} />
    </div>
  );
  if (t === "riso") return <div className="env" aria-hidden><div className="grain multiply" style={{ backgroundImage: GRAIN, opacity: 0.14 }} /></div>;
  if (t === "scoreboard") return <div className="env sb-wash" aria-hidden />;
  return null;
}

/** Big display text, with Riso's off-register overprint. */
export function Big({ t, children, className = "" }: { t: ThemeId; children: ReactNode; className?: string }) {
  if (t === "riso") return <span className={`big over ${className}`}><span className="ink">{children}</span><span className="orange" aria-hidden>{children}</span></span>;
  return <span className={`big ${className}`}>{children}</span>;
}

export function Meter({ n }: { n: number }) {
  return <div className="meter" aria-label={`${n} out of 10`}>{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} className={i < n ? "on" : ""} />)}</div>;
}

/** Tension through the real match: a line, dot columns or bars, depending on the theme. */
export function Beat({ th, upTo }: { th: Theme; upTo: number }) {
  const v = SERIES.tension as number[];
  if (th.beat === "line") {
    const W = 300, H = 40;
    const d = v.map((x, i) => `${i ? "L" : "M"} ${((i / (v.length - 1)) * W).toFixed(1)} ${(H - 2 - x * (H - 6)).toFixed(1)}`).join(" ");
    const cut = (upTo / (v.length - 1)) * 100;
    return (
      <svg className="beat-line" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label="Tension through the match">
        <path d={d} className="future" /><path d={d} className="past" style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }} />
      </svg>
    );
  }
  return (
    <div className={`beat-${th.beat}`} aria-label="Tension through the match">
      {v.map((x, i) => (
        <span key={i} className={i <= upTo ? "past" : ""} style={th.beat === "bars" ? { height: `${8 + x * 92}%` } : undefined}>
          {th.beat === "dots" && Array.from({ length: 1 + Math.round(x * 9) }, (_, k) => <i key={k} />)}
        </span>
      ))}
    </div>
  );
}

/** The tracker view of a moment. Halftone draws a dot heat map; bare themes let the page be the grass. */
export function Stage({ th, cell = 7 }: { th: Theme; cell?: number }) {
  if (th.id === "halftone") return (
    <div className="pitchbox">
      <HT cell={cell} blur={10} tint={HT_HEAT}>{DOT_PCT.map((d, i) => <Spot key={i} x={d.left} y={d.top} size={d.actor ? 17 : 11} opacity={d.actor ? 1 : 0.75} />)}</HT>
      <MiniPitch bare fit="meet" players={false} lineWidth={0.3} s={th.pitch} />
    </div>
  );
  return (
    <div className="pitchbox">
      {th.id === "riso" && <div className="riso-screen" aria-hidden />}
      <MiniPitch bare={th.bare} fit="meet" dot={th.bare ? 1.3 : 1} lineWidth={th.id === "riso" ? 0.4 : 0.32} s={th.pitch} labels={th.id === "report"} labelFont="var(--f-archivo)" />
    </div>
  );
}

/** The offside "illegal zone" beyond the last defender. */
export function Zone({ t }: { t: ThemeId }) {
  if (t === "halftone") return <HT cell={7} blur={3} tint="#ff6b3d" className="zone"><i className="zone-src" /></HT>;
  return <div className="zone zone-fill" aria-hidden />;
}

/** Each theme's hero picture for the landing page. */
export function LandingHero({ t }: { t: ThemeId }) {
  switch (t) {
    case "halftone":
      return <HT cell={12} blur={30} tint="linear-gradient(140deg, #f1efe9 30%, #75aadb 100%)" className="hero-sq"><i className="sphere" /><i className="shine" /></HT>;
    case "scoreboard":
      return (
        <div className="hero-sq sb-hero">
          <p className="lbl">Sunday 18 December · Lusail</p>
          <div className="sb-board"><span><i className="dot arg" />ARG</span><b>0</b><b>0</b><span>FRA<i className="dot fra" /></span></div>
          <p className="lbl">Kick-off · the 2022 World Cup final</p>
        </div>
      );
    case "report":
      return (
        <figure className="hero-sq rp-hero">
          <p className="lbl">Tonight&apos;s final</p>
          <p className="rp-h">Argentina v France</p>
          <div className="rp-fig"><MiniPitch fit="meet" players={false} s={{ bg: "#e9e5da", a: "#e4dfd3", b: "#e9e5da", line: "#1a1813", lineOpacity: 0.4, arg: "", fra: "", gk: "", mark: "", ring: "" }} /></div>
          <figcaption>Lusail Stadium, Qatar. 88,966 people inside.</figcaption>
        </figure>
      );
    case "onair":
      return (
        <div className="hero-sq oa-hero">
          <span className="blk w">WORLD CUP</span><span className="blk w">FINAL</span>
          <div className="oa-teams"><span className="blk arg">ARG</span><span className="blk vs">V</span><span className="blk fra">FRA</span></div>
          <span className="blk sig">LIVE · LUSAIL</span>
        </div>
      );
    case "frost":
      return <div className="hero-sq fr-hero"><div className="fr-orb" /><p>The<br />final</p></div>;
    case "volt":
      return <div className="hero-sq vt-hero"><p>the<br />final.</p></div>;
    case "riso":
      return <div className="hero-sq rs-hero"><div className="rs-ball" /><Big t="riso" className="rs-word">FINAL</Big></div>;
  }
}

/** The big score on the recap card. */
export function ScoreHero({ t, text }: { t: ThemeId; text: string }) {
  if (t === "halftone") return <HT cell={12} blur={9} tint={HT_SCORE} className="score-hero"><span className="ht-digits">{text}</span></HT>;
  return <div className="score-hero"><Big t={t} className="score-text">{text}</Big></div>;
}

export const MOODS: { name: string; level: number; spots: [number, number, number, number?][]; tint: string }[] = [
  { name: "Calm", level: 2, tint: "#f1efe9", spots: [[50, 55, 38, 0.55]] },
  { name: "Buzzing", level: 6, tint: HT_ARG, spots: [[38, 45, 55], [70, 62, 40, 0.8]] },
  { name: "Tense", level: 7, tint: "linear-gradient(180deg, #f1efe9, #ff6b3d)", spots: [[20, 50, 40], [50, 50, 40], [80, 50, 40]] },
  { name: "Gutted", level: 8, tint: "linear-gradient(180deg, #8e8d87, #5a78ff)", spots: [[50, 95, 110]] },
  { name: "Euphoric", level: 10, tint: HT_ARG, spots: [[50, 50, 150]] },
];

/** A mood tile: halftone picture, a glass orb that grows, or the word itself. */
export function MoodTile({ t, m }: { t: ThemeId; m: (typeof MOODS)[number] }) {
  if (t === "halftone") return <HT cell={8} blur={14} tint={m.tint} className="mood-pic">{m.spots.map(([x, y, s, o], i) => <Spot key={i} x={x} y={y} size={s} opacity={o} />)}</HT>;
  if (t === "frost") return <div className="mood-pic fr-mood"><i style={{ width: `${20 + m.level * 8}%` }} /></div>;
  return <div className="mood-pic word-pic"><Big t={t}>{m.name}</Big></div>;
}

/** Behind "Call it": a goalmouth. */
export function Goalmouth({ t }: { t: ThemeId }) {
  if (t === "halftone") return <HT cell={13} blur={16} tint="linear-gradient(180deg, #75aadb, #f1efe9 70%)" className="ci-bg"><i className="goalmouth" /><i className="keeper" /><Spot x={50} y={88} size={7} /></HT>;
  return (
    <svg className="ci-bg ci-svg" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <path d="M 19 50 L 19 12 L 81 12 L 81 50" className="post" />
      {t === "riso" && <path d="M 19 50 L 19 12 L 81 12 L 81 50" className="post off" />}
      <rect x={46.5} y={24} width={7} height={22} rx={3.5} className="keeper" />
      <circle cx={50} cy={56} r={1.6} className="ball" />
    </svg>
  );
}

/** Full-time burst on mobile. */
export function Burst({ t }: { t: ThemeId }) {
  if (t === "halftone") return <HT cell={9} blur={26} tint={HT_ARG} className="burst"><Spot x={50} y={60} size={160} /></HT>;
  return <div className="burst burst-fill" aria-hidden />;
}

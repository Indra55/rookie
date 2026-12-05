import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archivo, IBM_Plex_Mono, Newsreader } from "next/font/google";
import { DOT_PCT, HEART, MiniPitch } from "./MiniPitch";
import "./themes.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rookie: design directions", robots: { index: false, follow: false } };

const archivo = Archivo({ variable: "--f-archivo", subsets: ["latin"], axes: ["wdth"] });
const newsreader = Newsreader({ variable: "--f-news", subsets: ["latin"], axes: ["opsz"], style: ["normal", "italic"] });
const plex = IBM_Plex_Mono({ variable: "--f-mono", subsets: ["latin"], weight: ["400", "500", "600"] });

const OPTIONS = [
  {
    id: "scoreboard", n: "A", name: "Scoreboard",
    ref: "Apple Sports",
    why: "One family (Archivo) used at two widths: condensed for numbers, normal for words. Near-black with one faint wash of your team's colour at the top, so the page reflects who you support. No borders and no boxes: lists split by hairlines, with soft grey platters only where things group. White is the only button colour.",
  },
  {
    id: "report", n: "B", name: "Match report",
    ref: "The Athletic, NYT live blogs, Opta Analyst graphics",
    why: "A light, printed feel. Warm paper, ink-black text, one red used only for minutes and 'live'. Headlines and explanations are set in a serif (Newsreader), so it reads like a person explaining the game. Data stays in a condensed sans. The pitch is drawn like a newspaper graphic, with a caption.",
  },
  {
    id: "onair", n: "C", name: "On air",
    ref: "Premier League on-screen graphics (DixonBaxi), F1 TV",
    why: "TV graphics: hard edges, flat solid blocks, no gradients. Big condensed capitals with sharp jumps in size, and a monospace data strip for minutes and numbers. Deep pitch green-black, white blocks for the big moment, one signal orange for actions.",
  },
  {
    id: "frost", n: "D", name: "Frost",
    ref: "your glass image",
    why: "The gradient is the room, at full strength and slowly drifting. It is live: the coral heat grows with the tension, and the blue leans toward the team on top. Everything sits on one sheet of real frosted glass with a hairline edge. Thin uppercase type with lots of air, and the pitch is drawn straight onto the glass.",
  },
  {
    id: "volt", n: "E", name: "Volt",
    ref: "your Nike image",
    why: "The background is the pitch: saturated mown stripes, a moving blue light and heavy grain. Players stand right on it, so there is no pitch box at all. Big, tight lowercase type in volt and black, and the only panels are solid black slabs for reading.",
  },
  {
    id: "riso", n: "F", name: "Riso",
    ref: "risograph zines and matchday programmes, with the halftone you liked",
    why: "Printed in two inks on warm paper: black and fluorescent orange, plus the two team blues. The pitch is a halftone dot screen. The big moment is overprinted, slightly off-register, the way a real print run comes out. Paper grain, no glow, no glass.",
  },
  {
    id: "halftone", n: "G", name: "Halftone",
    ref: "newspaper photo screens and sports posters",
    why: "A real halftone screen, not a dot wallpaper: every dot grows or shrinks with the picture underneath, like a newspaper photo. The giant score is drawn in dots, and the heat map shows where the players stood as dot clusters. The source drifts, so the dots breathe. Ink black, paper white, and the team colours run through the dots.",
  },
] as const;

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className={`${archivo.variable} ${newsreader.variable} ${plex.variable} th-page`}>
      <header className="th-intro">
        <p className="th-kicker">Rookie · design directions</p>
        <h1>Seven directions, each from a real reference.</h1>
        <p>Same screen and same content in each: 81 minutes into the final, Mbappé has just made it 2-2. Each one changes the type, the colours <em>and</em> the structure, not just the paint. D, E and F are built from the images you sent, with the background as the main event. Pick one, or mix parts, and I&apos;ll build it into the app.</p>
        <nav>{OPTIONS.map((o) => <a key={o.id} href={`#${o.id}`}><b>{o.n}</b> {o.name}</a>)}</nav>
        <div className="th-rules">
          <p className="th-kicker">Rules every option follows</p>
          <ul>
            <li>No Inter, no glows, no gradient buttons, no emoji as icons.</li>
            <li>No boxes inside boxes. Grouping comes from type and spacing.</li>
            <li>Every colour has one job. Team colours mean teams, nothing else.</li>
            <li>Yellow drawings live only on the pitch, like a TV telestrator.</li>
          </ul>
        </div>
      </header>

      {OPTIONS.map((o) => (
        <section key={o.id} id={o.id} className="th-option">
          <div className="th-meta">
            <p className="th-kicker">Option {o.n} · from {o.ref}</p>
            <h2>{o.name}</h2>
            <p>{o.why}</p>
            <p><a href={`/themes/screens?t=${o.id}`} className="th-more">See every screen in {o.name} →</a></p>
          </div>
          <div className="th-frame">
            {o.id === "scoreboard" && <Scoreboard />}
            {o.id === "report" && <Report />}
            {o.id === "onair" && <OnAir />}
            {o.id === "frost" && <Frost />}
            {o.id === "volt" && <Volt />}
            {o.id === "riso" && <Riso />}
            {o.id === "halftone" && <Halftone />}
          </div>
        </section>
      ))}
    </main>
  );
}

/* ---------------- A. Scoreboard ---------------- */
function Scoreboard() {
  return (
    <div className="oA">
      <header className="oA-top">
        <span className="oA-logo">Rookie</span>
        <div className="oA-score">
          <span className="oA-team"><i className="arg" />ARG</span>
          <span className="oA-num">2</span>
          <span className="oA-num">2</span>
          <span className="oA-team">FRA<i className="fra" /></span>
        </div>
        <span className="oA-clock"><i className="live" />81:07 · Second half</span>
        <span className="oA-you">Argentina fan · New to this</span>
      </header>
      <div className="oA-grid">
        <div>
          <div className="oA-video">
            <MiniPitch s={{ bg: "#0e1310", a: "#121a15", b: "#101612", line: "#e9e7e0", lineOpacity: 0.35, arg: "#75aadb", fra: "#4f6dff", gk: "#d9d6cc", mark: "#ffd84a", ring: "#0b0c0c" }} />
            <span className="oA-cap">Positions when Mbappé shot</span>
          </div>
          <div className="oA-scrub"><button aria-label="Pause"><svg viewBox="0 0 10 12" width="10" height="12"><rect width="3" height="12" rx="1" fill="currentColor" /><rect x="7" width="3" height="12" rx="1" fill="currentColor" /></svg></button><div><i style={{ width: "56%" }} /></div><span>81&apos;</span></div>
          <div className="oA-heart">
            <p className="oA-label">How tense it&apos;s been</p>
            <svg viewBox="0 0 300 40" preserveAspectRatio="none"><path d={HEART} /><path d={HEART} className="past" style={{ clipPath: "inset(0 44% 0 0)" }} /></svg>
            <div className="oA-ticks"><span>KO</span><span>HT</span><span>FT</span><span>ET</span><span>Pens</span></div>
          </div>
        </div>
        <aside>
          <div className="oA-platter">
            <div className="oA-mood">
              <div><p className="oA-label">The room feels</p><p className="oA-moodword">Gutted</p></div>
              <div className="oA-meter">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < 8 ? "on" : ""} />)}</div>
            </div>
            <p className="oA-body">France scored twice in 97 seconds. The lead you had for 80 minutes is gone.</p>
            <hr />
            <p className="oA-label">What&apos;s at stake</p>
            <p className="oA-body strong">Level at 2-2 with 9 minutes left. If it stays like this, it goes to extra time.</p>
          </div>
          <ol className="oA-feed">
            <li className="big">
              <span className="min">81&apos;</span>
              <div>
                <p className="t">Goal. Mbappé volleys it in</p>
                <p className="b">Thuram heads it down and Mbappé hits it first time from the edge of the box. A shot from there goes in about 1 time in 10.</p>
                <p className="m"><span className="pos">+46</span> Mbappé <span className="pos">+20</span> Thuram <span className="dim">approx. Dream11 pts</span></p>
                <div className="act"><button className="primary">Explain it</button><button>Got it</button></div>
              </div>
            </li>
            <li><span className="min">80&apos;</span><div><p className="t">Goal. Mbappé from the spot</p><p className="b">2-1. France are back in it.</p></div></li>
            <li><span className="min">79&apos;</span><div><p className="t">Penalty to France</p><p className="b">Otamendi pulls Kolo Muani back inside the box.</p></div></li>
          </ol>
          <div className="oA-ask"><span>Ask anything about the match</span><button>Ask</button></div>
        </aside>
      </div>
    </div>
  );
}

/* ---------------- B. Match report ---------------- */
function Report() {
  return (
    <div className="oB">
      <header className="oB-mast">
        <span className="oB-logo">Rookie</span>
        <span className="oB-sub">Live match report · World Cup final · Lusail</span>
        <span className="oB-live"><i />Live</span>
      </header>
      <div className="oB-scoreline">
        <h3><span>Argentina</span> <b>2</b><em>-</em><b>2</b> <span>France</span></h3>
        <p>81 minutes · Messi (pen), Di María · Mbappé (pen), Mbappé</p>
      </div>
      <div className="oB-grid">
        <div>
          <figure className="oB-fig">
            <div className="oB-pitch"><MiniPitch crop labels labelFont="var(--f-archivo)" s={{ bg: "#e9e5da", a: "#e4dfd3", b: "#e9e5da", line: "#1a1813", lineOpacity: 0.35, arg: "#3b7fc0", fra: "#1d2f7a", gk: "#8a857a", mark: "#c8102e", ring: "#f4f1ea" }} /></div>
            <figcaption><b>Where everyone stood.</b> Mbappé (ringed in red) hits it first time from the edge of the box. The dashed line is the ball. <span>Positions: StatsBomb 360.</span></figcaption>
          </figure>
          <div className="oB-row">
            <div><p className="oB-k">The room feels</p><p className="oB-quote">&ldquo;Gutted. Eighty minutes of control, gone in ninety-seven seconds.&rdquo;</p></div>
            <div><p className="oB-k">What&apos;s at stake</p><p className="oB-plain">Level with 9 minutes left. If it stays like this, it goes to extra time: 30 more minutes, then penalties.</p></div>
          </div>
        </div>
        <ol className="oB-blog">
          <li className="lead">
            <span className="min">81&apos;</span>
            <div>
              <h4>Mbappé, twice in 97 seconds.</h4>
              <p>Thuram nods it down and Mbappé volleys it in from the edge of the box. A shot from there goes in about one time in ten. This is his second goal in two minutes, and it is 2-2.</p>
              <p className="pts">Fantasy: Mbappé <b>+46</b>, Thuram <b>+20</b> <span>(approx. Dream11 points)</span></p>
              <p className="links"><a>Explain it on the pitch →</a> <a className="quiet">I get it</a></p>
            </div>
          </li>
          <li><span className="min">80&apos;</span><div><h4>Penalty scored. 2-1.</h4><p>France are back in it, and 80 minutes of Argentina control start to wobble.</p></div></li>
          <li><span className="min">79&apos;</span><div><h4>Penalty to France.</h4><p>Otamendi pulls Kolo Muani back in the box. Any foul inside that big rectangle is a penalty.</p></div></li>
        </ol>
      </div>
      <div className="oB-ask"><span>Ask the pundit</span><input placeholder="Why was that a penalty?" readOnly /><button>Ask</button></div>
    </div>
  );
}

/* ---------------- C. On air ---------------- */
function OnAir() {
  return (
    <div className="oC">
      <header className="oC-bug">
        <span className="oC-logo">ROOKIE</span>
        <div className="oC-score">
          <span className="t arg">ARG</span><span className="n">2</span><span className="n">2</span><span className="t fra">FRA</span><span className="clock">81:07</span>
        </div>
        <span className="oC-mono">WORLD CUP FINAL · 2ND HALF</span>
      </header>
      <div className="oC-grid">
        <div>
          <div className="oC-video">
            <MiniPitch s={{ bg: "#0c1a12", a: "#10231a", b: "#0d1e15", line: "#ffffff", lineOpacity: 0.4, arg: "#75aadb", fra: "#3d5cff", gk: "#c9c9c9", mark: "#ffd84a", ring: "#0a120e" }} />
            <div className="oC-lower">
              <span className="tag">GOAL · 81&apos;</span>
              <p className="name">MBAPPÉ</p>
              <p className="sub">FIRST-TIME VOLLEY · 2-2</p>
            </div>
          </div>
          <div className="oC-strip">
            <span className="oC-mono">MOMENTUM</span>
            <div className="bar"><i className="arg" style={{ width: "38%" }} /><i className="fra" style={{ width: "62%" }} /></div>
            <span className="oC-mono num">38 · 62</span>
            <span className="oC-mono">TENSION</span>
            <svg viewBox="0 0 300 40" preserveAspectRatio="none"><path d={HEART} /></svg>
          </div>
        </div>
        <aside>
          <div className="oC-mood"><span className="oC-mono">ROOM</span><p>GUTTED</p><span className="lvl">8/10</span></div>
          <p className="oC-why">France scored twice in 97 seconds. The lead is gone.</p>
          <div className="oC-stakes"><span className="oC-mono">AT STAKE</span><p>2-2 · 9 MIN LEFT · LEVEL AT 90 = EXTRA TIME</p></div>
          <ol className="oC-feed">
            <li className="hot">
              <span className="min">81&apos;</span>
              <div>
                <p className="t">MBAPPÉ VOLLEYS IT IN</p>
                <p className="b">First time from the edge of the box. A shot from there goes in about 1 time in 10.</p>
                <p className="oC-mono pts">MBAPPÉ +46 · THURAM +20 · APPROX. DREAM11 PTS</p>
                <button>EXPLAIN IT →</button>
              </div>
            </li>
            <li><span className="min">80&apos;</span><div><p className="t">MBAPPÉ PENALTY · 2-1</p></div></li>
            <li><span className="min">79&apos;</span><div><p className="t">PENALTY TO FRANCE</p></div></li>
          </ol>
          <div className="oC-ask"><span className="oC-mono">ASK</span><span className="ph">Why was that a penalty?</span></div>
        </aside>
      </div>
    </div>
  );
}

const GRAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/* ---------------- D. Frost ---------------- */
function Frost() {
  return (
    <div className="oD">
      <div className="oD-field" aria-hidden><i className="b1" /><i className="b2" /><i className="b3" /><i className="b4" /></div>
      <div className="oD-grain" style={{ backgroundImage: GRAIN }} aria-hidden />
      <div className="oD-glass">
        <header className="oD-head">
          <span>Rookie<br />World Cup final</span>
          <span>81:07 · Second half. France have scored twice in 97 seconds.</span>
          <span><i />Live</span>
          <h3>Argentina 2<span>/</span>2 France</h3>
        </header>
        <hr />
        <div className="oD-nav">
          <span className="dots"><i /><i /></span>
          <span>Room: gutted →</span>
          <span>9 min left →</span>
          <button>Explain it</button>
        </div>
        <div className="oD-grid">
          <div className="oD-pitch">
            <MiniPitch bare fit="meet" dot={1.35} lineWidth={0.3} s={{ bg: "", a: "", b: "", line: "#ffffff", lineOpacity: 0.75, arg: "#9fd2f5", fra: "#2a47c9", gk: "#ffffff", mark: "#ffffff", ring: "#ffffff" }} />
          </div>
          <ol className="oD-feed">
            <li><span>81&apos;</span><p><b>Goal. Mbappé volleys it in.</b> First time from the edge of the box. A shot from there goes in about 1 time in 10.</p><em>+46 Mbappé · +20 Thuram</em></li>
            <li><span>80&apos;</span><p><b>Penalty scored.</b> 2-1. France are back in it.</p></li>
            <li><span>79&apos;</span><p><b>Penalty to France.</b> Otamendi pulls Kolo Muani back in the box.</p></li>
          </ol>
        </div>
        <div className="oD-foot">
          <div>
            <h4><span>→</span> Gutted.<br />Level with nine to go.</h4>
            <p>If it stays like this, it goes to extra time: thirty more minutes, then penalties. The room is at eight out of ten.</p>
          </div>
          <div className="oD-ask">Ask anything about the match <button>Ask</button></div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- E. Volt ---------------- */
function Volt() {
  return (
    <div className="oE">
      <div className="oE-stripes" aria-hidden />
      <div className="oE-light" aria-hidden><i className="l1" /><i className="l2" /></div>
      <div className="oE-pitch flip" aria-hidden>
        <MiniPitch bare dot={1.5} lineWidth={0.28} s={{ bg: "", a: "", b: "", line: "#f4ffe0", lineOpacity: 0.55, arg: "#bfe6ff", fra: "#1236d6", gk: "#0b0f0a", mark: "#e4ff3a", ring: "#0b0f0a" }} />
      </div>
      <div className="oE-grain" style={{ backgroundImage: GRAIN }} aria-hidden />
      <div className="oE-ui">
        <header className="oE-top">
          <span className="logo">rookie</span>
          <span className="score">arg 2 <i>·</i> fra 2</span>
          <span className="clock">81:07</span>
        </header>
        <h3 className="oE-head">mbappé.<br />twice.<br />97 seconds.</h3>
        <div className="oE-side">
          <div className="oE-slab">
            <p className="k">the room</p>
            <p className="big">gutted.</p>
            <p className="t">The lead you had for 80 minutes is gone. Level with 9 minutes left. If it stays like this, it goes to extra time.</p>
          </div>
          <div className="oE-slab">
            <p className="k">81&apos; · goal</p>
            <p className="t">Thuram heads it down, Mbappé hits it first time. A shot from there goes in about 1 time in 10.</p>
            <p className="pts">mbappé +46 · thuram +20 · approx. dream11 pts</p>
            <button>explain it</button>
          </div>
          <div className="oE-ask">ask anything <span>→</span></div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- F. Riso ---------------- */
function Riso() {
  return (
    <div className="oF">
      <div className="oF-paper" style={{ backgroundImage: GRAIN }} aria-hidden />
      <header className="oF-top">
        <span className="logo">Rookie</span>
        <span className="issue">Matchday notes · No. 81 · World Cup final</span>
        <span className="score">ARG <b>2</b> FRA <b>2</b></span>
      </header>
      <div className="oF-grid">
        <div className="oF-left">
          <h3 className="oF-goal"><span className="ink">GOAL</span><span className="orange" aria-hidden>GOAL</span></h3>
          <p className="oF-who">Mbappé, 81&apos;. Twice in 97 seconds.</p>
          <div className="oF-pitch">
            <div className="screen" aria-hidden />
            <MiniPitch bare dot={1.3} lineWidth={0.4} s={{ bg: "", a: "", b: "", line: "#1d1d1b", lineOpacity: 0.85, arg: "#5ec8e5", fra: "#0078bf", gk: "#1d1d1b", mark: "#ff6c2f", ring: "#1d1d1b" }} />
          </div>
          <p className="oF-cap">Fig. 1. Where everyone stood. Orange is the ball.</p>
        </div>
        <div className="oF-right">
          <div className="oF-box">
            <p className="k">The room</p>
            <p className="mood">Gutted.</p>
            <p className="t">Eighty minutes of control, gone in ninety-seven seconds.</p>
          </div>
          <div className="oF-box">
            <p className="k">At stake</p>
            <p className="t">Level with 9 minutes left. Level at 90 means extra time.</p>
          </div>
          <ol className="oF-feed">
            <li><span>81</span><div><b>Mbappé volleys it in.</b> A shot from there goes in 1 time in 10. <em>+46 Mbappé, +20 Thuram</em><button>Explain it →</button></div></li>
            <li><span>80</span><div><b>Penalty scored.</b> 2-1.</div></li>
            <li><span>79</span><div><b>Penalty to France.</b></div></li>
          </ol>
        </div>
      </div>
    </div>
  );
}

/* ---------------- G. Halftone ---------------- */
function Halftone() {
  return (
    <div className="oG">
      <header className="oG-top">
        <span className="logo">ROOKIE</span>
        <span className="mono">World Cup final · 81:07 · Second half</span>
        <span className="score">ARG <b>2</b><i>:</i><b>2</b> FRA</span>
      </header>
      <div className="oG-grid">
        <div className="oG-hero">
          <div className="ht" style={{ ["--cell" as string]: "11px" }}>
            <div className="ht-src" style={{ ["--blur" as string]: "22px" }}>
              <span className="digits">2:2</span>
              <i className="blob a" /><i className="blob b" />
            </div>
          </div>
          <div className="ht-tint hero" aria-hidden />
          <div className="oG-heroText">
            <p className="mono">81&apos; · Goal · France</p>
            <h3>Mbappé.<br />Twice in 97 seconds.</h3>
            <div className="oG-actions"><button className="primary">Explain it</button><button>Got it</button></div>
          </div>
        </div>
        <aside className="oG-side">
          <div className="oG-heat">
            <div className="ht" style={{ ["--cell" as string]: "7px" }}>
              <div className="ht-src" style={{ ["--blur" as string]: "9px" }}>
                {DOT_PCT.map((d, i) => <i key={i} className={`p ${d.actor ? "actor" : ""}`} style={{ left: `${d.left}%`, top: `${d.top}%` }} />)}
              </div>
            </div>
            <div className="ht-tint heat" aria-hidden />
            <MiniPitch bare fit="meet" players={false} lineWidth={0.3} s={{ bg: "", a: "", b: "", line: "#f1efe9", lineOpacity: 0.5, arg: "", fra: "", gk: "", mark: "", ring: "" }} />
            <p className="mono cap">Where they stood when Mbappé shot</p>
          </div>
          <div className="oG-mood">
            <div><p className="mono">The room</p><p className="word">Gutted</p></div>
            <div className="dots" aria-label="8 out of 10">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ width: 4 + i * 1.3, height: 4 + i * 1.3 }} className={i < 8 ? "on" : ""} />)}</div>
          </div>
          <p className="oG-text">Thuram heads it down and Mbappé hits it first time. A shot from there goes in about 1 time in 10. Level with 9 minutes left: if it stays like this, it goes to extra time.</p>
          <p className="mono pts">+46 Mbappé · +20 Thuram · approx. Dream11 pts</p>
          <div className="oG-ask"><span>Ask anything about the match</span><button>Ask</button></div>
        </aside>
      </div>
    </div>
  );
}

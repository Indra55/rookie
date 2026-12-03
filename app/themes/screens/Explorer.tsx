"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MiniPitch } from "../MiniPitch";
import { Beat, Big, Burst, Env, Goalmouth, LandingHero, Meter, MoodTile, MOODS, ScoreHero, Stage, Zone } from "./Visuals";
import { THEMES, byId, type Theme, type ThemeId } from "./themes";

const KEY = "rookie.screens.theme";
const SECTIONS = [["system", "System"], ["landing", "Landing"], ["watch", "Match"], ["explain", "Explain it"], ["callit", "Call it"], ["mobile", "Mobile"], ["recap", "Recap"]] as const;

/** Every screen, in whichever theme is picked. The selector stays on top; arrow keys switch too. */
export function Explorer() {
  const [id, setId] = useState<ThemeId>("halftone");
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("t") as ThemeId | null;
    const saved = localStorage.getItem(KEY) as ThemeId | null;
    const pick = (q && byId[q] ? q : saved && byId[saved] ? saved : null);
    if (pick) setId(pick);
  }, []);
  const pick = useCallback((t: ThemeId) => {
    setId(t);
    localStorage.setItem(KEY, t);
    const u = new URL(location.href); u.searchParams.set("t", t); history.replaceState(null, "", u);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const i = THEMES.findIndex((t) => t.id === id);
      if (e.key === "ArrowRight") pick(THEMES[(i + 1) % THEMES.length].id);
      if (e.key === "ArrowLeft") pick(THEMES[(i + THEMES.length - 1) % THEMES.length].id);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [id, pick]);
  const th = byId[id];

  return (
    <div className="sx-page">
      <div className="sx-bar">
        <div className="sx-bar-in">
          <Link href="/themes" className="sx-back">← Overview</Link>
          <div className="sx-pick" role="tablist" aria-label="Theme">
            {THEMES.map((t) => (
              <button key={t.id} role="tab" aria-selected={t.id === id} onClick={() => pick(t.id)} className={t.id === id ? "on" : ""}>
                <b>{t.letter}</b> {t.name}
              </button>
            ))}
          </div>
          <span className="sx-keys">← → to switch</span>
        </div>
        <div className="sx-bar-in sub">
          <p><b>{th.letter} · {th.name}</b> <span>from {th.ref}.</span> {th.line}</p>
          <nav>{SECTIONS.map(([s, n]) => <a key={s} href={`#${s}`}>{n}</a>)}</nav>
        </div>
      </div>

      <main className="sx" data-t={id} key={id}>
        <Sec id="system" n="01" title="The system"><System th={th} /></Sec>
        <Sec id="landing" n="02" title="Landing and setup"><Landing th={th} /></Sec>
        <Sec id="watch" n="03" title="Match screen"><Watch th={th} /></Sec>
        <Sec id="explain" n="04" title="Explain it"><Explain th={th} /></Sec>
        <Sec id="callit" n="05" title="Call it"><CallIt th={th} /></Sec>
        <Sec id="mobile" n="06" title="Mobile"><Mobile th={th} /></Sec>
        <Sec id="recap" n="07" title="Recap card"><Recap th={th} /></Sec>
      </main>
    </div>
  );
}

function Sec({ id, n, title, children }: { id: string; n: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="sx-sec">
      <p className="sx-h"><span>{n}</span> {title}</p>
      {children}
    </section>
  );
}

function Frame({ th, className = "", children }: { th: Theme; className?: string; children: React.ReactNode }) {
  return <div className={`fr ${className}`}><Env t={th.id} /><div className="fr-in">{children}</div></div>;
}

/* ---------- 01 system ---------- */
function System({ th }: { th: Theme }) {
  return (
    <Frame th={th} className="sys">
      <div>
        <p className="lbl">Colour</p>
        <div className="sw">{th.swatches.map(([c, n]) => <div key={c}><i style={{ background: c }} /><p className="sw-n">{n}</p><p className="lbl">{c}</p></div>)}</div>
        <p className="lbl gap">Type</p>
        <p className="head ty-a">2:2 · 81:07</p><p className="lbl">{th.type.head} · scores, headlines</p>
        <p className="body ty-b">Thuram heads it down and Mbappé hits it first time.</p><p className="lbl">{th.type.body} · the pundit&apos;s voice</p>
        <p className="lbl strong ty-c">+46 Mbappé · approx. Dream11 pts</p><p className="lbl">{th.type.label} · labels and data</p>
        <p className="lbl gap">Buttons</p>
        <div className="btns"><button className="b-pri">Explain it</button><button className="b-sec">Got it</button><button className="b-line">Ask</button></div>
      </div>
      <div>
        <p className="lbl">The room, in five moods</p>
        <div className="moods">
          {MOODS.map((m) => (
            <div key={m.name} className="mood"><MoodTile t={th.id} m={m} /><p className="head mood-n">{m.name}</p><Meter n={m.level} /></div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

/* ---------- 02 landing ---------- */
function Seg({ items }: { items: string[] }) {
  return <div className="seg">{items.map((x, i) => <span key={x} className={i === 0 ? "on" : ""}>{x}</span>)}</div>;
}
function Landing({ th }: { th: Theme }) {
  return (
    <Frame th={th} className="land">
      <header className="topbar"><span className="logo">Rookie</span><span className="lbl">For people new to football</span></header>
      <div className="land-grid">
        <div className="land-copy">
          <p className="lbl">The 2022 World Cup final · Argentina v France</p>
          <h3 className="head land-h"><Big t={th.id}>Football, explained as it happens.</Big></h3>
          <p className="body lede">Watch the greatest final ever played with a friend who explains every moment, tells you why the room just went mad, and gets quieter as you learn.</p>
          <div className="setup">
            <div><p className="lbl">I&apos;m supporting</p><Seg items={["Argentina", "France", "Neither"]} /></div>
            <div><p className="lbl">I know</p><Seg items={["Nothing yet", "The basics", "Most of it"]} /></div>
            <div><p className="lbl">Explain in</p><Seg items={["English", "Hinglish"]} /></div>
          </div>
          <button className="b-pri big-btn">Start the final</button>
        </div>
        <LandingHero t={th.id} />
      </div>
    </Frame>
  );
}

/* ---------- 03 watch ---------- */
function Feed({ compact = false }: { compact?: boolean }) {
  return (
    <ol className="feed">
      <li className="lead">
        <span className="lbl min">81&apos;</span>
        <div>
          <p className="head fh">Goal. Mbappé volleys it in</p>
          <p className="body">Thuram heads it down and Mbappé hits it first time. A shot from there goes in about 1 time in 10.</p>
          {!compact && <p className="lbl pts">+46 Mbappé · +20 Thuram · approx. Dream11 pts</p>}
          <div className="btns"><button className="b-pri">Explain it</button>{!compact && <button className="b-sec">Got it</button>}</div>
        </div>
      </li>
      <li><span className="lbl min">80&apos;</span><div><p className="head fh">Penalty scored. 2-1</p>{!compact && <p className="body dim">France are back in it.</p>}</div></li>
      {!compact && <li><span className="lbl min">79&apos;</span><div><p className="head fh">Penalty to France</p><p className="body dim">Otamendi pulls Kolo Muani back in the box.</p></div></li>}
      {!compact && <li className="gapr"><span className="lbl min">··</span><div><p className="fh small">You skipped 12 minutes</p><p className="lbl">4 things happened · 1 worth knowing</p></div></li>}
    </ol>
  );
}
function Score({ a = 2, f = 2 }: { a?: number; f?: number }) {
  return <span className="score"><span className="tm arg">ARG</span><b>{a}</b><b>{f}</b><span className="tm fra">FRA</span></span>;
}
function Watch({ th }: { th: Theme }) {
  return (
    <Frame th={th} className="watch">
      <header className="topbar">
        <span className="logo">Rookie</span><Score />
        <span className="lbl"><i className="live" />81:07 · Second half</span>
        <span className="lbl right">Argentina fan · New to this · English</span>
      </header>
      <div className="w-grid">
        <div>
          <div className="stage">
            <Stage th={th} />
            <div className="stage-top"><p className="lbl">Match tracker · 81&apos; · Goal</p><h3 className="head st-h">Mbappé volleys it in</h3></div>
          </div>
          <div className="scrub"><button className="b-pri round" aria-label="Pause"><svg viewBox="0 0 10 12" width="10" height="12"><rect width="3" height="12" rx="1" fill="currentColor" /><rect x="7" width="3" height="12" rx="1" fill="currentColor" /></svg></button><div className="track"><i style={{ width: "56%" }} /></div><span className="lbl">81&apos;</span></div>
          <div className="row-l"><p className="lbl">How tense it&apos;s been</p><p className="lbl">HT · FT · ET · Pens</p></div>
          <Beat th={th} upTo={82} />
          <div className="mom"><p className="lbl">ARG</p><div className="mbar"><i className="a" style={{ flex: 38 }} /><i className="f" style={{ flex: 62 }} /></div><p className="lbl">FRA · France on top</p></div>
        </div>
        <aside className="rail">
          <div className="room"><div><p className="lbl">The room feels</p><p className="head word"><Big t={th.id}>Gutted</Big></p></div><Meter n={8} /></div>
          <p className="body">France scored twice in 97 seconds. The lead you had for 80 minutes is gone.</p>
          <div className="stakes"><p className="lbl">At stake</p><p className="body strong">Level with 9 minutes left. If it stays like this, it goes to extra time.</p></div>
          <Feed />
          <div className="ask"><span>Ask anything about the match</span><button className="b-sec">Ask</button></div>
        </aside>
      </div>
    </Frame>
  );
}

/* ---------- 04 explain ---------- */
function Explain({ th }: { th: Theme }) {
  const heat = th.id === "report" ? "#c8102e" : th.id === "onair" ? "#ff5a1f" : th.id === "volt" ? "#e4ff3a" : th.id === "riso" ? "#ff6c2f" : th.id === "frost" ? "#ffffff" : th.id === "halftone" ? "#ff6b3d" : "#ffd84a";
  const ink = th.id === "report" || th.id === "riso" ? "#1d1d1b" : th.id === "frost" ? "#ffffff" : "#f1efe9";
  return (
    <Frame th={th} className="explain">
      <header className="topbar"><span className="lbl">Explain it · Offside</span><h3 className="head ex-t">Understanding offside</h3><button className="b-line right">Back to match</button></header>
      <div className="ex-grid">
        <div className="ex-pitch">
          {th.id === "riso" && <div className="riso-screen" aria-hidden />}
          <Zone t={th.id} />
          <svg viewBox="58 -2 64 84" preserveAspectRatio="xMidYMid meet" className="ex-svg" aria-hidden>
            <g fill="none" stroke={ink} strokeOpacity={0.5} strokeWidth={0.3}>
              <rect x={0} y={0} width={120} height={80} /><line x1={60} y1={0} x2={60} y2={80} /><circle cx={60} cy={40} r={10} />
              <rect x={102} y={18} width={18} height={44} /><rect x={114} y={30} width={6} height={20} /><path d="M 102 32.7 A 10 10 0 0 0 102 47.3" />
            </g>
            <line x1={99.6} x2={99.6} y1={0} y2={80} stroke={heat} strokeWidth={0.5} />
            {[[96, 22], [99.6, 36], [98, 50], [95, 61]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.6} fill={th.pitch.fra} stroke={th.pitch.ring} strokeWidth={0.3} />)}
            <circle cx={117} cy={40} r={1.6} fill={th.pitch.gk} />
            <circle cx={78} cy={44} r={1.6} fill={th.pitch.arg} stroke={th.pitch.ring} strokeWidth={0.3} />
            <text x={73.5} y={40.5} fontSize={2.4} fill={ink} fontFamily="var(--f-mono)">De Paul</text>
            <line x1={78} y1={44} x2={101} y2={39} stroke={ink} strokeWidth={0.35} strokeDasharray="1 0.7" />
            <circle cx={101.2} cy={38.5} r={1.8} fill={th.pitch.arg} stroke={heat} strokeWidth={0.55} />
            <text x={102.6} y={35.6} fontSize={2.4} fill={ink} fontFamily="var(--f-mono)">Álvarez</text>
            <circle cx={99.1} cy={38.5} r={1.8} fill="none" stroke={ink} strokeWidth={0.35} strokeDasharray="0.7 0.5" />
            <rect x={96.9} y={63} width={7.4} height={3.4} rx={th.id === "onair" || th.id === "riso" ? 0 : 0.5} fill={heat} />
            <text x={100.6} y={65.5} fontSize={2.3} fill="#0b0b0c" textAnchor="middle" fontFamily="var(--f-mono)" fontWeight={600}>1.0 m</text>
          </svg>
        </div>
        <div className="ex-cap">
          <p className="lbl">Step 3 of 5</p>
          <p className="body cap">Álvarez is a metre past the last defender when De Paul plays the pass. The dotted ring is where he needed to be.</p>
          <div className="steps">{[1, 2, 3, 4, 5].map((s) => <i key={s} className={s <= 3 ? "on" : ""} />)}</div>
          <div className="btns"><button className="b-sec round" aria-label="Previous">‹</button><button className="b-pri">Pause</button><button className="b-sec round" aria-label="Next">›</button><button className="b-line">Sound on</button></div>
        </div>
      </div>
    </Frame>
  );
}

/* ---------- 05 call it ---------- */
function CallIt({ th }: { th: Theme }) {
  return (
    <Frame th={th} className="callit">
      <Goalmouth t={th.id} />
      <div className="ci-ui">
        <p className="lbl">Call it · 23&apos; · Paused</p>
        <h3 className="head ci-h"><Big t={th.id}>Messi steps up for the penalty. What happens?</Big></h3>
        <div className="ci-opts">
          {([["Goal", 8], ["Saved", 1.5], ["Missed", 0.5]] as const).map(([n, v], i) => (
            <button key={n} className={`opt ${i === 0 ? "sel" : ""}`}><span className="head opt-n">{n}</span><span className="odds">{Array.from({ length: 10 }, (_, k) => <i key={k} className={k < v ? "on" : ""} />)}</span></button>
          ))}
        </div>
        <p className="lbl hint">Penalties like this go in about 8 times out of 10 · 4 seconds left</p>
      </div>
    </Frame>
  );
}

/* ---------- 06 mobile ---------- */
function Mobile({ th }: { th: Theme }) {
  return (
    <div className="mob-row">
      <div className="phone fr"><Env t={th.id} />
        <div className="fr-in ph-in">
          <header className="ph-bar"><Score /><span className="lbl"><i className="live" />81&apos;</span></header>
          <div className="stage ph-stage"><Stage th={th} cell={6} /><p className="lbl ph-cap">Goal · Mbappé</p></div>
          <div className="room"><div><p className="lbl">The room</p><p className="head word"><Big t={th.id}>Gutted</Big></p></div><Meter n={8} /></div>
          <nav className="tabs"><span className="on">Feed</span><span>Ask</span><span>Fan Dex 4</span><span>Match</span></nav>
          <Feed compact />
        </div>
      </div>
      <div className="phone fr end"><Env t={th.id} />
        <Burst t={th.id} />
        <div className="fr-in ph-in">
          <header className="ph-bar"><Score a={3} f={3} /><span className="lbl">Pens 4-2</span></header>
          <div className="ph-over">
            <p className="lbl">The room feels</p>
            <p className="head huge"><Big t={th.id}>Euphoric</Big></p>
            <p className="body">Montiel scores. Argentina are world champions.</p>
            <button className="b-pri">See your recap</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- 07 recap ---------- */
function Recap({ th }: { th: Theme }) {
  return (
    <div className="recap-row">
      <div className="recap fr"><Env t={th.id} />
        <ScoreHero t={th.id} text="3:3" />
        <div className="fr-in r-ui">
          <p className="lbl">Full time · World Cup final</p>
          <p className="head r-pens">Argentina win 4-2 on penalties</p>
          <ol>
            <li className="body">Messi&apos;s penalty and a Di María goal put Argentina 2-0 up.</li>
            <li className="body">Mbappé scored twice in two minutes, then again in extra time.</li>
            <li className="body">Montiel&apos;s kick won the shootout 4-2.</li>
          </ol>
          <div className="r-stats"><div><p className="head n">4</p><p className="lbl">Things learned</p></div><div><p className="head n">2/3</p><p className="lbl">Calls right</p></div></div>
          <p className="r-brand"><span className="logo">Rookie</span> <span className="lbl">Football, explained as it happens</span></p>
        </div>
      </div>
    </div>
  );
}

export { MiniPitch };

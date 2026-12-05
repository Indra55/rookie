# Rookie

**The football-obsessed friend on the sofa next to you, without the spoilers, jargon, or judgment.**

**Live demo:** [rookie.hitanshu.xyz](https://rookie.hitanshu.xyz) · [Jump to Architecture](#under-the-hood) · [Run Locally](#run-locally)

https://github.com/user-attachments/assets/a45fdd1c-ef91-44c9-bd6d-cf31a3abffa3

---

## The Fan Problem

In India, millions of people pick up cricket by osmosis, but when a World Cup Final, Champions League knockout, or Premier League clash is on, casual viewers and new fantasy players hit a wall. Sitting with friends (or watching solo with a Dream11 team on the line), four quiet frustrations ruin the experience:

1. **The "pretend you saw it" moment.** A flag goes up, the room groans, the referee draws a rectangle for VAR, and broadcast commentary assumes you already know offside, xG, and aggregate rules. Nobody wants to pause the room to ask.
2. **The spoiler trap.** Stepping out to Google a rule, a player, or why a penalty was given either breaks the emotional flow of the match or flashes the final score right in your face.
3. **The language & vibe gap.** Commentary sounds like a British textbook; real fans react in casual Hinglish or their mother tongue, and they don't watch neutrally. They want to know *"is this good for us?"*
4. **The fantasy blind spot.** Watching fantasy points jump mid-game without knowing *why* a keeper just gained +50 or why your defender quietly lost -2 makes the match feel disconnected from the numbers.

**The insight:** New fans don't need another stats dashboard or a generic chatbot bolted onto a match page. They need a sharp friend beside them who knows *exactly* what they've seen so far, explains things in their language only when they need it, and never spoils what happens next.

---

## The Experience

Rookie launches with the **2022 World Cup Final (Argentina vs France)** instrumented with real StatsBomb 360° tracking data, and lets you **paste any YouTube match highlight** (up to 15 minutes) to turn it into the exact same live companion.

### 1. A Companion That Watches *With* You (`81' ARG 2–2 FRA`)

Pick your side (Argentina, France, or neutral), your familiarity level, and your language (English, Hinglish, or 10 Indian languages). Everything on screen shifts around your point of view:

- **Room Meter & Stakes** translate raw match state into human emotion (*what a goal right now actually means for the trophy*).
- **Spoiler-proof Tension Line** lets you scrub the match while keeping future dots flat until you've reached them.
- **In the Room** surfaces sofa-style reactions and expandable **"Between the cuts"** recaps whenever a highlight reel jumps forward 20 minutes.
- **Fantasy Lens** tracks live approximate Dream11 points on every moment so new players connect on-pitch events to fantasy swings immediately.

![Rookie live watch interface at 81' ARG 2-2 FRA](docs/screenshots/watch.png)

### 2. Stop-the-Tape Breakdowns (`Explain it`)

When a confusing rule or key play happens (offside, a penalty, a red card, a clinical finish), Rookie freezes playback onto a top-down pitch built from **real StatsBomb 360° player positions** (or Gemini video positions / schematic fallback on pasted highlights), draws the sightlines, and narrates what happened step by step.

For first-time fans, **auto-explain** opens automatically 2.5 seconds after an unlearned rule, teaches it once, and smoothly resumes the match on a 5-second countdown.

![StatsBomb 360 telestrator breaking down Mbappe's 81' goal](docs/screenshots/telestrator.png)

### 3. Spoiler-Free Ask, Indian Voice & Bring Your Own Match

| Ask Anything, Without Spoilers | Bring Any Match (Plus a Warm-Up Game) |
|---|---|
| ![Ask Kicks panel](docs/screenshots/ask.png) | ![Rookie landing hero](docs/screenshots/landing.png) |
| Streams answers strictly from what has happened up to the current second (`<= matchT`), with 3-turn memory, clickable `[#moment]` replay jumps, and **Sarvam AI** voice I/O in 10 Indian languages. | Watch the featured 2022 Final, paste any public YouTube highlight, or take on an interactive **Penalty Shootout** mini-game with real keeper physics right on the landing page. |

### Details That Make It Feel Like Football

- **Fan Dex (adaptive verbosity):** Rookie remembers what you've already learned. Moment cards automatically tighten from `full` → `short` → `headline` over the match, just like a friend who stops re-explaining offside the third time it happens.
- **Call It:** Pauses right before high-stakes penalties so you can make your call before the kick is taken.
- **Player Cards without spoilers:** Tap any player for a waist-up cutout (TheSportsDB) and career context from a ~1 MB Transfermarkt CC0 dataset strictly filtered to *before* matchday.
- **Kicks:** An expressive animated mascot who reacts to goals, cards, and misses, and juggles the ball while matches load.

---

## Product & AI Design Decisions

Building a real-time sports AI product taught four core lessons that shaped every part of Rookie:

1. **Code owns the truth; AI owns the voice.**
   LLMs are great at warm, conversational phrasing in Hinglish and terrible at match math. Deterministic code computes every score, clock minute, distance, mood, stakes scenario, and Dream11 point. A strict `numbersOk` validator rejects any model output containing a digit absent from the input facts, and measured distances are blocked unless backed by real 360° coordinates.
2. **Zero spoilers is a hard data boundary, not a prompt.**
   Asking an LLM "please don't mention future goals" leaks constantly. Instead, feed cards, Ask context, fantasy tables, tension curves, and Transfermarkt history are all hard-clipped to `<= matchT` before the UI or model ever sees them.
3. **Engineered for messy real-world failures.**
   - *YouTube channel blocks external embedding?* Rookie automatically searches for verified, embeddable highlight mirrors of the same match, or falls back cleanly to **Match Tracker mode** (a live halftone pitch clock with a YouTube pop-out button).
   - *Match data API quota exhausted?* A zero-key **ESPN match & crest provider** verifies fixtures, lineups, and logos automatically, with API-Football as backup.
   - *Gemini 503 overload or Groq rate limit?* Multi-model fallback chains, backoff retries with live status notes, warmed caches, and deterministic templates keep the app alive with zero dead screens. `ROOKIE_OFFLINE=1` runs the entire experience with no API keys at all.
4. **Matchday zine craft over generic AI UI.**
   Instead of another dark-mode chatbot wrapper, Rookie draws from screen-printed halftone sports posters, floodlit night stadiums, and perforated match tickets, designed mobile-first with sticky video controls and horizontal swipe rows.

---

## Under the Hood

### Swappable Live-Feed Seam

The entire Watch UI depends on a two-method `DataSource` contract ([lib/feed.ts](lib/feed.ts)):

```ts
export interface DataSource {
  subscribe(cb: (moment: Moment | null, state: MatchState) => void): () => void;
  now(): MatchTime;
}
```

Today `HighlightSource` drives it from either the featured StatsBomb 360° bundle or any indexed YouTube highlight. Swapping in Opta, StatsBomb Live, or an internal Dream11 live match socket requires **zero UI or API changes**.

### 1. Deterministic Core vs. Guarded AI Layer

```mermaid
flowchart LR
  SRC["DataSource"] --> ENG["Match Engine (<= matchT)"]
  ENG --> UI["Watch UI"]

  ENG -->|"structured facts"| ROUTE["API Routes"]
  ROUTE --> CACHE["Warmed Cache"]
  CACHE -->|"hit"| UI
  CACHE -->|"miss"| GROQ["Groq Models"]
  GROQ --> GUARD["Schema + numbersOk"]
  GUARD -->|"pass"| UI
  GUARD -->|"reject or timeout"| TPL["Templates"]
  TPL --> UI

  UI <-->|"TTS / STT / Translate"| SARVAM["Sarvam AI"]
  SARVAM <--> KV["KV Cache"]
```

### 2. Any-Match YouTube Indexing (`POST /api/index`)

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant API as Next.js API
  participant YT as YouTube + Mirrors
  participant G as Gemini Video
  participant DATA as ESPN / API-Football
  participant KV as Redis / KV

  C->>API: POST /api/index (YouTube URL)
  API->>YT: Check embeddability (find mirrors if blocked)
  API->>KV: Check bundle cache by videoId
  alt Cached
    API-->>C: 200 { bundleId }
  else New job (after(), maxDuration 300s)
    API-->>C: 202 { jobId }
    API->>G: Watch highlight (teams, kits, clock, moments)
    G-->>API: Zod-validated JSON (model fallback + 503 retries)
    API->>DATA: Verify H2H fixture, events, lineups, crests
    DATA-->>API: Verified match data (or AI-detected fallback)
    opt Unplaced key events
      API->>G: Targeted locate pass for missing timestamps
    end
    API->>KV: Save MatchBundle + progress = Ready
    C->>API: Poll GET /api/index/{jobId} (opens /watch/yt-{videoId})
  end
```

### Model Routing & Guardrails

Configured in [config/models.ts](config/models.ts):

| Task | Model Chain | Budget | Fallback / Guard |
|---|---|---|---|
| Telestrator & recap | Groq `openai/gpt-oss-120b` | 6–8s | Strict JSON schema, element ID check, `numbersOk`, templates |
| Card, mood & stakes lines | Groq `qwen/qwen3.8-27b` → `openai/gpt-oss-120b` | 3s | Sentence check, `numbersOk`, warmed cache, templates |
| Streaming Ask | Groq `openai/gpt-oss-120b` → `qwen/qwen3.8-27b` | 8s | Hard-clipped to `matchT`, per-IP rate limit, deterministic fallback |
| YouTube video indexing | Gemini `gemini-3.5-flash` (+ 3 fallbacks) | 225s | Overload retry loop, Zod validation retry, 15m cap, 3 jobs/hr/IP |
| Commentary jargon | Groq `whisper-large-v3-turbo` | offline | Precomputed in `data/jargon.json` |
| Indian voice & translation | Sarvam `bulbul:v3` / `saaras:v4` / `mayura:v1` | 12–20s | Content-hash KV cache, Web Speech API fallback |

<details>
<summary><strong>Featured match preprocessing pipeline (<code>scripts/</code>)</strong></summary>

1. `fetch_statsbomb.py`: Downloads 2022 World Cup Final events, lineups, and 360° freeze frames.
2. `extract_frames.py` + `ocr_clock.py`: Samples the highlight at 2 fps and OCRs the broadcast clock via Tesseract (825/826 frames read).
3. `build_segments.py`: Separates live play from replays using `match_clock - video_time` continuity (`data/overrides.json` handles the shootout).
4. `build_moments.py` + `build_series.py`: Classifies 79 key moments and builds freeze frames, passing chains, Call It pauses, tension, and momentum series.
5. `transcribe.py` + `jargon.py` + `build_player_db.py`: Extracts commentary jargon and builds the gzipped top-3,000 Transfermarkt player DB.

</details>

---

## Run Locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

| Env Var | Purpose | Required? |
|---|---|---|
| `GROQ_API_KEY` | Live LLM phrasing and streaming Ask (`ROOKIE_OFFLINE=1` bypasses) | Optional |
| `GEMINI_API_KEY` | Video understanding for "Bring your own match" | For indexing |
| `API_FOOTBALL_KEY` | Backup fixture verification and player photos (ESPN runs zero-key) | Optional |
| `SARVAM_API_KEY` | 10 Indian languages, Indian TTS voices, multilingual STT | Optional |
| `THESPORTSDB_KEY` | Higher rate limits for waist-up Player Card cutouts (defaults to free key) | Optional |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis / Vercel KV (defaults to `.cache/kv` locally) | Production |
| `ROOKIE_ADMIN_KEY` | Passcode for the private `/stats` analytics dashboard | Optional |
| `NEXT_PUBLIC_LOCAL_VIDEO` | `1` uses local `wc2022.mp4` via `/api/dev-video` (`?player=youtube\|local\|tracker`) | Optional |

### Verification

```bash
npm test          # 141 Vitest tests across 6 suites (core, index, Gemini retries, flags, penalty, UI)
npm run typecheck # tsc --noEmit
npm run warm      # Pre-populate data/explain.cache.json against a running server
```

## Data Attribution

StatsBomb Open Data (2022 World Cup Final), ESPN & API-Football (indexed fixtures, lineups, crests), TheSportsDB (player cutouts), and Transfermarkt Datasets CC0 (match-day player history). Fantasy points approximate Dream11 football scoring ([config/fantasy_points.ts](config/fantasy_points.ts)) and are explicitly labeled as approximate in the UI.

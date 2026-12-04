# Rookie

**Live demo:** [rookie.hitanshu.xyz](https://rookie.hitanshu.xyz)

Real-time AI match companion for fans new to football. Deterministic match telemetry drives the clock, rules, stakes, mood, and approximate Dream11 fantasy points; LLMs only phrase what happened in English, Hinglish, or 10 Indian languages, with zero spoilers.

https://github.com/user-attachments/assets/a45fdd1c-ef91-44c9-bd6d-cf31a3abffa3

## Engineering Invariants

- **Zero spoilers**: Feed cards, Ask context, fantasy tables, and Transfermarkt player career stats are hard-clipped to `<= matchT`.
- **Zero fabricated numbers**: Code computes every score, minute, distance, xG, and fantasy point. `numbersOk` rejects any LLM output containing a digit absent from the input facts; rule explanations use deterministic templates.
- **Zero-key resilience**: Every AI route enforces a latency budget, model fallback chain, warmed cache (`data/explain.cache.json`), and deterministic template fallback. `ROOKIE_OFFLINE=1` runs the entire app with no API keys.
- **Live-feed ready**: The UI depends only on a two-method `DataSource` interface (`subscribe`, `now`). Replacing `HighlightSource` with Opta, StatsBomb Live, or an internal Dream11 socket requires zero UI or API changes.

## Product Walkthrough

### Live Match Companion (`81' ARG 2-2 FRA`)

Real-time score, Room Meter, Stakes, tension scrubber, momentum bar, moment feed with approximate Dream11 points, and "In the room" lines synced to playback.

![Rookie live watch interface at 81' ARG 2-2 FRA](docs/screenshots/watch.png)

### StatsBomb 360 Telestrator (`Explain it`)

Freezes playback onto a top-down SVG pitch built from real StatsBomb 360 freeze frames (or Gemini video positions / schematic fallback for indexed matches) and narrates the play step by step. Measured distances are blocked unless `positions === "real"`.

![StatsBomb 360 telestrator breaking down Mbappe's 81' goal](docs/screenshots/telestrator.png)

| Spoiler-Free Ask + Multilingual Voice | Landing & Bring Your Own Match |
|---|---|
| ![Ask Kicks panel](docs/screenshots/ask.png) | ![Rookie landing hero](docs/screenshots/landing.png) |
| Streams answers from `stateAt(matchT)` with 3-turn memory, clickable `[#moment-id]` replay jumps, and Sarvam voice I/O. | Demos on the 2022 World Cup Final or any pasted YouTube highlight (up to 15 min) normalized into the same `MatchBundle`. |

### Additional Modules

| Module | Behavior |
|---|---|
| **Adaptive Feed & Fan Dex** | Cards shorten (`full` -> `short` -> `headline`) as concepts are learned; highlight skips collapse into expandable "Between the cuts" gaps. |
| **Room Meter, Stakes & Call It** | Team-perspective mood, live scenario stakes (league, knockout, two-legged aggregate, extra time, shootout), and pre-penalty prediction prompts. |
| **Fantasy Lens** | Live approximate Dream11 points table (`config/fantasy_points.ts`), per-moment point swings, and per-player scoring breakdowns. |
| **Player Cards** | API-Football cutouts paired with a ~1 MB gzipped Transfermarkt CC0 dataset (`data/player_db.json.gz`), filtered strictly to pre-match months. |
| **Embed Fallback (`TrackerPitch`)** | Auto-switches to a live halftone StatsBomb pitch clock when a YouTube channel blocks external embedding (e.g., FIFA `agrGb25mJzs`). |

## Architecture

### 1. Deterministic Core vs. Guarded AI Layer

```mermaid
flowchart LR
  SRC["DataSource"] --> ENG["Match Engine"]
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
  participant G as Gemini Video
  participant AF as API-Football
  participant KV as Redis / KV

  C->>API: POST /api/index (YouTube URL)
  API->>KV: Check bundle cache by videoId
  alt Cached
    API-->>C: 200 { bundleId }
  else New job (after(), maxDuration 300s)
    API-->>C: 202 { jobId }
    API->>G: Analyze video (teams, kits, clock, moments)
    G-->>API: Zod-validated JSON (1 retry on error)
    API->>AF: Match H2H fixture, events, lineups, stats
    AF-->>API: Verified events (or unverified fallback)
    opt Unplaced key events
      API->>G: Targeted locate pass for missing timestamps
    end
    API->>KV: Save MatchBundle + progress = Ready
    C->>API: Poll GET /api/index/{jobId} (opens /watch/yt-{videoId})
  end
```

## Model Routing & Budgets

Configured in [config/models.ts](config/models.ts):

| Task | Model Chain | Budget | Fallback / Guard |
|---|---|---|---|
| Telestrator & recap | Groq `openai/gpt-oss-120b` | 6-8s | Strict JSON schema, element ID check, `numbersOk`, templates |
| Card, mood & stakes lines | Groq `qwen/qwen3.8-27b` -> `openai/gpt-oss-120b` | 3s | Sentence check, `numbersOk`, warmed cache, templates |
| Streaming Ask | Groq `openai/gpt-oss-120b` -> `qwen/qwen3.8-27b` | 8s | Clipped to `matchT`, per-IP rate limit, deterministic fallback |
| YouTube video indexing | Gemini `gemini-3.5-flash` (+ 3 fallbacks) | 225s | Zod validation retry, 15m cap, 3 jobs/hr/IP |
| Commentary jargon | Groq `whisper-large-v3-turbo` | offline | Precomputed in `data/jargon.json` |
| Indian voice & translation | Sarvam `bulbul:v3` / `saaras:v4` / `mayura:v1` | 12-20s | Content-hash KV cache, Web Speech API fallback |

## Live Feed Interface & Data Pipeline

**Live feed contract ([lib/feed.ts](lib/feed.ts)):**

```ts
export interface DataSource {
  subscribe(cb: (moment: Moment | null, state: MatchState) => void): () => void;
  now(): MatchTime;
}
```

**Featured match preprocessing (`scripts/`):**
1. `fetch_statsbomb.py`: Downloads WC 2022 Final events, lineups, and 360 freeze frames.
2. `extract_frames.py` + `ocr_clock.py`: Samples local highlight at 2 fps and OCRs the broadcast clock with Tesseract (825/826 frames read).
3. `build_segments.py`: Separates live play from replays via `match_clock - video_time` continuity (`data/overrides.json` covers the shootout).
4. `build_moments.py` + `build_series.py`: Classifies 79 moments and builds freeze frames, passing chains, Call It pauses, tension, and momentum curves.
5. `transcribe.py` + `jargon.py` + `build_player_db.py`: Generates commentary jargon and the top-3,000 Transfermarkt player DB.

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
| `API_FOOTBALL_KEY` | Verified fixture events, lineups, and player photos | Optional |
| `SARVAM_API_KEY` | 10 Indian languages, Indian TTS voices, multilingual STT | Optional |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis / Vercel KV (defaults to `.cache/kv` locally) | Production |
| `NEXT_PUBLIC_LOCAL_VIDEO` | `1` uses local `wc2022.mp4` via `/api/dev-video` (`?player=youtube\|local\|tracker`) | Optional |

### Verification

```bash
npm test          # 132 Vitest tests (engine, indexer, flags, penalty, UI)
npm run typecheck # tsc --noEmit
npm run warm      # Pre-populate data/explain.cache.json against running server
```

## Data Attribution

StatsBomb Open Data (2022 Final), API-Football (indexed fixtures & photos), Transfermarkt Datasets CC0 (match-day player history). Fantasy points approximate Dream11 football scoring (`config/fantasy_points.ts`) and are labeled as approximate in the UI.

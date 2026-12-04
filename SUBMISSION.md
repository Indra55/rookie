**Rookie: Real-time AI companion for new football fans**

**Problem:** New fans watching a live match feel left out. Broadcast commentary assumes you already know offside, VAR, xG, extra time, and fantasy scoring, while looking rules up mid-game breaks the flow or spoils play.

**Solution:** Rookie sits beside the match and explains key moments without spoilers. Moment cards explain what happened and why it matters, then shorten as you learn (tracked in Fan Dex). "Explain it" pauses on a top-down pitch built from real StatsBomb 360 positions and narrates the play step by step. A mood meter, tension scrubber, stakes panel, Call It predictions, spoiler-free Ask Q&A, and an approximate Dream11 fantasy lens run in English, Hinglish, or 10 Indian languages with voice. It demos on the 2022 World Cup final and any YouTube highlight; a `DataSource` interface swaps in a live feed with zero UI changes.

**AI tools:** Code computes all facts; models only phrase output, backed by a numeric hallucination guard and template fallbacks. Groq (`gpt-oss-120b`, `qwen/qwen3.8-27b`, `whisper-large-v3-turbo`) powers scripts, Ask, and captions; Gemini indexes YouTube highlights with API-Football; Sarvam AI (`bulbul:v3`, `saaras:v4`, `mayura:v1`) powers Indian voice and translation.

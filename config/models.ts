// Every model id lives here. All of them are open-weight models served by Groq.
// Each Groq model has its own rate limit (8k tokens/min on the current key), so each job lists a chain:
// on a rate limit or a bad answer the next model is tried, and after that the route's template.
export const MODELS = {
  // Telestrator scripts and the recap need strict JSON and careful reasoning.
  script: ["openai/gpt-oss-120b"],
  // One-liners are plain text. qwen3.8-27b wrote the most natural Hinglish in testing (0.2s, ~200 tokens).
  // gpt-oss-20b was tested and left out: it ignored the Hinglish setting, failed strict JSON and invented details
  // ("the ball flies like a bullet" for a free kick it knew nothing about). A template beats a made-up fact.
  line: ["qwen/qwen3.8-27b", "openai/gpt-oss-120b"],
  ask: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"],
  whisper: "whisper-large-v3-turbo", // offline only, see scripts/transcribe.py
} as const;

export const BUDGET_MS = { line: 3000, explain: 8000, ask: 8000, recap: 6000 } as const;

/** Model-specific request options. */
export const EXTRA: Record<string, Record<string, unknown>> = {
  "openai/gpt-oss-120b": { reasoning_effort: "low", include_reasoning: false },
  "qwen/qwen3.8-27b": { reasoning_effort: "none" },
};

/**
 * Gemini watches a pasted highlight once, at index time, and never at runtime (Groq writes every word the viewer reads).
 * gemini-3.8-flash: the GA Flash model on the Gemini API models page (checked Dec 2026). It reads public
 * YouTube URLs directly at ~1 frame per second. GEMINI_MODEL overrides it without a code change.
 */
export const GEMINI = {
  model: process.env.GEMINI_MODEL ?? "gemini-3.8-flash",
  /** Tried in order when the main model is overloaded (503 "high demand" happens at peak times). Comma-separated in GEMINI_FALLBACK_MODELS. */
  fallbacks: (process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.7-flash,gemini-3.5-flash,gemini-3.5-flash-lite").split(",").map((s) => s.trim()).filter(Boolean),
  /** One call's limit. A 10-minute highlight takes 30 to 90 s when the model isn't overloaded. */
  timeoutMs: 150_000,
  /** The whole Gemini step, retries and fallbacks included, so the job fits a 300 s function with time to spare. */
  budgetMs: 225_000,
  /** Hard cap on how much video Gemini is sent when the length could not be checked up front. */
  maxSeconds: 900,
} as const;

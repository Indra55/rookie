import { MODELS } from "@/config/models";
import { json, matchKey, cached, remember } from "@/lib/groq";
import { momentOrNull, parsePrefs } from "@/lib/context";
import { loadMatch } from "@/lib/load";
import { facts } from "@/lib/moments";
import { finalRules, systemPrompt } from "@/lib/prompts";
import { buildScene, templateScript, validateScript, type Script } from "@/lib/scenes";

const SCHEMA = {
  type: "object", additionalProperties: false, required: ["title", "steps", "takeaway", "concept"],
  properties: {
    title: { type: "string" },
    steps: { type: "array", items: { type: "object", additionalProperties: false, required: ["say", "show", "focus"],
      properties: { say: { type: "string" }, show: { type: "array", items: { type: "string" } }, focus: { type: ["string", "null"] } } } },
    takeaway: { type: "string" }, concept: { type: "string" },
  },
};

const QUALITY = {
  real: "Positions are real tracking data. Distances in the facts are measured and can be said.",
  approx: "Positions were read approximately off the video. Never state a distance in metres or yards. Say \"about level\", \"just ahead\" and similar.",
  schematic: "The board is an illustration, not real positions. Never describe exact positions or distances. Talk about the idea, with the real names.",
};

export async function POST(req: Request) {
  const rawBody = await req.json().catch(() => null);
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) ? rawBody : {};
  const mx = await loadMatch(body.bundleId);
  if (!mx) return Response.json({ error: "unknown match" }, { status: 404 });
  const m = momentOrNull(mx, body.momentId);
  if (!m) return Response.json({ error: "unknown moment" }, { status: 404 });
  const scene = buildScene(mx, m);
  if (!scene) return Response.json({ error: "no scene for this moment" }, { status: 404 });
  const p = parsePrefs(body);
  const known = p.known.includes(m.concept);
  const fallback = templateScript(mx, m, scene, p.level, p.lang);
  // narrated neutrally (the room meter and cards carry the team angle), which keeps the cache small
  const key = matchKey(mx.id, ["explain", m.id, p.level, p.lang, known ? 1 : 0]);
  const hit = cached<Script>(key);
  if (hit) return Response.json({ scene, script: hit, source: "cache" });

  const elements = Object.fromEntries(Object.entries(scene.elements).map(([id, e]) => [id, e.desc]));
  const raw = await json<Script>({
    models: MODELS.script, name: "telestrator", schema: SCHEMA, budget: "explain", maxTokens: 1400,
    messages: [
      { role: "system", content: systemPrompt(mx, p.level, p.lang, "NEU", p.known) + "\nYou are directing an animated telestrator over a top-down pitch. The video is paused." },
      { role: "user", content: [
        `Moment facts: ${JSON.stringify({ ...facts(mx, m), ...scene.facts })}`,
        `positionsQuality: ${scene.quality}. ${QUALITY[scene.quality]}`,
        `Drawable elements (id: what it shows): ${JSON.stringify(elements)}`,
        `Concept to teach: ${m.concept}${known ? " (already known, so a quick reminder only)" : ""}.`,
        "Write 3 to 6 steps. Each step: say (at most 22 words, read aloud), show (element ids to reveal in this step, from the list only), focus (one id or null).",
        "Reveal elements in an order that builds the picture. Every element should appear at least once. takeaway: at most 15 words. title: at most 6 words.",
        `concept must be "${m.concept}".`,
        finalRules(p.lang),
      ].join("\n") },
    ],
  });
  const script = validateScript(raw, scene);
  if (script) { script.concept = m.concept; remember(key, script); }
  return Response.json({ scene, script: script ?? fallback, source: script ? "groq" : "template" });
}

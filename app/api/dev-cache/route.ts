import { memorySnapshot } from "@/lib/groq";

/** Development only: lets scripts/warm_cache.ts save what the routes generated into data/explain.cache.json. */
export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response("Not found", { status: 404 });
  return Response.json(memorySnapshot());
}

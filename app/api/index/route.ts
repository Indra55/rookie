import { after } from "next/server";
import { cachedBundleFor, createJob, runJob, runningJobFor } from "@/lib/index/jobs";
import { checkVideo, youtubeId } from "@/lib/index/youtube";
import { hasGemini } from "@/lib/index/gemini";
import { store } from "@/lib/store";

// Indexing runs after the response, inside this function's time budget (300 s is the Vercel Hobby maximum).
export const maxDuration = 300;

const NEW_JOBS_PER_HOUR = 3;
const no = (error: string, status = 400, code?: string) => Response.json(code ? { error, code } : { error }, { status });

/** { url } -> { bundleId } when the match is already indexed, else { jobId } to poll. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const id = youtubeId(String(body.url ?? ""));
  if (!id) return no("That doesn't look like a YouTube link. Paste a youtube.com/watch, youtu.be or Shorts link.");

  const cached = await cachedBundleFor(id);
  if (cached) return Response.json({ bundleId: cached });
  const running = await runningJobFor(id);
  if (running) return Response.json({ jobId: running.id });
  if (!hasGemini()) return no("Indexing isn't set up on this server yet. The featured final still works.", 503);

  // only new work is limited: cached matches open for everyone, as often as they like
  // (not in development: on localhost every request is the same visitor)
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const n = process.env.NODE_ENV === "development" ? 0 : await store.incr(`rl:index:${ip}`, 3600);
  if (n > NEW_JOBS_PER_HOUR) return no(`You can index ${NEW_JOBS_PER_HOUR} new matches an hour. Matches someone already indexed still open straight away.`, 429);

  const check = await checkVideo(id);
  if (!check.ok) return no(check.reason ?? "That video can't be used.", check.code === "EMBED_DISABLED" ? 422 : 400, check.code);
  const job = await createJob(id);
  after(() => runJob(job, check));
  return Response.json({ jobId: job.id });
}

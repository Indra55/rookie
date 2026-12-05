import { after } from "next/server";
import { cachedBundleFor, createJob, runJob, runningJobFor } from "@/lib/index/jobs";
import { checkVideo, findEmbeddableMirrors, youtubeId } from "@/lib/index/youtube";
import { hasGemini } from "@/lib/index/gemini";

// Indexing runs after the response, inside this function's time budget (300 s is the Vercel Hobby maximum).
export const maxDuration = 300;

const no = (error: string, status = 400, code?: string) => Response.json(code ? { error, code } : { error }, { status });

/** { url, allowTracker? } -> { bundleId } when the match is already indexed, else { jobId } to poll. */
export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const id = youtubeId(String(body.url ?? ""));
  if (!id) return no("That doesn't look like a YouTube link. Paste a youtube.com/watch, youtu.be or Shorts link.");

  const cached = await cachedBundleFor(id);
  if (cached) return Response.json({ bundleId: cached });
  const running = await runningJobFor(id);
  if (running) return Response.json({ jobId: running.id });
  if (!hasGemini()) return no("Indexing isn't set up on this server yet. The featured final still works.", 503);

  const allowTracker = body.allowTracker === true;
  const check = await checkVideo(id, { allowUnembeddable: allowTracker });
  if (!check.ok) {
    if (check.code === "EMBED_DISABLED") {
      const { videoTitle, mirrors } = await findEmbeddableMirrors(check.title, id, 3);
      return Response.json(
        { error: check.reason, code: check.code, videoTitle, mirrors },
        { status: 422 },
      );
    }
    return no(check.reason ?? "That video can't be used.", 400, check.code);
  }
  const job = await createJob(id);
  after(() => runJob(job, check));
  return Response.json({ jobId: job.id });
}

import { cancelJob, getJob } from "@/lib/index/jobs";

/** { status, step, stepName, progress, bundleId?, error?, code?, note? } */
export async function GET(_req: Request, ctx: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await ctx.params;
  const j = await getJob(jobId);
  if (!j) return Response.json({ error: "No such indexing job. It may have expired." }, { status: 404 });
  // a rough bar: Gemini's step takes most of the time, so it gets most of the bar
  const progress = j.status === "done" ? 1 : [0.05, 0.7, 0.85, 1][j.step] ?? 0;
  return Response.json({ status: j.status, step: j.step, stepName: j.stepName, progress, bundleId: j.bundleId, error: j.error, retryable: j.retryable, code: j.code, note: j.note, startedAt: j.startedAt }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await ctx.params;
  const j = await cancelJob(jobId);
  return j ? Response.json({ status: j.status }) : Response.json({ error: "No such job" }, { status: 404 });
}

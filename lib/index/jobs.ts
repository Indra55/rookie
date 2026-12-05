import "server-only";
import { randomUUID } from "node:crypto";
import { loadBundle, saveBundle } from "../load";
import { store } from "../store";
import { indexVideo, STEPS } from "./build";
import { IndexError, type IndexErrorCode } from "./gemini";
import type { VideoCheck } from "./youtube";

export interface Job {
  id: string; videoId: string; status: "running" | "done" | "error" | "cancelled";
  step: number; stepName: string; startedAt: number; updatedAt: number;
  bundleId?: string; error?: string; retryable?: boolean;
  /** Why the current step is taking longer (Gemini overloaded and being retried). */
  note?: string;
  code?: IndexErrorCode;
}
const jobKey = (id: string) => `job:${id}`;
const byVideo = (videoId: string) => `jobv:${videoId}`;
const DAY = 86400;
/** A job not heard from in this long died with its function (time limit, crash, deploy). */
const STALE_MS = 330_000;

export async function getJob(id: string): Promise<Job | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const j = await store.get<Job>(jobKey(id));
  if (j?.status === "running" && Date.now() - j.updatedAt > STALE_MS) {
    const dead: Job = { ...j, status: "error", error: "Indexing stopped before it finished. Try again.", retryable: true, updatedAt: Date.now() };
    await store.set(jobKey(id), dead, { ttlSec: DAY });
    return dead;
  }
  return j;
}

/** A job already running for this video, so two people pasting the same link share one. */
export async function runningJobFor(videoId: string): Promise<Job | null> {
  const id = await store.get<string>(byVideo(videoId));
  const j = id ? await getJob(id) : null;
  return j?.status === "running" ? j : null;
}

export async function createJob(videoId: string): Promise<Job> {
  const now = Date.now();
  const job: Job = { id: randomUUID(), videoId, status: "running", step: 0, stepName: STEPS[0], startedAt: now, updatedAt: now };
  await store.set(jobKey(job.id), job, { ttlSec: DAY });
  await store.set(byVideo(videoId), job.id, { ttlSec: 600 });
  return job;
}

export async function cancelJob(id: string): Promise<Job | null> {
  const j = await getJob(id);
  if (!j || j.status !== "running") return j;
  const out: Job = { ...j, status: "cancelled", updatedAt: Date.now() };
  await store.set(jobKey(id), out, { ttlSec: DAY });
  await store.del(byVideo(j.videoId));
  return out;
}

/** Runs in the background (after the POST has answered). Every step re-reads the job so a cancel sticks. */
export async function runJob(job: Job, check: VideoCheck): Promise<void> {
  const ctrl = new AbortController();
  const save = async (patch: Partial<Job>) => {
    const cur = await store.get<Job>(jobKey(job.id));
    if (cur?.status === "cancelled") { ctrl.abort(); throw new IndexError("cancelled", "Indexing was cancelled.", false); }
    await store.set(jobKey(job.id), { ...(cur ?? job), ...patch, updatedAt: Date.now() }, { ttlSec: DAY });
  };
  try {
    const bundle = await indexVideo(job.videoId, check, (step) => save({ step, stepName: STEPS[step] }), ctrl.signal, (note) => save({ note: note ?? undefined }));
    await save({ step: 2 });
    await saveBundle(bundle);
    await save({ status: "done", step: 3, stepName: STEPS[3], bundleId: bundle.id });
  } catch (e) {
    const err = e instanceof IndexError ? e : new IndexError(String((e as Error)?.stack ?? e), "Something went wrong while indexing. Try again.");
    console.warn("index job", job.id, job.videoId, err.message.slice(0, 300));
    const cur = await store.get<Job>(jobKey(job.id));
    if (cur?.status !== "cancelled") await store.set(jobKey(job.id), { ...(cur ?? job), status: "error", error: err.userMessage, retryable: err.retryable, code: err.code, note: undefined, updatedAt: Date.now() }, { ttlSec: DAY });
  } finally {
    await store.del(byVideo(job.videoId));
  }
}

export const cachedBundleFor = async (videoId: string) => ((await loadBundle(`yt-${videoId}`)) ? `yt-${videoId}` : null);

import { createReadStream, statSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";

/**
 * Development only: streams the local preprocessing copy of the highlight so the app can be tried
 * offline. Production never serves the video; it embeds the official YouTube upload.
 */
export async function GET(req: Request) {
  if (process.env.NODE_ENV !== "development") return new Response("Not found", { status: 404 });
  const file = join(process.cwd(), process.env.LOCAL_VIDEO_FILE ?? "wc2022.mp4");
  let size: number;
  try { size = statSync(file).size; } catch { return new Response("No local video", { status: 404 }); }
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") ?? "");
  const start = m?.[1] ? Number(m[1]) : 0;
  const end = m?.[2] ? Number(m[2]) : Math.min(start + 4_000_000, size - 1);
  const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
  return new Response(stream, {
    status: m ? 206 : 200,
    headers: { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1), ...(m ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}) },
  });
}

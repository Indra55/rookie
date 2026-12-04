import { createReadStream, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Streams the local highlight MP4 with proper HTTP Range + HEAD + caching support.
 * Active in development, or in production when NEXT_PUBLIC_LOCAL_VIDEO=1.
 * On AWS, nginx intercepts /video/wc2022.mp4 directly via sendfile for edge caching.
 */
function resolveVideo() {
  const allowed = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_LOCAL_VIDEO === "1";
  if (!allowed) return null;
  const file = join(/*turbopackIgnore: true*/ process.cwd(), process.env.LOCAL_VIDEO_FILE ?? "wc2022.mp4");
  try {
    const st = statSync(file);
    return { file, size: st.size, mtime: st.mtime.toUTCString(), etag: `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"` };
  } catch {
    return null;
  }
}

function baseHeaders(v: NonNullable<ReturnType<typeof resolveVideo>>) {
  return {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    ETag: v.etag,
    "Last-Modified": v.mtime,
    "X-Accel-Buffering": "no",
  };
}

export async function HEAD() {
  const v = resolveVideo();
  if (!v) return new Response(null, { status: 404 });
  return new Response(null, { status: 200, headers: { ...baseHeaders(v), "Content-Length": String(v.size) } });
}

export async function GET(req: Request) {
  const v = resolveVideo();
  if (!v) return new Response("Not found", { status: 404 });

  const range = req.headers.get("range");
  let start = 0;
  let end = v.size - 1;
  let partial = false;

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (!m[1] && !m[2])) {
      return new Response("Range Not Satisfiable", { status: 416, headers: { "Content-Range": `bytes */${v.size}` } });
    }
    if (m[1] === "") {
      const suffix = Number(m[2]);
      start = Math.max(0, v.size - suffix);
      end = v.size - 1;
    } else {
      start = Number(m[1]);
      end = m[2] ? Math.min(Number(m[2]), v.size - 1) : v.size - 1;
    }
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= v.size) {
      return new Response("Range Not Satisfiable", { status: 416, headers: { "Content-Range": `bytes */${v.size}` } });
    }
    partial = true;
  }

  const fsStream = createReadStream(/*turbopackIgnore: true*/ v.file, { start, end, highWaterMark: 256 * 1024 });
  const abort = () => fsStream.destroy();
  req.signal.addEventListener("abort", abort, { once: true });

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      fsStream.on("data", (chunk) => {
        try {
          controller.enqueue(typeof chunk === "string" ? Buffer.from(chunk) : new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
          if (controller.desiredSize !== null && controller.desiredSize <= 0) fsStream.pause();
        } catch {
          fsStream.destroy();
        }
      });
      fsStream.on("end", () => {
        req.signal.removeEventListener("abort", abort);
        try { controller.close(); } catch { /* already closed */ }
      });
      fsStream.on("error", (err) => {
        req.signal.removeEventListener("abort", abort);
        try { controller.error(err); } catch { /* already closed */ }
      });
    },
    pull() {
      fsStream.resume();
    },
    cancel() {
      req.signal.removeEventListener("abort", abort);
      fsStream.destroy();
    },
  });

  return new Response(body, {
    status: partial ? 206 : 200,
    headers: {
      ...baseHeaders(v),
      "Content-Length": String(end - start + 1),
      ...(partial ? { "Content-Range": `bytes ${start}-${end}/${v.size}` } : {}),
    },
  });
}

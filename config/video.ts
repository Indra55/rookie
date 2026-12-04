// The highlight on screen. segments.json maps THIS cut to the match clock, so changing the video
// means re-running the pipeline in /scripts.
export const VIDEO = {
  youtubeId: "agrGb25mJzs",
  title: "FIFA official highlights: Argentina v France, 2022 World Cup final",
  duration: 716,
};
// In development, /video/wc2022.mp4 rewrites to /api/dev-video; in production (when NEXT_PUBLIC_LOCAL_VIDEO=1),
// nginx serves /video/wc2022.mp4 directly so Cloudflare caches it at the edge, or NEXT_PUBLIC_VIDEO_URL overrides it.
export const USE_LOCAL_VIDEO =
  process.env.NEXT_PUBLIC_LOCAL_VIDEO === "1" ||
  (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_LOCAL_VIDEO !== "0");

export const LOCAL_VIDEO_SRC = process.env.NEXT_PUBLIC_VIDEO_URL || "/video/wc2022.mp4";

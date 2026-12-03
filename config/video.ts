// The highlight on screen. segments.json maps THIS cut to the match clock, so changing the video
// means re-running the pipeline in /scripts.
export const VIDEO = {
  youtubeId: "agrGb25mJzs",
  title: "FIFA official highlights: Argentina v France, 2022 World Cup final",
  duration: 716,
};
// In development only, /api/dev-video streams the local preprocessing file. It is a 404 in production.
export const USE_LOCAL_VIDEO = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_LOCAL_VIDEO !== "0";

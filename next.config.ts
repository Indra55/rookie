import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // read with fs at runtime by /api/player, so the tracer has to be told
  outputFileTracingIncludes: { "/api/player": ["./data/player_db.json.gz"] },
  async rewrites() {
    return [{ source: "/video/wc2022.mp4", destination: "/api/dev-video" }];
  },
  turbopack: {
    root: __dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;

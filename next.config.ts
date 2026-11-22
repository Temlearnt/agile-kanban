import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  experimental: {
    agentFeedback: true,
    lockDistDir: false,
  },
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["*.run.app", "*.asia-southeast1.run.app", "localhost:3000"],
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

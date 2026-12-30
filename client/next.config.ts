import path from "node:path";
import type { NextConfig } from "next";

// The browser only talks to the Next origin. /api/* is rewritten to FastAPI,
// so the session cookie stays same-origin and CORS stays off.
const apiOrigin = (process.env.API_ORIGIN ?? "http://localhost:8000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: {
    // Pin the workspace root to client/ even though the repo root has its own
    // package-lock.json (for concurrently), so Next does not infer the repo root.
    root: path.resolve(process.cwd()),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        {
          source: "/api/:path*",
          destination: `${apiOrigin}/api/:path*`,
        },
      ],
      fallback: [],
    };
  },
};

export default nextConfig;

import type { NextConfig } from "next";

/**
 * Path the app is served under, set at build time. Empty for local dev;
 * "/~tzha/class-score-calculator" for CSC hosting. Changing it needs a rebuild.
 */
const basePath = process.env.NEXT_BASE_PATH ?? "";

/** Extra hosts allowed to submit forms, e.g. when a proxy rewrites the host. */
const allowedOrigins = (process.env.SERVER_ACTIONS_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  basePath,
  // Lets browser code (fetch, full-page reloads) add the base path itself.
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  cacheComponents: true,
  partialPrefetching: true,
  ...(allowedOrigins.length > 0 && {
    experimental: { serverActions: { allowedOrigins } },
  }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

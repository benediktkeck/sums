import type { NextConfig } from "next";
import { env } from "../../packages/core/src/env";

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
];

// The app used to be served from the website's address. Send its old paths to
// the app (SUMS_APP_URL) so bookmarks and installed shortcuts keep working.
const APP_PATHS = [
  "/uebersicht",
  "/einkommen",
  "/fixkosten",
  "/variable",
  "/ruecklagen",
  "/sparkonten",
  "/verlauf",
  "/einstellungen/:path*",
  "/datenschutz",
  "/login",
];

function appOrigin(): string | null {
  const raw = env("APP_URL")?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href.replace(/\/+$/, "") : null;
  } catch {
    return null;
  }
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  allowedDevOrigins: env("DEV_ORIGINS")?.split(",").map((s) => s.trim()).filter(Boolean),
  async redirects() {
    const app = appOrigin();
    if (!app) return [];
    // Temporary (307), so the website can take a path back later.
    return APP_PATHS.map((source) => ({ source, destination: `${app}${source}`, permanent: false }));
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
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

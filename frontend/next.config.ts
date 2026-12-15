import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// This machine's IPv4 addresses, so other devices on the LAN can use the dev
// server through `make lan` (https://<LAN IP>). Only affects `next dev`.
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((net) => net?.family === "IPv4" && !net.internal)
  .map((net) => net!.address);

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  allowedDevOrigins: lanAddresses,
  cacheComponents: true,
  partialPrefetching: true,
  typescript: {
    // Type checking runs in CI (deploy.yml) before deploy; the Docker build skips it.
    ignoreBuildErrors: process.env.SKIP_TYPECHECK === "true",
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          // Camera, mic and screen capture are only needed by this origin.
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), display-capture=(self)",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/sign-in", destination: "/login", permanent: false },
      { source: "/signin", destination: "/login", permanent: false },
      { source: "/sign-up", destination: "/register", permanent: false },
      { source: "/j/:code", destination: "/m/:code", permanent: false },
    ];
  },
};

export default nextConfig;

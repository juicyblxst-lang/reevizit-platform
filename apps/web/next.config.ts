import type { NextConfig } from "next";

const apiOrigin = process.env.REEVIZIT_API_BASE_URL?.replace(/\\/$/, "");

const nextConfig: NextConfig = {
  transpilePackages: ["@reevizit/shared"],
  async rewrites() {
    if (!apiOrigin) return [];
    return [{
      source: "/api/v1/:path*",
      destination: `${apiOrigin}/api/v1/:path*`,
    }];
  },
};

export default nextConfig;

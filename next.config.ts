import type { NextConfig } from "next";

import { apiUrl } from "./src/lib/api";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: apiUrl + "/:path*" }];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  experimental: {
    allowedDevOrigins: ['192.168.0.182'],
  },
};

export default nextConfig;
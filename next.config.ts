import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["192.168.1.3"],
  images: { remotePatterns: [{ protocol: "https", hostname: "ujahs.com" }, { protocol: "https", hostname: "www.ujahs.com" }] },
};

export default nextConfig;

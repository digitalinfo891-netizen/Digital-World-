import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["192.168.1.3"],
  images: { remotePatterns: [{ protocol: "https", hostname: "ujahs.com" }, { protocol: "https", hostname: "www.ujahs.com" }] },
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);

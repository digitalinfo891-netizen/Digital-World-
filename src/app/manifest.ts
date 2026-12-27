import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "Digital World", short_name: "Digital World",
    description: "Learn digital skills and build practical knowledge.",
    start_url: "/", display: "standalone",
    background_color: "#241039", theme_color: "#A52CCB",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }
    ]
  };
}
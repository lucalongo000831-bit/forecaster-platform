import type { MetadataRoute } from "next";

// Served only when the private access gate is off (public launch): while the
// gate is enabled, src/proxy.ts answers /robots.txt with a full Disallow.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: "/api/",
    },
    sitemap: "https://forecaster-platform.vercel.app/sitemap.xml",
  };
}

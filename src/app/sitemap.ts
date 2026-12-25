import type { MetadataRoute } from "next";

// Public launch only: while the private access gate is enabled, src/proxy.ts
// answers /sitemap.xml with an empty urlset. Only marketing and legal pages
// are listed; terminal sections require an account and stay out.
const BASE = "https://forecaster-platform.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: Array<[string, number]> = [
    ["/", 1],
    ["/plans", 0.8],
    ["/login", 0.5],
    ["/register", 0.5],
    ["/legal/terms", 0.3],
    ["/legal/privacy", 0.3],
    ["/legal/disclaimer", 0.3],
    ["/legal/methodology", 0.3],
    ["/legal/providers", 0.3],
  ];
  return pages.map(([path, priority]) => ({
    url: BASE + path,
    changeFrequency: "weekly",
    priority,
  }));
}

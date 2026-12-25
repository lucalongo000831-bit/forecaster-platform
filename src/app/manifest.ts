import type { MetadataRoute } from "next";

// Installable Friday Terminal (add-to-home-screen) with the dark blue Glass
// shell colours; src/proxy.ts lets it through while the access gate is on,
// like the favicon, so the access page itself can offer installation.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Friday Terminal — Market Intelligence",
    short_name: "Friday",
    description: "A responsive market analysis terminal with server-side financial data and explicit demo fallbacks.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#04091a",
    theme_color: "#04091a",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}

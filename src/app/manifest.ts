import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Korb – Haushalts-Einkaufswagen",
    short_name: "Korb",
    description: "Gemeinsame Einkaufsliste in Echtzeit für euren Haushalt.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    id: "/",
    orientation: "any",
    background_color: "#fafaf9",
    theme_color: "#059669",
    lang: "de",
    categories: ["shopping", "lifestyle", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Ich bin im Laden", short_name: "Im Laden", url: "/?tab=shared" },
      { name: "Privater Wagen", short_name: "Privat", url: "/?tab=private" },
    ],
  };
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Temantiket Back-office",
    short_name: "Temantiket",
    description: "Booking tiket, Visa Munakhabat Mesir, dan kas Temantiket",
    start_url: "/admin",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#eef7fe",
    theme_color: "#eef7fe",
    // Long-press the app icon for these shortcuts.
    shortcuts: [
      {
        name: "Booking tiket baru",
        short_name: "Booking",
        url: "/admin/tiket/baru",
      },
      { name: "Order VOA baru", short_name: "VOA", url: "/admin/voa/baru" },
      { name: "Pantau", short_name: "Pantau", url: "/admin/pantau" },
    ],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

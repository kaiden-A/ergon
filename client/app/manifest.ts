import type { MetadataRoute } from "next";

const shortcutIcon = {
  src: "/icons/icon-192.png",
  sizes: "192x192",
  type: "image/png",
};

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "ERGON — Own the journey. Deliver together.",
    short_name: "ERGON",
    description:
      "ERGON is a developer autonomy and execution platform: define the destination, own the journey, deliver together.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#090d0c",
    theme_color: "#090d0c",
    categories: ["productivity", "business"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Sprint board",
        short_name: "Board",
        description: "Sprint work in motion",
        url: "/board",
        icons: [shortcutIcon],
      },
      {
        name: "My tasks",
        short_name: "Tasks",
        description: "Ownership and active work",
        url: "/my-tasks",
        icons: [shortcutIcon],
      },
      {
        name: "Planning",
        short_name: "Planning",
        description: "Weekly commitments and reflection",
        url: "/planning",
        icons: [shortcutIcon],
      },
    ],
  };
}

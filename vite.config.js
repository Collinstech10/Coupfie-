import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  // The prototype's files are in the repository root, while several JSX files
  // still import them through the original ../store, ../components and ../data
  // paths. Redirect those legacy paths to the flattened root-level files.
  resolve: {
    alias: [
      {
        find: /^\.\.\/(?:store|components|data)\//,
        replacement: `${projectRoot}/`
      }
    ]
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "Coupfie",
        short_name: "Coupfie",
        description: "Your little corner of together.",
        theme_color: "#fff8f0",
        background_color: "#fff8f0",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/icon-192.svg", sizes: "192x192", type: "image/svg+xml", purpose: "any" },
          { src: "/icon-512.svg", sizes: "512x512", type: "image/svg+xml", purpose: "any" }
        ]
      }
    })
  ]
});

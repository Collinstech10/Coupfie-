import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  publicDir: "Public",
  resolve: {
    alias: [
      { find: /^\.\.\/store\/(.+)$/, replacement: `${projectRoot}/$1` },
      { find: /^\.\.\/components\/(.+)$/, replacement: `${projectRoot}/$1` },
      { find: /^\.\.\/data\/(.+)$/, replacement: `${projectRoot}/$1` },
      { find: /^\.\.\/screens\/(.+)$/, replacement: `${projectRoot}/$1` }
    ]
  },
  plugins: [react(), VitePWA({
    registerType: "prompt",
    includeAssets: ["favicon.svg", "apple-touch-icon.png"],
    workbox: { importScripts: ["/push-sw.js"] },
    manifest: {
      id: "/",
      name: "Coupfie", short_name: "Coupfie",
      description: "Your little corner of together.", theme_color: "#fff8f0",
      background_color: "#fff8f0", display: "standalone", orientation: "portrait", start_url: "/", scope: "/",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
      ]
    }
  })]
});

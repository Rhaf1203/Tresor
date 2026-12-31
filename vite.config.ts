import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// Absolute base for og:image/og:url in index.html. Unset → relative URLs.
// Vercel provides the production domain at build time.
// @ts-expect-error process is a nodejs global
const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
// @ts-expect-error process is a nodejs global
process.env.VITE_SITE_URL ||= vercelDomain ? `https://${vercelDomain}` : "";

// Set by the Tauri CLI during `tauri dev` / `tauri build` — the desktop build
// must not register the PWA service worker.
// @ts-expect-error process is a nodejs global
const isTauriBuild = !!process.env.TAURI_ENV_PLATFORM;

export default defineConfig(async () => ({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      // Inside Tauri the generated service worker unregisters itself instead
      // of caching — stale-bundle bugs in the desktop webview are not worth it.
      selfDestroying: isTauriBuild,
      manifest: {
        name: "Tresor",
        short_name: "Tresor",
        description: "Your personal document treasury",
        theme_color: "#E6A000",
        background_color: "#0d0d0d",
        display: "standalone",
        start_url: "/app",
        scope: "/",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        // Keep the PWA install lean. The OCR assets and the pdfjs chunk +
        // worker are only fetched when a document is scanned or attached.
        globIgnores: ["**/tesseract/**", "**/landing/**", "**/pdf-*.js", "**/pdf.worker.min-*.mjs"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/rest\//, /^\/storage\//],
        // Take control immediately on every update — prevents stale JS bundles
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\//,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  // Serve index.html for all routes so /app reloads work in the browser
  appType: "spa",
  test: {
    environment: "jsdom",
    globals: true,
  },
}));

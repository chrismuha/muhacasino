import electronPreview from './electron-preview-plugin.mjs';
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [electronPreview()],
  server: { host: "127.0.0.1", port: 5207, strictPort: true },
  preview: { host: "127.0.0.1", port: 5207, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        mineVault: resolve(import.meta.dirname, "games/mine-vault/index.html"),
        monopolyDeal: resolve(import.meta.dirname, "games/monopoly-deal/index.html"),
        gameGuides: resolve(import.meta.dirname, "game-guides.html"),
        home: resolve(import.meta.dirname, "index.html"),
        statistics: resolve(import.meta.dirname, "statistics.html"),
        releaseNotes: resolve(import.meta.dirname, "release-notes.html"),
        about: resolve(import.meta.dirname, "about.html"),
      },
    },
  },
});

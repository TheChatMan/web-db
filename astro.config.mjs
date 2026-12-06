import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://ebike.chatman.solutions",
  trailingSlash: "always",
  build: {
    inlineStylesheets: "never",
  },
  vite: {
    build: {
      assetsInlineLimit: 0,
    },
  },
});

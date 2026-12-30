import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 2500,
  },
  assetsInclude: ["**/*.wsz", "**/*.mp3"],
});

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    // Three.js is isolated behind the lazy viewport boundary; keep warnings focused on new growth.
    chunkSizeWarningLimit: 900,
  },
  optimizeDeps: {
    exclude: ["@mediapipe/tasks-vision"],
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
  worker: {
    format: "es",
  },
});

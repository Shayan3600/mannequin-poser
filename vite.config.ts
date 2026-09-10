import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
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

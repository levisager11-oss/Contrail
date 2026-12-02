import { defineConfig } from "vite";
import preact from "@preact/preset-vite";

export default defineConfig({
  base: "./",
  plugins: [preact()],
  build: { target: "es2020", chunkSizeWarningLimit: 1500 },
  server: { port: 5174, host: true },
  preview: { port: 4174, host: true },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
} as any);

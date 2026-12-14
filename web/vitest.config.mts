import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    // Starting the in-memory database with every migration can be slow on a busy computer.
    hookTimeout: 60_000,
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    testTimeout: 30_000,
    // Tests never open the local dev database: two processes on it break it.
    env: { PGLITE_DIR: "memory://", DATABASE_URL: "" },
  },
});

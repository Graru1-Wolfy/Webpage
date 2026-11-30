import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

/** GitHub project Pages: https://<user>.github.io/Webpage/ */
const pagesBase = process.env.GITHUB_PAGES === "true" ? "/Webpage/" : "/";

export default defineConfig({
  base: pagesBase,
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.join(root, "src"),
      "@lib": path.join(root, "src/lib"),
      "@features": path.join(root, "src/features"),
      "@cfg": path.join(root, "src/cfg"),
    },
  },
  server: {
    port: 8080,
    strictPort: true,
  },
  preview: {
    port: 8080,
    strictPort: true,
  },
  appType: "spa",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});

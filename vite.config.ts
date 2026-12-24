import { readFileSync } from "node:fs";
import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default defineConfig({
  // Project Pages serves the site at /freya/. Local dev stays at /.
  base: process.env.GITHUB_ACTIONS ? "/freya/" : "/",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react()],
  build: {
    rollupOptions: { input: ["index.html", "privacy.html"] },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: cloudflare.ignorePatterns,
  },
});

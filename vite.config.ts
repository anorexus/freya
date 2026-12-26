import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// Writes dist/sw.js once index.html names its hashed files. A new build changes the bytes, which is how browsers spot it.
const serviceWorker = {
  name: "freya-service-worker",
  apply: "build" as const,
  writeBundle({ dir = "dist" }: { dir?: string }) {
    const html = readFileSync(join(dir, "index.html"), "utf8");
    const source = readFileSync(new URL("./src/sw.js", import.meta.url), "utf8");
    const shell = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((match) => match[1]);
    if (!shell.some((path) => path.endsWith(".js"))) {throw new Error("sw.js: no script found in index.html");}
    const version = createHash("sha256").update(html).update(source).digest("hex").slice(0, 12);
    writeFileSync(join(dir, "sw.js"), source.replace("__VERSION__", version).replace("__SHELL__", JSON.stringify(shell)));
  },
};

export default defineConfig({
  // Project Pages serves the site at /freya/. Local dev stays at /.
  base: process.env.GITHUB_ACTIONS ? "/freya/" : "/",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react(), serviceWorker],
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

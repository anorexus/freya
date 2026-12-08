import { scopeSvg } from "../assets/iconography/index.js";

const ACCOUNT_FILES = Object.entries(
  import.meta.glob("../assets/iconography/account/*.svg", { query: "?raw", import: "default", eager: true }),
).map(([path, svg]) => [path.match(/variant=(.+)\.svg$/)?.[1] ?? "", svg]);

const ACCOUNT_SVGS = Object.fromEntries(ACCOUNT_FILES);

const ACCOUNT_URLS = Object.fromEntries(
  Object.entries(import.meta.glob("../assets/iconography/account/*.svg", { query: "?url", import: "default", eager: true })).map(
    ([path, url]) => [path.match(/variant=(.+)\.svg$/)?.[1] ?? "", url],
  ),
);

/** Sheet cells look like `variant=cash.svg`. Ids and names fall back to the same key. */
export function accountIconKey(value) {
  const raw = String(value || "").trim().toLowerCase();
  const file = raw.match(/variant=([^./\s]+)/)?.[1];
  return (file || raw).replace(/\.svg$/, "").replaceAll(/[\s-]+/g, "_");
}

/** Untouched file URL. The accounts list uses this so filters and gradients stay intact. */
export function accountMarkUrl(icon, fallbackId) {
  return ACCOUNT_URLS[accountIconKey(icon)] || ACCOUNT_URLS[accountIconKey(fallbackId)] || "";
}

export function accountMarkSvg(icon, fallbackId, uid) {
  const svg = ACCOUNT_SVGS[accountIconKey(icon)] || ACCOUNT_SVGS[accountIconKey(fallbackId)];
  if (!svg) {return "";}
  return scopeSvg(svg, uid);
}

const ASSET_URLS = Object.fromEntries(
  Object.entries(import.meta.glob("../assets/iconography/asset/*.{png,svg}", { query: "?url", import: "default", eager: true })).map(
    ([path, url]) => [path.match(/variants=(.+)\.(?:png|svg)$/)?.[1] ?? "", url],
  ),
);

/** Main color of each logo. Black and white ones, or ones too dark to see here, use their lighter color. */
const LOGO_COLORS = {
  "2z": "#E8E8E8",
  ai16z: "#A4542B",
  aster: "#EECBA2",
  bbca: "#0661AA",
  bbri: "#085096",
  bless: "#E8E8E8",
  bnb: "#F1BB12",
  bris: "#089790",
  btc: "#F8951E",
  doge: "#BEA54C",
  eth: "#5C628A",
  evaa: "#3603EC",
  f: "#1D97AA",
  gate: "#C95857",
  gold: "#FFC933",
  goto: "#05B050",
  hana: "#E05AC0",
  hype: "#78CFBB",
  kgen: "#8CF000",
  ltc: "#9E9E9E",
  melania: "#9E9E9E",
  nvda: "#76B900",
  pluang: "#493FFE",
  recall: "#E8E8E8",
  smma: "#EF2D33",
  sol: "#8855F5",
  stbl: "#AD89D7",
  tao: "#E8E8E8",
  trim: "#1F4C9A",
  usdt: "#069696",
  xaut: "#D4B35C",
  xpl: "#A9D8C9",
  xrp: "#E8E8E8",
  yb: "#E8E8E8",
};

/** Names in the ledger that are not a ticker. Funds show the company that runs them. */
const LOGO_ALIAS = {
  "cc, gt and usdc": "gate",
  "danamas pasti": "smma",
  "pluang cash": "pluang",
  "rdn cash": "bbca",
  "trimegah dana tetap syariah": "trim",
};

/** Logo and accent color of an asset, or null when it has none. */
export function assetMark(asset) {
  const name = asset.trim().toLowerCase();
  const key = LOGO_ALIAS[name] ?? name;
  return ASSET_URLS[key] ? { url: ASSET_URLS[key], color: LOGO_COLORS[key] ?? "#E8E8E8" } : null;
}

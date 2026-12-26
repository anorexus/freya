import { parseAmount } from "../domain/parse";

/** One row of the `Investment_Assets` tab: an asset held (or once held) in one app. */
export type Investment = {
  id: string;
  category: string;
  asset: string;
  app: string;
  units: number;
  unit: string;
  cost: number;
  value: number;
  gainHeld: number;
  gainSold: number;
  dividends: number;
};

/** Read-only: the sheet does the math from `Investment_Trades`. Nothing here counts toward liquidity. */
export function investmentsFromSheet(grid: Array<string>[]): Array<Investment> {
  const headers = (grid[0] ?? []).map((header) => String(header).trim().toLowerCase());
  const text = (row: Array<string>, name: string) => String(row[headers.indexOf(name)] ?? "").trim();
  const number = (row: Array<string>, name: string) => {
    const value = parseAmount(text(row, name));
    return Number.isFinite(value) ? value : 0;
  };
  return grid.slice(1).filter((row) => text(row, "position_id")).map((row) => {
    const cost = number(row, "cost");
    // A price that failed to load shows the cost, not a total loss.
    const priced = !text(row, "value").startsWith("#");
    return {
      id: text(row, "position_id"),
      category: text(row, "category") || "Other",
      asset: text(row, "asset"),
      app: text(row, "app"),
      units: number(row, "units"),
      unit: text(row, "unit"),
      cost,
      value: priced ? number(row, "value") : cost,
      gainHeld: priced ? number(row, "gain_held") : 0,
      gainSold: number(row, "gain_sold"),
      dividends: number(row, "dividends"),
    };
  });
}

const HEADERS = ["position_id", "category", "asset", "app", "unit", "units", "cost", "price", "value", "gain_held", "gain_sold", "dividends"];

/** Made-up positions for the simulation. */
export const SIMULATION_INVESTMENTS = investmentsFromSheet([
  HEADERS,
  ["bbca-sample", "Stocks", "BBCA", "Stockbit", "shares", "1,000.00000000", "9,000,000", "9,600", "9,600,000", "600,000", "0", "250,000"],
  ["nvda-sample", "Stocks", "NVDA", "Pluang", "shares", "0.00000000", "0", "", "0", "0", "1,200,000", "0"],
  ["btc-sample", "Crypto", "BTC", "Tokocrypto", "coins", "0.00500000", "5,000,000", "920,000,000", "4,600,000", "-400,000", "0", "0"],
  ["fund-sample", "Mutual funds", "Money market fund", "Bibit", "units", "2,000.00000000", "3,000,000", "1,560", "3,120,000", "120,000", "0", "0"],
]);

const [check] = investmentsFromSheet([HEADERS, ["a", "Crypto", "BTC", "Gate", "coin", "0.02300000", "1,000", "#N/A", "#N/A", "#N/A", "-5,000", "0"]]);
if (check.units !== 0.023 || check.value !== 1000 || check.gainHeld !== 0 || check.gainSold !== -5000) {
  throw new Error("investments: units, a missing price, and losses");
}

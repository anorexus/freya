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
  /** Rupiah per unit now, or 0 when it failed to load. */
  price: number;
  value: number;
  gainHeld: number;
  gainSold: number;
  dividends: number;
};

/** A row of `Investment_Trades`: what one event did to the units and cost of a position. */
export type InvestmentTrade = { date: string; type: string; id: string; units: number; costChange: number; gain: number };

export type Investments = {
  positions: Array<Investment>;
  /** Oldest first. */
  trades: Array<InvestmentTrade>;
  /** Past daily prices by asset, oldest first. */
  prices: Map<string, Array<{ date: string; price: number }>>;
};

export const NO_INVESTMENTS: Investments = { positions: [], trades: [], prices: new Map() };

/** Cells of a tab by header name. */
function reader(grid: Array<string>[]) {
  const headers = (grid[0] ?? []).map((header) => String(header).trim().toLowerCase());
  const text = (row: Array<string>, name: string) => String(row[headers.indexOf(name)] ?? "").trim();
  const number = (row: Array<string>, name: string) => {
    const value = parseAmount(text(row, name));
    return Number.isFinite(value) ? value : 0;
  };
  return { text, number };
}

const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date);
const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text);

/** Read-only: the sheet does the math from `Investment_Trades`. Nothing here counts toward liquidity. */
export function investmentsFromSheet(grid: Array<string>[], tradeGrid: Array<string>[] = [], priceGrid: Array<string>[] = []): Investments {
  const prices: Investments["prices"] = new Map();
  const price = reader(priceGrid);
  for (const row of priceGrid.slice(1)) {
    const entry = { date: price.text(row, "date"), price: price.number(row, "price") };
    if (!isDay(entry.date) || entry.price <= 0) {continue;}
    const asset = price.text(row, "asset");
    const list = prices.get(asset);
    if (list) {list.push(entry);} else {prices.set(asset, [entry]);}
  }
  for (const list of prices.values()) {list.sort(byDate);}
  const trade = reader(tradeGrid);
  const trades = tradeGrid.slice(1).map((row) => ({
    date: trade.text(row, "date"),
    type: trade.text(row, "type"),
    id: trade.text(row, "position_id"),
    units: trade.number(row, "units"),
    costChange: trade.number(row, "cost_change"),
    gain: trade.number(row, "gain"),
  })).filter((row) => isDay(row.date)).sort(byDate);
  return { positions: positionsFrom(grid), trades, prices };
}

function positionsFrom(grid: Array<string>[]): Array<Investment> {
  const { text, number } = reader(grid);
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
      price: number(row, "price"),
      value: priced ? number(row, "value") : cost,
      gainHeld: priced ? number(row, "gain_held") : 0,
      gainSold: number(row, "gain_sold"),
      dividends: number(row, "dividends"),
    };
  });
}

const HEADERS = ["position_id", "category", "asset", "app", "unit", "units", "cost", "price", "value", "gain_held", "gain_sold", "dividends"];

/** Rupiah paid or received for a trade. A move shows the cost it carried. */
export function tradeAmount(trade: InvestmentTrade): number {
  return Math.abs(trade.costChange - trade.gain);
}

/**
 * `paid` is the money put in from outside, less what was taken back out. It is below zero once more came out than went in.
 * `capital` is the most `paid` has been so far: the own money ever put in. Taking money out leaves it as it is, and money that goes back in counts only past that level.
 */
export type InvestmentPoint = { date: string; value: number; paid: number; capital: number };

const DAY = 86_400_000;
const dayKey = (time: number) => new Date(time).toISOString().slice(0, 10);

/**
 * Value and own money put in for each day up to `today`, from the units held that day. `days` steps back from today.
 * The last point is the value the sheet shows now. A position with no price yet counts at its cost.
 * Cost less every gain and loss so far is the money put in: a trade between a coin, USDT or RDN cash moves cost from one to the other, so it cancels out.
 */
export function investmentSeries({ trades, prices }: Investments, positions: Array<Investment>, today: string, days: number): Array<InvestmentPoint> {
  const end = Date.parse(today);
  const points = Array.from({ length: days + 1 }, (_, index) => ({ date: dayKey(end - (days - index) * DAY), value: 0, paid: 0, capital: 0 }));
  const ids = new Set(positions.map((position) => position.id));
  const flows = trades.filter((trade) => ids.has(trade.id));
  let net = 0;
  let capital = 0;
  let flow = 0;
  for (const point of points) {
    while (flows[flow]?.date <= point.date) {
      net += flows[flow].costChange - flows[flow].gain;
      flow += 1;
      // Both sides of a trade between holdings share a day, so only the end of a day counts.
      if (flows[flow]?.date !== flows[flow - 1].date) {capital = Math.max(capital, net);}
    }
    point.paid = net;
    point.capital = capital;
  }
  for (const position of positions) {
    const mine = trades.filter((trade) => trade.id === position.id);
    const quotes = prices.get(position.asset) ?? [];
    let units = 0;
    let cost = 0;
    let trade = 0;
    let quote = 0;
    for (const point of points) {
      for (; mine[trade]?.date <= point.date; trade += 1) {
        units += mine[trade].units;
        cost += mine[trade].costChange;
      }
      while (quotes[quote]?.date <= point.date) {quote += 1;}
      const last = point === points.at(-1);
      // Sums of units leave a tiny rest after a full sale, which the sheet rounds away too.
      if (last ? !position.units : units < 5e-8) {continue;}
      point.value += last ? position.value : quote ? units * quotes[quote - 1].price : cost;
    }
  }
  return points;
}

/** Gain over the series, without money that was added or taken out. */
export function seriesChange(points: Array<InvestmentPoint>): { change: number; percent: number | null } {
  const first = points[0];
  const last = points[points.length - 1];
  const change = Math.round(last.value - last.paid - (first.value - first.paid));
  const base = first.value + Math.max(0, last.paid - first.paid);
  return { change, percent: base > 0 ? (change / base) * 100 : null };
}

/** Made-up positions for the simulation, with prices that end at the one in the sheet row. */
function simulation(): Investments {
  const today = Date.parse(dayKey(Date.now()));
  const day = (back: number) => dayKey(today - back * DAY);
  const wave = (asset: string, price: number, swing: number) => Array.from({ length: 366 }, (_, index) => {
    const back = 365 - index;
    return [day(back), asset, String(Math.round(price * (1 + swing * (Math.sin(back / 23) + Math.sin(back / 5) / 4 - back / 300))))];
  });
  return investmentsFromSheet([
    HEADERS,
    ["bbca-sample", "Stocks", "BBCA", "Stockbit", "shares", "1,000.00000000", "9,000,000", "9,600", "9,600,000", "600,000", "0", "250,000"],
    ["nvda-sample", "Stocks", "NVDA", "Pluang", "shares", "0.00000000", "0", "", "0", "0", "1,200,000", "0"],
    ["btc-sample", "Crypto", "BTC", "Tokocrypto", "coins", "0.00500000", "5,000,000", "920,000,000", "4,600,000", "-400,000", "0", "0"],
    ["fund-sample", "Mutual funds", "Money market fund", "Bibit", "units", "0.00000000", "0", "", "0", "0", "164,000", "0"],
    ["gold-sample", "Gold", "Gold", "GoPay", "grams", "0.50000000", "1,150,000", "2,400,000", "1,200,000", "50,000", "0", "0"],
  ], [
    ["date", "type", "position_id", "units", "cost_change", "gain"],
    [day(400), "BUY", "bbca-sample", "600", "5,300,000", "0"],
    [day(380), "BUY", "nvda-sample", "2", "5,000,000", "0"],
    [day(210), "SELL", "nvda-sample", "-2", "-5,000,000", "1,200,000"],
    [day(150), "BUY", "bbca-sample", "400", "3,700,000", "0"],
    [day(90), "BUY", "btc-sample", "0.00500000", "5,000,000", "0"],
    [day(75), "BUY", "gold-sample", "0.50000000", "1,150,000", "0"],
    [day(60), "DIVIDEND", "bbca-sample", "0", "0", "250,000"],
  ], [["date", "asset", "price"], ...wave("BBCA", 9600, 0.08), ...wave("NVDA", 2_900_000, 0.1), ...wave("BTC", 920_000_000, 0.14), ...wave("Gold", 2_400_000, 0.05)]);
}

export const SIMULATION_INVESTMENTS = simulation();

const check = investmentsFromSheet(
  [HEADERS, ["a", "Crypto", "BTC", "Gate", "coin", "0.02300000", "1,000", "#N/A", "#N/A", "#N/A", "-5,000", "0"], ["b", "Stocks", "GOTO", "Stockbit", "shares", "10.00000000", "20", "5", "50", "30", "8", "0"]],
  [["date", "type", "position_id", "units", "cost_change", "gain"], ["2026-01-02", "BUY", "b", "20", "40", "0"], ["2026-01-04", "SELL", "b", "-10", "-20", "8"]],
  [["date", "asset", "price"], ["2026-01-03", "GOTO", "3.00"], ["bad", "GOTO", "9.00"]],
);
const [first, second] = check.positions;
if (first.units !== 0.023 || first.value !== 1000 || first.gainHeld !== 0 || first.gainSold !== -5000) {
  throw new Error("investments: units, a missing price, and losses");
}
if (check.trades.map(tradeAmount).join() !== "40,28") {throw new Error("investments: a sale's amount is its cost plus its gain");}
const line = investmentSeries(check, [second], "2026-01-05", 4);
if (line.map((point) => point.value).join() !== "0,40,60,30,50" || line.map((point) => point.paid).join() !== "0,40,40,12,12" || line.map((point) => point.capital).join() !== "0,40,40,40,40") {
  throw new Error("investments: a day is its units at the last price, at cost before any price, and the sheet value today; a sale takes what it brought in out of the money put in, but not out of the capital");
}
if (seriesChange(line.slice(1)).change !== 38) {throw new Error("investments: money added is not a gain, a sale's gain is");}

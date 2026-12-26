/**
 * FREYA PRICES: saves one price per day for each asset, held or sold, for the chart on the Investments page.
 * Runs inside the Freya Ledger. Reads `Investment_Assets` and `Investment_Trades`, writes only the `Prices` tab.
 * First time: run setUpPrices once. It fills the days since the first trade and then runs every night.
 */

/** Yahoo symbols, priced in dollars. A new coin needs a line here; without one, only today's sheet price is saved. */
const PRICE_COINS = { BTC: 'BTC-USD', ETH: 'ETH-USD', HYPE: 'HYPE32196-USD', SOL: 'SOL-USD', DOGE: 'DOGE-USD', USDT: 'USDT-USD' };

/** Gold in rupiah per gram: PAXG is a coin worth one troy ounce. 0.98715 is GoPay's price against the world price, as in the note on `gold-gopay`. */
const PRICE_GOLD = 'PAXG-USD';
const PRICE_GOLD_RATE = 0.98715 / 31.1034768;

function setUpPrices() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'updatePrices') { ScriptApp.deleteTrigger(trigger); }
  });
  ScriptApp.newTrigger('updatePrices').timeBased().everyDays(1).atHour(23).create();
  updatePrices();
}

/** Each run reads everything since the first trade again, so a missed night fills itself in. */
function updatePrices() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Prices');
  const saved = {};
  sheet.getDataRange().getValues().slice(1).forEach(function (row) {
    if (row[0] && row[1]) { saved[priceDay_(row[0]) + '|' + row[1]] = [priceDay_(row[0]), String(row[1]), row[2]]; }
  });

  const failed = [];
  tradedAssets_(ss).forEach(function (asset) {
    // A sold asset needs no new prices once its last day is saved.
    if (!asset.held && saved[asset.last + '|' + asset.name]) { return; }
    try {
      const points = pastPrices_(asset).filter(function (point) { return point[1] > 0 && (asset.held || point[0] <= asset.last); });
      points.forEach(function (point) { saved[point[0] + '|' + asset.name] = [point[0], asset.name, point[1]]; });
      // Saved after each asset, so one that hangs or is refused cannot lose the others.
      savePrices_(sheet, saved);
      console.log(asset.name + ': ' + points.length + ' days');
    } catch (error) {
      console.log(asset.name + ': ' + error.message);
      failed.push(asset.name + ': ' + error.message);
    }
  });
  // Thrown last, after saving the rest, so Google emails about the failed run.
  if (failed.length) { throw new Error('No new prices for ' + failed.join('; ')); }
}

/** Sorted by date. Rows are only added or updated, never dropped, so nothing needs clearing first. */
function savePrices_(sheet, saved) {
  const rows = Object.keys(saved).sort().map(function (key) { return saved[key]; });
  if (rows.length) {
    const missing = rows.length + 1 - sheet.getMaxRows();
    if (missing > 0) { sheet.insertRowsAfter(sheet.getMaxRows(), missing); }
    sheet.getRange(2, 1, rows.length, 2).setNumberFormat('@');
    sheet.getRange(2, 3, rows.length, 1).setNumberFormat('#,##0.00');
    sheet.getRange(2, 1, rows.length, 3).setValues(rows);
  }
  SpreadsheetApp.flush();
}

/** One entry per asset ever held, even when two apps held it, with the days of its first and last trade. */
function tradedAssets_(ss) {
  const byPosition = {};
  const byName = {};
  sheetRows_(ss, 'Investment_Assets').forEach(function (row) {
    const name = String(row.asset);
    const asset = byName[name] || (byName[name] = { name: name, category: row.category, app: row.app, price: 0, held: false, first: '', last: '' });
    if (Number(row.units) > 0) {
      asset.held = true;
      asset.price = Number(row.price);
    }
    byPosition[row.position_id] = asset;
  });
  sheetRows_(ss, 'Investment_Trades').forEach(function (row) {
    const asset = byPosition[row.position_id];
    // Dividends and swap results move no units, so they do not count as days held.
    if (!asset || !Number(row.units)) { return; }
    const day = priceDay_(row.date);
    if (!asset.first || day < asset.first) { asset.first = day; }
    if (day > asset.last) { asset.last = day; }
  });
  return Object.keys(byName).map(function (name) { return byName[name]; }).filter(function (asset) { return asset.first; });
}

/** The rows of a tab as objects, keyed by header. */
function sheetRows_(ss, tab) {
  const values = ss.getSheetByName(tab).getDataRange().getValues();
  return values.slice(1).map(function (row) {
    const entry = {};
    values[0].forEach(function (header, i) { entry[header] = row[i]; });
    return entry;
  });
}

/** [day, rupiah per unit] pairs. The last price of a day wins. */
function pastPrices_(asset) {
  if (asset.category === 'Crypto' && PRICE_COINS[asset.name]) { return rupiahPrices_(PRICE_COINS[asset.name], asset.first); }
  if (asset.category === 'Gold') {
    return rupiahPrices_(PRICE_GOLD, asset.first).map(function (point) { return [point[0], point[1] * PRICE_GOLD_RATE]; });
  }
  // Stockbit holds only Indonesian shares, which Yahoo prices in rupiah. Pluang holds American ones.
  if (asset.category === 'Stocks' && asset.app === 'Stockbit') { return yahooPrices_(asset.name + '.JK', asset.first); }
  if (asset.category === 'Stocks' && asset.app === 'Pluang') { return rupiahPrices_(asset.name, asset.first); }
  // No history source: keep the price the ledger shows today. For a mutual fund, that is the NAV typed in the sheet.
  return asset.held ? [[priceDay_(new Date()), asset.price]] : [];
}

/** Dollar prices turned into rupiah at each day's rate. */
function rupiahPrices_(symbol, first) {
  const rates = yahooPrices_('IDR=X', first);
  let at = 0;
  return yahooPrices_(symbol, first).map(function (point) {
    // Currencies do not trade on weekends, so those days use the last rate before them.
    while (at + 1 < rates.length && rates[at + 1][0] <= point[0]) { at += 1; }
    return [point[0], point[1] * rates[at][1]];
  });
}

/** Daily closing prices since a week before `first`, so a first day without trading still has one. Oldest first. Days without a price are left out. */
function yahooPrices_(symbol, first) {
  const from = Math.floor(new Date(first + 'T00:00:00Z').getTime() / 1000) - 7 * 86400;
  const to = Math.floor(Date.now() / 1000);
  const result = priceJson_('https://query1.finance.yahoo.com/v8/finance/chart/' + symbol + '?period1=' + from + '&period2=' + to + '&interval=1d').chart.result[0];
  const closes = result.indicators.quote[0].close;
  return result.timestamp
    .map(function (time, i) { return [priceDay_(new Date(time * 1000)), closes[i]]; })
    .filter(function (point) { return point[1] > 0; });
}

/** Yahoo sometimes refuses a call. Tries stay few and short: Google stops a run after 6 minutes. */
function priceJson_(url) {
  let status = 0;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt) { Utilities.sleep(attempt * 5000); }
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    status = response.getResponseCode();
    if (status === 200) { return JSON.parse(response.getContentText()); }
  }
  throw new Error('HTTP ' + status);
}

function priceDay_(date) {
  return date instanceof Date ? Utilities.formatDate(date, 'Asia/Jakarta', 'yyyy-MM-dd') : String(date).trim();
}

/**
 * FREYA PRICES: saves one price per day for each asset held, for the chart on the Investments page.
 * Runs inside the Freya Ledger. Reads `Investment_Assets`, writes only the `Prices` tab.
 * First time: run setUpPrices once. It fills the past year and then runs every night.
 */

/** Yahoo symbols, priced in dollars. A new coin needs a line here; without one, only today's sheet price is saved. */
const PRICE_COINS = { BTC: 'BTC-USD', ETH: 'ETH-USD', HYPE: 'HYPE32196-USD', SOL: 'SOL-USD', DOGE: 'DOGE-USD' };

function setUpPrices() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'updatePrices') { ScriptApp.deleteTrigger(trigger); }
  });
  ScriptApp.newTrigger('updatePrices').timeBased().everyDays(1).atHour(23).create();
  updatePrices();
}

/** Each run reads the whole past year again, so a missed night fills itself in. */
function updatePrices() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Prices');
  const saved = {};
  sheet.getDataRange().getValues().slice(1).forEach(function (row) {
    if (row[0] && row[1]) { saved[priceDay_(row[0]) + '|' + row[1]] = [priceDay_(row[0]), String(row[1]), row[2]]; }
  });

  const failed = [];
  heldAssets_(ss).forEach(function (asset) {
    try {
      const points = pastPrices_(asset).filter(function (point) { return point[1] > 0; });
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

/** One entry per asset with units, even when two apps hold it. */
function heldAssets_(ss) {
  const values = ss.getSheetByName('Investment_Assets').getDataRange().getValues();
  const at = function (name) { return values[0].indexOf(name); };
  const byName = {};
  values.slice(1).forEach(function (row) {
    if (!(Number(row[at('units')]) > 0)) { return; }
    const name = String(row[at('asset')]);
    byName[name] = { name: name, category: row[at('category')], app: row[at('app')], price: Number(row[at('price')]) };
  });
  return Object.keys(byName).map(function (name) { return byName[name]; });
}

/** [day, rupiah per unit] pairs. The last price of a day wins. */
function pastPrices_(asset) {
  if (asset.category === 'Crypto' && PRICE_COINS[asset.name]) {
    const rates = yahooPrices_('IDR=X');
    let at = 0;
    return yahooPrices_(PRICE_COINS[asset.name]).map(function (point) {
      // Currencies do not trade on weekends, so those days use the last rate before them.
      while (at + 1 < rates.length && rates[at + 1][0] <= point[0]) { at += 1; }
      return [point[0], point[1] * rates[at][1]];
    });
  }
  // Stockbit holds only Indonesian shares, which Yahoo prices in rupiah.
  if (asset.category === 'Stocks' && asset.app === 'Stockbit') { return yahooPrices_(asset.name + '.JK'); }
  // No history source: keep the price the ledger shows today. For a mutual fund, that is the NAV typed in the sheet.
  return [[priceDay_(new Date()), asset.price]];
}

/** The past year of daily closing prices, oldest first. Days without a price are left out. */
function yahooPrices_(symbol) {
  const result = priceJson_('https://query1.finance.yahoo.com/v8/finance/chart/' + symbol + '?range=1y&interval=1d').chart.result[0];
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

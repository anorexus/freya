# Freya investments

Two tabs hold investments. They are separate from `Transactions` and `Assets_Wallets`, so they never count toward liquidity. The app only reads these tabs and `Prices`, never writes them.

## Investment_Trades tab

Columns: `trade_id, date, type, position_id, units, money, cost_change, gain, notes`. One row per event, oldest first. Add rows; do not change or delete old ones.

- `trade_id`: `iv-YYYY-MM-DD-n`, `n` counts up within the day.
- `type`: `BUY`, `SELL`, `DIVIDEND`, `MOVE_IN`, `MOVE_OUT` or `SWAP`.
- `position_id`: a row of `Investment_Assets`, one asset in one app, such as `goto-stockbit`.
- `units`: positive when units come in, negative when they leave.
- `money`: rupiah, fees included. Negative when paid, positive when received. 0 for moves and swaps.
- `cost_change`: change in the cost of the units held. A sale takes out the average cost of the units sold.
- `gain`: gain or loss made by this row. For a sale, `money + cost_change`. For a dividend, `money`.

A coin traded on an exchange is a `SELL` of what left and a `BUY` of what came in, both at the rupiah value of the USDT that day. USDT is an asset like any other: buying a coin with it is a `SELL` of `usdt-exchanges`. One row per position, type and day is enough; for USDT, the net of the day.

`SWAP` and `swaps-exchange` are no longer used.

## Trading balances

`rdn-bca` (RDN cash at Stockbit's bank) and `cash-pluang` hold rupiah waiting to be invested, with 1 unit and 1 cost per rupiah. Their price is always 1.00.

- `MOVE_IN`: a deposit from a bank account, or the proceeds of a sale or dividend.
- `MOVE_OUT`: a withdrawal to a bank account, or the payment for a purchase. A fee is a `MOVE_OUT` with the fee as a negative `gain`.
- The other side of a purchase or sale is its own row on the share, coin or fund.

Cost less all gains so far is the money put in from outside less what was taken back out, as long as every trade paid from a trading balance has both rows on the same date. The app uses that for "Changes". Its Invested line shows the cost of what is held each day.

## Investment_Assets tab

Columns: `position_id, category, asset, app, unit, units, cost, price, value, gain_held, gain_sold, dividends, last_price, price_updated, notes`. One row per position. Sold positions stay, with 0 units.

- `category`: `Stocks`, `Crypto`, `Mutual funds` or `Gold`. The app has no place for another one.
- `unit`: `shares`, `coins`, `units`, `grams` or `USD`, shown after the number in the app.
- `units`, `cost`, `value`, `gain_held`, `gain_sold` and `dividends` are formulas over `Investment_Trades`. Never type over them. Copy them down for a new row.
- `price`: rupiah per unit, from `GOOGLEFINANCE` where it has the asset, else `last_price`.
- `last_price`: the last known price in rupiah. The daily refresh writes it and `price_updated`.
- `units` always shows 8 decimals, so the app never reads `0.023` as 23.

## Prices tab

Columns: `date, asset, price`. One row per asset per day, for the chart on the Investments page. `docs/prices.gs` writes it every night; it runs inside the ledger's Apps Script.

- `date`: `YYYY-MM-DD`, as text.
- `asset`: the same text as `asset` in `Investment_Assets`. Two apps holding one asset share its price.
- `price`: rupiah per unit, always shown with 2 decimals.
- Gold follows the world price (PAXG, a coin worth one ounce) times 0.98715, to match what GoPay shows. It is an estimate, not GoPay's own past price.
- Stocks and coins have prices from the first trade on, up to the last trade for those sold. A new coin needs its Yahoo symbol in the script.
- Mutual funds have no history source, so the script saves the price in the ledger each day while one is held. Rows for past NAVs may be typed by hand; the script keeps them.
- A day with no row uses the last price before it. Before the first price, the app shows the position at its cost.

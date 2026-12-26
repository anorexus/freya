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

A coin swapped on an exchange is a `MOVE_OUT` of the old position and a `MOVE_IN` of the new one at its rupiah cost that day. The difference between the two goes in a `SWAP` row on `swaps-exchange`.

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

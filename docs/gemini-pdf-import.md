# Freya PDF import

Turn one bank or wallet PDF into `Transactions` rows on the active **Freya Ledger** sheet. Ignore backup copies. Do not edit `Dashboard`. Follow `docs/gemini-transaction-id.md` for ids.

Read before writing:

- `Transactions` `A:J`: `transaction_id`, `date`, `type`, `amount`, `category_l1`, `category_l2`, `item_name`, `notes`, `wallet_id`, `beneficiary`
- `Config_Categories` `A:H`: `type`, `category_l1`, `category_l2`, `icon`, `color`
- `Assets_Wallets` `A:G`: `asset_id`, `name`, `asset_class`, `current_value`, `last_updated`, `notes`, `color`

## Date and time

- Write `date` as `YYYY-MM-DD HH:mm` (24-hour). Example: `2026-10-31 18:57`.
- If the PDF prints no clock time, write `YYYY-MM-DD 00:00`.
- Use the calendar date printed on the PDF. Do not shift it for a timezone.
- Do not add a `time` column. Receipt ids still use the date only: `fy-YYYY-MM-DD-xxxx`.

## Rows

- Ignore opening and closing balances, summary totals, and page footers.
- One receipt shares one `transaction_id`, one `date`, and one notes string. Split line items across rows when the PDF lists them.
- The `Transfer Out` and `Transfer In` rows of one own-account move share one `transaction_id` and one `item_name`, such as `Transfer: Jago to BCA`. If the other side is already in the sheet, use its id.
- `type` is `INCOME`, `EXPENSE`, or `TRANSFER`, and the category pair must exist in `Config_Categories`.
- `amount` is negative for `EXPENSE` and `Transfer Out`, positive for `INCOME` and `Transfer In`. No `Rp` and no thousand separators.
- `wallet_id` is an `asset_id` from `Assets_Wallets`.
- Keep existing ids. New ids follow the transaction-id brief.
- Do not rename headers or add or delete columns.

## GoPay Coins

- Skip a row paid or earned only with GoPay Coins.
- When GoPay Coins is paired with another method, drop the coins portion and keep the other method's wallet.

## Wallet

- `xx-4407` or GoPay `Credit and Debit Card` → `BSI 4407`
- `xx-4607` → `Jenius 4607`
- `Tabungan by Jago` or `GoPay Later` → `GoPay`. A standalone Bank Jago Main Pocket PDF → `Jago`
- `Deposito by Jago` or `Deposito` → `Deposito`
- `Simpanan` → `Simpanan`
- `BCA VA` top-up into GoPay → `GoPay`. `BCA VA` sent from BCA → `BCA`
- `Flexi Saver` → `Flexi Saver`. Main Jenius statement → `Jenius`

## Category

- `Bunga` → `INCOME` / `Interest Money`
- `Pajak atas bunga` → `EXPENSE` / `Tax` / `Admin fee`
- Monthly admin fee such as `Feesible` → `EXPENSE` / `Fees & Charges` (or `Fees` if that is the sheet's name)
- Own-account top-up, withdrawal, or transfer (including to `Armas` or `Armas Bella Nurbahari`) → `TRANSFER` / `Transfer In` or `Transfer Out`
- Transfer to someone else → `EXPENSE` / `Transfer`. Set `beneficiary` only for `Pepylia Ariani`
- GoFood, GrabFood, or ShopeeFood → `EXPENSE` / `Consumables` / `Food delivery`
- Anything else → the closest `EXPENSE` pair in `Config_Categories`

## Deduplicate

Match `(date, abs(amount), wallet_id, item_name)` against `Transactions`. Do not append a match. If the existing row says `GoPay` and this PDF names `Deposito` or `Simpanan`, change `wallet_id` on that row.

Append only new rows to `Transactions` `A:J`. Report imported, updated, and skipped counts with IDR totals by wallet and category.

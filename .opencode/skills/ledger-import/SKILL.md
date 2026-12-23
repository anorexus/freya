---
name: ledger-import
description: Parse bank and wallet statement PDFs into the Freya Ledger sheet. Use when the user uploads a statement or asks to import, parse, categorize, or sync transactions into Freya Ledger.
---

# Freya Ledger import

Parse a bank or e-wallet PDF (GoPay, Jenius, Flexi Saver, BCA, Bank Jago, BSI, Mandiri) into the active **Freya Ledger** sheet. The paste-ready brief is `docs/gemini-pdf-import.md` at the repo root. Leave `Dashboard` formulas untouched.

Use the live sheet, not a backup (`Copy of Freya Ledger`, `Freya Ledger - Backup`). Read `Transactions` `A:J`, `Config_Categories` `A:F`, and `Assets_Wallets` `A:G` before writing.

- `date` is `YYYY-MM-DD HH:mm`. If the PDF has no clock time, use `00:00`. Do not shift the printed calendar date.
- Skip GoPay Coins-only rows. When coins are paired with another method, keep the paired method and drop the coins portion.
- `wallet_id` must be an `asset_id`. `xx-4407` or GoPay card → `BSI 4407`. `xx-4607` → `Jenius 4607`. `Tabungan by Jago` or `GoPay Later` → `GoPay` (a standalone Jago Main Pocket PDF → `Jago`). `Deposito` → `Deposito`. `Simpanan` → `Simpanan`. Incoming `BCA VA` top-up → `GoPay`; outgoing `BCA VA` from BCA → `BCA`. `Flexi Saver` → `Flexi Saver`. Main Jenius statement → `Jenius`.
- `type`, `category_l1`, and `category_l2` must be a row in `Config_Categories`. Interest → `INCOME` / `Interest Money`. Tax on interest → `EXPENSE` / `Tax` / `Admin fee`. Bank admin fee → `EXPENSE` / `Fees & Charges` (or `Fees`). Own-account moves → `TRANSFER` / `Transfer In` or `Transfer Out`. External transfers → `EXPENSE` / `Transfer`. Set `beneficiary` only for `Pepylia Ariani`. Food delivery → `EXPENSE` / `Consumables` / `Food delivery`.
- `amount` follows the sheet: negative for `EXPENSE` and `Transfer Out`, positive for `INCOME` and `Transfer In`. No `Rp` or thousand separators.
- New ids are `fy-YYYY-MM-DD-xxxx`. One receipt shares one id. The `Transfer Out` and `Transfer In` rows of one own-account move share one id and one `item_name`, such as `Transfer: Jago to BCA`. If the other side is already in the sheet, use its id. Never change an existing id.
- Skip a row that already matches `(date, abs(amount), wallet_id, item_name)`. If the existing row is a generic wallet (`GoPay`) and the PDF names `Deposito` or `Simpanan`, update `wallet_id` in place.
- Append only new rows to `Transactions` `A:J`. Then report imported, updated, and skipped rows by wallet and category, with counts and IDR totals, and tell the user to click **Sync** in the Freya app.
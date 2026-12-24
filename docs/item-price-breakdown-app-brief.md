# Brief: price breakdown per item

## Problem

An item row holds only the final `amount`. Quantity, unit price and discount are lost, so "2 × 15.000, 5.000 off" is recorded as 25.000.

## Goal

Keep an optional breakdown on each item row. `amount` stays the price paid, so totals, budgets and reports do not change.

## Sheet format

Three optional columns on `Transactions`, added after `beneficiary`, in this order:

| Column | Type | Meaning |
| --- | --- | --- |
| `quantity` | Number, over 0, decimals allowed | How many units, or the weight |
| `unit_price` | Number, 0 or more | Price of one unit before discount |
| `discount` | Number, 0 or more | Total discount on this row, not per unit |

- All three are positive or blank, whatever the sign of `amount`.
- A breakdown exists when both `quantity` and `unit_price` are filled. Blank `discount` means 0.
- It matches when `quantity × unit_price − discount` is within 1 of the absolute `amount`.
- Old rows stay blank. No existing header is renamed, moved or deleted.

## Changes

1. **Contract** (`src/domain/contract.ts`)
   - Accept both the current 10 headers and the 13 headers. Today the check needs an exact match, so extra columns block new rows.
   - Add the columns on sync with `ensureColumns` in `src/data/googleSheet.ts`.
   - New sheets get all 13.
2. **Read and write**
   - Carry the three fields through the row and line types, parsing, `transactionRows`, `replaceTransaction` and the simulation ledger.
   - Editing a receipt must keep the breakdown of rows the edit does not touch.
3. **Add and edit form**
   - One entry point: the "Receipt details (optional)" row, expenses only.
   - Each item has name, category, quantity, unit price, discount and beneficiaries.
   - Item total is `quantity × unit_price − discount`. Tax and service are saved as their own row, `Tax & service`, under the transaction's category.
   - Items plus tax must equal the amount before saving, like a split bill. A blank amount follows the items.
   - Salary income shows "Payslip details" instead: earnings and deductions, each a name and amount. Deductions are saved as negative `INCOME` rows under the same receipt. Earnings less deductions must equal the take-home amount.
4. **Item row display**
   - Under the item: `2 × 15.000 − 5.000`. Show it only when the breakdown matches and says more than the amount.
5. **Design system**
   - Use `library/src/components` and `library/src/tokens.css` only.

## Out of scope

- Spreading tax and service across items, and receipt-level discounts.
- A unit column (kg, pcs).
- Price history or comparison across receipts.
- Filling the breakdown from PDF import or the iOS shortcut. Both leave it blank.
- Installment rows. They leave it blank; the original purchase keeps it.

## Release risk

A device still running the old app sees 13 headers, reports changed columns and blocks new rows until it reloads the new version.

## Done when

- An existing sheet gets the three columns on sync and loses no data.
- Saving 2 × 15.000 with a 5.000 discount stores `amount` 25.000 and the three fields.
- Editing only the notes of that receipt keeps the three fields.
- Totals for past months are unchanged.
- Inline checks cover the header check (10 and 13 columns) and the match rule.

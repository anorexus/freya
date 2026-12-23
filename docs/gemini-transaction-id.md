# Freya transaction ids

`transaction_id` groups the lines of one receipt. Every line on the same purchase shares one id, the same date, and the same notes.

## New ids

Write new ids as `fy-YYYY-MM-DD-xxxx`.

- `fy` marks an id written for Freya.
- `YYYY-MM-DD` is the transaction date, identical to the `date` cell.
- `xxxx` is four characters from `23456789abcdefghjkmnpqrstuvwxyz`. Do not use `0`, `1`, `i`, `l`, or `o`.

Example: three supermarket lines on 2 Dec 2026 all use `fy-2026-12-02-k7mp`.

## Rules

- One new id per receipt. Copy that id onto every line of the receipt.
- An internal transfer is one receipt with two rows. `Transfer Out` and `Transfer In` share one id and the same `item_name`, written as what moved and which way: `Transfer: Jago to BCA`, `Credit card payment: BSI to BSI 4407`, `Savings withdrawal: Flexi Saver to Jenius`, `Savings top up: Jenius to Flexi Saver`, `GoPay top up: BCA to GoPay`. If the other side is already in the sheet, use its id.
- Lowercase only. No spaces.
- Do not edit an id that already exists. Change amount, category, item, or notes and keep the id.
- Do not count upward (`0001`, `0002`). Pick a fresh four-character suffix.
- Leave seed and imported ids as they are (`seed-…` and any other existing value).
- Do not invent UUIDs.

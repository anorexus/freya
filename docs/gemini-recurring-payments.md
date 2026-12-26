# Freya plan payments

Plans live on two tabs: recurring plans on `Recurring`, one-time plans on `Plans`. Every payment of any plan lives on the `Payments` tab, one row per due date. Do not overwrite a past payment.

## Plan ids

Both `Recurring` and `Plans` have a `plan_id` column.

- Write new ids as `rp-xxxx`, four characters from `23456789abcdefghjkmnpqrstuvwxyz`.
- Ids are unique across both tabs.
- Never change or reuse a `plan_id`, even after the plan is deleted.

## Recurring tab

Columns: `plan_id, name, amount, frequency, every, category_l1, category_l2, beneficiary, biller`.

## Plans tab (one-time)

Columns: `plan_id, name, amount, date, category_l1, category_l2, beneficiary, biller`.

`paid_month` and `transaction_id` may still appear on old rows of either tab. Leave them alone. Payments is the record now.

## Payments tab

Columns: `plan_id, period, due_date, expected_amount, status, transaction_id`.

- `plan_id`: copied from the plan row.
- `period`:
  - one-time: the plan's `date`, as `YYYY-MM-DD`
  - monthly: the payday month the due date falls in, as `YYYY-MM`
  - annually: `YYYY`
  - weekly and daily: the due date, as `YYYY-MM-DD`
- `due_date`: `YYYY-MM-DD`. Always fill it. For a monthly plan it names which payment the row is.
- `expected_amount`: the plan amount for that payment. Do not change it later if the plan amount changes.
- `status`: `pending`, `paid` or `skipped`.
- `transaction_id`: the receipt id from the Transactions tab (`fy-YYYY-MM-DD-xxxx`). Required when `status` is `paid`. Blank otherwise.

## Rules

- One row per `plan_id` + `due_date`. Never add a second row for the same pair. Update the existing one.
- A payday month starts on the day the salary lands, so it can hold a monthly plan twice or not at all. With the salary on 22 December, January 2027 runs 22 Dec to 24 Jan: a plan due every 24th gets two rows with period `2027-01`, due `2026-12-24` and `2027-01-24`, and none with period `2026-12`.
- A one-time plan has exactly one Payments row.
- Recurring and one-time plans stand apart from budgets and allowances. Never raise a budget or allowance for one, and leave bills out of budget amounts. `beneficiary` only says who a plan is for; it draws from no allowance. From payday month `2027-01`, the transaction linked as its payment does not count against the category budget, so always fill `transaction_id`.
- To mark a payment paid: set `status` to `paid` and fill `transaction_id`. Do not touch other rows.
- The actual amount paid is on the transaction. Do not copy it into Payments.
- Skipped payments stay as `skipped` rows. Do not delete them.
- Only link a `transaction_id` that exists on the Transactions tab.

## Migrating old rows

For each row on `Recurring` or `Plans` with a `paid_month`:

1. Give it a `plan_id` if it has none.
2. Add a Payments row:
   - `period`: the `paid_month` for recurring plans, or the plan's `date` for one-time plans
   - `status`: `paid`
   - `transaction_id`: from the row
   - `expected_amount`: the row's `amount`
3. Leave the old cells in place.

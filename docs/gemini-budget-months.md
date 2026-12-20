# Freya budget months

Budgets live on the `Budgets` tab, one row per budget. The amount for each month lives on the `BudgetMonths` tab, one row per budget per month. Do not overwrite a past month's amount.

## Budget ids

`Budgets` has a `budget_id` column.

- Write new ids as `bg-xxxx`, four characters from `23456789abcdefghjkmnpqrstuvwxyz`.
- Ids are unique on the tab.
- Never change or reuse a `budget_id`, even after the budget is deleted.

## Budgets tab

Columns: `budget_id, name, category_l1, category_l2, active, amount, frequency`, plus any columns the tab already has.

- `category_l1` / `category_l2`: which transactions count toward this budget. Leave `category_l2` blank to count the whole `category_l1`.
- `active`: `TRUE` or `FALSE`. Set `FALSE` to stop a budget and add a `0` row on BudgetMonths for that month. Do not delete the row.
- `frequency`: `daily`, `weekly`, `monthly` or `annually`. Blank means monthly. BudgetMonths amounts are per this frequency.

`amount` may still appear on old rows. Leave it alone. BudgetMonths is the record now.

## BudgetMonths tab

Columns: `budget_id, month, amount, note`.

- `budget_id`: copied from the budget row.
- `month`: `YYYY-MM`.
- `amount`: the budget for that month, a plain number with no separators.
- `note`: optional, for example "raised for holidays".

## Rules

- One row per `budget_id` + `month`. Never add a second row for the same pair. Update the existing one.
- Only add a row when the amount changes. A month with no row uses the latest earlier row for that budget.
- To change the budget from a month on: add or update the row for that month only. Do not touch earlier months.
- Do not write how much was spent. Spending comes from the Transactions tab.
- Do not delete BudgetMonths rows, even for inactive budgets.

## Migrating old rows

For each row on `Budgets` with an `amount`:

1. Give it a `budget_id` if it has none, and set `active` to `TRUE` if blank.
2. Add a BudgetMonths row if the budget has none:
   - `month`: the month of the earliest transaction in its categories, or the current month if there are none
   - `amount`: the row's `amount`
3. Leave the old `amount` cell in place.

## Retired columns

`monthly_budget`, `budget_frequency` and `budget_every` on `Config_Categories` are no longer read. They may be deleted once `Budgets` holds every budget.

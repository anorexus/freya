# Freya spendable cash — ledger brief

Prepare the active **Freya Ledger** sheet so spendable cash can reserve this month’s plans. Ignore backup copies. Do not edit `Dashboard`. Do not change the app.

Spendable cash is income already received this payday month, minus remaining category budgets, remaining dependent allowances, unpaid recurring payments, unpaid one-time plans, and expenses already logged this month.

Frequency and the schedule cell are `docs/gemini-plan-frequency.md`. Follow that file when writing `budget_frequency`, `budget_every`, `allowance_frequency`, `allowance_every`, or a recurring `every`.

## Do not change

- Do not rename headers, or add or delete columns, on `Transactions` or `Assets_Wallets`.
- On `Config_Categories`, keep the existing headers. You may add `budget_frequency` and `budget_every` after `monthly_budget` when those columns are missing. Do not add any other column.
- Do not edit existing `transaction_id` values. Follow `docs/gemini-transaction-id.md` only when adding a new receipt.
- Do not invent amounts. Use figures already on the sheet, or figures the user gives you. Leave a cell blank when the amount is unknown.
- Do not put the same obligation in two places. Rent as a recurring payment stays off the Housing budget. A dependent’s spending stays on that person’s allowance, not on a second personal budget.

## Already on the sheet

`Config_Categories`: `type`, `category_l1`, `category_l2`, `icon`, `color`, `monthly_budget`, then `budget_frequency` and `budget_every` when present.

- Write the budget and frequency only on the parent row, where `category_l2` is blank.
- `EXPENSE` parents only. Leave income and transfer budgets blank.
- `monthly_budget` is the amount for one frequency period. A daily food budget of `50000` stays `50000`, with `budget_frequency` `daily` and `budget_every` blank. A weekly budget on Thursday stores `thursday` in `budget_every`.
- Amount is a plain number. No `Rp`, no thousand separators.
- A blank or `0` budget means that category is unreserved. Spending there lowers spendable cash.
- Leave the budget blank for a category whose costs are fully covered by recurring payments or one-time plans.

`Transactions` `beneficiary`: comma-separated names. `Self` is the user. Any other name is a dependent. Names must match the beneficiaries tab.

The beneficiaries tab already exists. Freya finds it by a tab name that contains `beneficiar`. Keep that tab name. Keep the existing name column. Add `monthly_allowance`, `allowance_frequency`, and `allowance_every` on that tab if those columns are missing.

- One allowance per dependent already on the list. Leave `Self` blank.
- `monthly_allowance` is the amount for one frequency period. Blank or `0` means that person has no reserved allowance.
- `allowance_frequency` is `daily`, `weekly`, `monthly`, or `annually`. Blank means `monthly`.
- `allowance_every` follows the same schedule rules as `every`.
- Do not add an `Allowances` tab. Do not rename people. Spending tagged to that name draws this allowance. A row tagged `Self, Ari` splits equally: Self’s share draws the category budget, Ari’s share draws Ari’s allowance.

## Add these tabs

Create a tab only when it is missing. Header row first. One item per row.

### `Recurring`

`name`, `amount`, `frequency`, `every`, `category_l1`, `paid_month`, `transaction_id`

- Bills and subscriptions that must stay reserved until paid.
- `amount` is a positive plain number for one frequency period.
- `frequency` is `daily`, `weekly`, `monthly`, or `annually`. Blank means `monthly`.
- `every` is required for weekly, monthly, and annually. Leave it blank for daily. An annual bill due 26 Nov stores `11-26`.
- `category_l1` must be an `EXPENSE` parent in `Config_Categories`.
- `paid_month` is blank while unpaid. When paid, write the payday-month label as `YYYY-MM` (December 2026 is `2026-12`, even if that cycle started on 25 Nov).
- `transaction_id` is the logged payment when it exists. Leave it blank if the payment is not on `Transactions` yet.
- A new payday month clears last month’s paid state: set `paid_month` and `transaction_id` blank again. Keep `name`, `amount`, `frequency`, `every`, and `category_l1`.

### `Plans`

`name`, `amount`, `date`, `category_l1`, `paid_month`, `transaction_id`

- One-time planned purchases for the open month.
- `amount` is a positive plain number. Plans have no frequency and no `every` cell.
- `date` is `YYYY-MM-DD`, the day on the plan card.
- Same category, `paid_month`, and `transaction_id` rules as `Recurring`.
- After the month ends, leave paid rows in place. Do not copy an unpaid plan into the next month unless the user asks.

## Paid

A recurring payment or plan stays reserved until `paid_month` is the open payday month. Mark it paid only when the money has left, and log the expense on `Transactions` in the same turn when the row is missing. A paid mark with no logged expense makes spendable cash look higher than it is.

## Report

List each tab you created or edited, the parent categories that now have a budget and frequency, each dependent who now has an allowance and frequency, and any amount you left blank.

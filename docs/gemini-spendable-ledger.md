# Freya spendable cash — ledger brief

Prepare the active **Freya Ledger** sheet so spendable cash can reserve this month’s plans. Ignore backup copies. Do not edit `Dashboard`. Do not change the app.

Spendable cash (“Free to spend” in the app) is the balance of cash wallets today, minus card debt, unpaid recurring payments and one-time plans due before payday, and what category budgets and dependent allowances still need. Savings wallets count only when “Include savings” is ticked.

Frequency and the schedule cell are `docs/gemini-plan-frequency.md`. Follow that file when writing `allowance_frequency`, `allowance_every`, or a recurring `every`.

## Do not change

- Do not rename headers, or add or delete columns, on `Transactions` or `Assets_Wallets`.
- On `Config_Categories`, do not add columns. It holds no budget.
- Do not edit existing `transaction_id` values. Follow `docs/gemini-transaction-id.md` only when adding a new receipt.
- Do not invent amounts. Use figures already on the sheet, or figures the user gives you. Leave a cell blank when the amount is unknown.
- Do not put the same obligation in two places. Rent as a recurring payment stays off the Housing budget, and a bill for a dependent stays off that person’s allowance. A dependent’s spending stays on that person’s allowance, not on a second personal budget.

## Already on the sheet

Category budgets live on `Budgets` and `BudgetMonths`. Follow `docs/gemini-budget-months.md`.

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

- Bills and subscriptions that must stay reserved until paid, held on top of budgets.
- `amount` is a positive plain number for one frequency period.
- `frequency` is `daily`, `weekly`, `monthly`, or `annually`. Blank means `monthly`.
- `every` is required for weekly, monthly, and annually. Leave it blank for daily. An annual bill due 26 Nov stores `11-26`.
- `category_l1` must be an `EXPENSE` parent in `Config_Categories`.
- `paid_month` is blank while unpaid. When paid, write the payday-month label as `YYYY-MM` (December 2026 is `2026-12`, even if that cycle started on 25 Nov).
- `transaction_id` is the logged payment when it exists. Leave it blank if the payment is not on `Transactions` yet.
- A new payday month clears last month’s paid state: set `paid_month` and `transaction_id` blank again. Keep `name`, `amount`, `frequency`, `every`, and `category_l1`.

### `Plans`

`name`, `amount`, `date`, `category_l1`, `paid_month`, `transaction_id`

- One-time planned purchases, held on top of budgets once they are due before payday.
- `amount` is a positive plain number. Plans have no frequency and no `every` cell.
- `date` is `YYYY-MM-DD`, the day on the plan card.
- Same category, `paid_month`, and `transaction_id` rules as `Recurring`.
- After the month ends, leave paid rows in place. Do not copy an unpaid plan into the next month unless the user asks.

## Paid

A recurring payment or plan stays reserved until `paid_month` is the open payday month. Mark it paid only when the money has left, and log the expense on `Transactions` in the same turn when the row is missing. A paid mark with no logged expense makes spendable cash look higher than it is.

## Report

List each tab you created or edited, the categories that now have a budget, each dependent who now has an allowance and frequency, and any amount you left blank.

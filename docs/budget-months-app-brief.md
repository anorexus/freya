# Brief: budget history and monthly report

## Problem

Each budget is one row with a single amount. Changing the amount rewrites the row, so past months are recalculated against today's figure and there is no record of what the budget was. There is no report of spent vs budget per month.

## Goal

Keep each budget's amount per month on a `BudgetMonths` tab, keyed by a stable `budget_id`, and show a monthly report of budget, spent and remaining. The sheet format is in `docs/gemini-budget-months.md`. Follow it exactly. Use the same pattern as the plan Payments work (`docs/recurring-payments-app-brief.md`).

## Changes

1. **Stable budget id**
   - Add `budget_id` and `active` to the budget headers.
   - Generate `bg-xxxx` for new budgets, using the same alphabet as `newTransactionId`.
   - Find budget rows by `budget_id`, not `rowNumber`. Look the row number up again by `budget_id` before writing.
2. **BudgetMonths tab**
   - Add `BUDGET_MONTH_HEADERS = ["budget_id", "month", "amount", "note"]`.
   - Read it in the same batch as the other tabs in `src/data/googleSheet.ts`. Create the tab when it's missing.
   - Add a `BudgetMonthRecord` type and parser next to the budget record.
3. **Amount for a month**
   - Add `budgetAmountFor(budgetId, month)`: the row for that month, else the latest earlier row, else none.
   - Everything that shows a budget amount uses this helper with the month being viewed, not the current month.
4. **Editing a budget amount**
   - Ask "from which month" (default: the month being viewed).
   - Upsert the BudgetMonths row for `budget_id` + that month. Earlier months stay as they are.
   - Stop writing `amount` on the Budgets row.
   - Make the simulation ledger (`LedgerContext.tsx`, `simulationLedger.ts`) behave the same way.
5. **Spent**
   - `spentFor(budget, month)`: sum of expense transactions in that month matching `category_l1` (and `category_l2` if set). Leave transfers out, as cashflow does.
   - Never store spent on the sheet.
6. **Monthly report**
   - A report view with a month pager, like the transactions page.
   - One row per budget with an amount that month: name, budget, spent, remaining, % used. Overspend shows as negative remaining in the expense color.
   - A total row.
   - A 6-month trend per budget: spent bars with a budget marker line, using the shared chart tip and pill from the cashflow and spending trend cards.
   - Include inactive budgets in months where they had an amount.
7. **Deleting a budget**
   - Set `active` to `FALSE` instead of removing the row. Keep its BudgetMonths rows.
8. **Migration on sync**
   - For budget rows with `amount` but no BudgetMonths row, write one row once (see the doc's migration section). Never delete the old cell.

## Out of scope

- Rollover of unspent or overspent amounts into the next month.
- Freezing spent per month. If a transaction's category changes, past months recalculate.
- Allowances. They keep working as they do now.

## Done when

- Raising budget A in January leaves December's report unchanged.
- A month with no BudgetMonths row shows the previous month's amount.
- Editing the same month twice updates one row instead of adding a second.
- A stopped budget still appears in past months' reports.
- An existing sheet migrates on first sync without losing any budget.
- Inline checks cover `budgetAmountFor` (exact month, carry-forward, before the first row), `spentFor`, and the upsert.

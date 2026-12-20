# Brief: plan payment history

## Problem

The `Recurring` and `Plans` tabs hold one row per plan, with a single `paid_month` and `transaction_id`. Marking a plan paid (`writePlan` → `writePlanRow` in `src/data/googleSheet.ts`) overwrites that row. For recurring plans, only the latest payment survives. For one-time plans, a corrected link replaces the old one with no trail. Plans are also found by `rowNumber`, which shifts when a row is deleted.

## Goal

Keep every payment of every recurring and one-time plan on one `Payments` tab, each linked to its real transaction by `transaction_id`. The app reads paid state from one place. The sheet format is in `docs/gemini-recurring-payments.md`. Follow it exactly.

## Changes

1. **Stable plan id**
   - Add `plan_id` to both `RECURRING_HEADERS` and `PLAN_HEADERS` in `src/data/plans.ts`.
   - Generate `rp-xxxx` for new plans, using the same alphabet as `newTransactionId`. Ids are unique across both tabs.
   - Find plan rows by `plan_id`, not `rowNumber`. Keep `rowNumber` only for the row write itself, and look it up again by `plan_id` before writing.
2. **Payments tab**
   - Add `PAYMENT_HEADERS = ["plan_id", "period", "due_date", "expected_amount", "status", "transaction_id"]`.
   - Read it in the same batch as `Plans` and `Recurring` (`googleSheet.ts`, around the `tabs.includes(...)` ranges). Create the tab when it's missing.
   - Add a `PaymentRecord` type and parser next to `PlanRecord`.
   - Add a `periodFor(plan, date)` helper:
     - one-time: `YYYY-MM-DD` (the plan date)
     - monthly: `YYYY-MM`
     - annually: `YYYY`
     - weekly and daily: the due date
3. **Mark as paid** (once and recurring)
   - Upsert the Payments row for `plan_id` + `period`. Update it if it exists, otherwise append it.
   - Stop writing `paid_month` and `transaction_id` on the plan rows of either tab.
   - Make the simulation ledger (`LedgerContext.tsx` `savePlan`, `simulationLedger.ts`) behave the same way.
4. **Reading paid state**
   - "Is this plan paid" = a Payments row for its current period with `status = paid`.
   - For a one-time plan that's its single row.
   - The upcoming payments calendar reads `pending` and missing periods from Payments for both kinds.
5. **Deleting a plan**
   - Remove the plan row as today.
   - Keep its Payments rows. They're history, and the transactions still exist.
6. **Migration on sync**
   - For rows on either tab that have `paid_month` but no matching Payments row, write the Payments row once (see the doc's migration section).
   - Never delete the old cells.

## Out of scope

- Splitting one payment across several transactions.
- Budgets and allowances. They keep working as they do now.

## Done when

- Marking December paid leaves November's Payments row unchanged.
- A one-time plan has one Payments row, and correcting its link updates that row instead of adding a second.
- Deleting a plan row above another plan doesn't break that plan's history.
- An existing sheet migrates on first sync without losing a paid month on either tab.
- The inline checks in `plans.ts` cover:
  - `periodFor` for one-time and for each frequency
  - the upsert (no duplicate `plan_id` + `period`)

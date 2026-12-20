# Freya UX copy audit

2026-12-19 · ux-writing skill · scope: `src/` and `library/src/components/` (DesignSystem preview excluded)

Overall: **6/10**. The copy is short and calm. The main problems are mixed words for the same thing, errors that stop without saying what to do next, and some developer wording that users can see.

## 1. Use one word for each thing (highest impact)

| Concept | Words in use now | Use this |
|---|---|---|
| Auth | Login with Google, Logout, Sign in again | **Sign in with Google**, **Sign out** |
| Record a transaction | Add transaction, Log an expense, logging, Recording | **Add** (button and errors) |
| The data store | ledger, sheet, Freya Ledger, template | **ledger**. Say "Google Sheet" only when you ask the user to fix the sheet itself. |
| Money out | Expense, Expenses so far, Monthly expense, Spending, Average spending | **Spending** in titles. **Expense** only as the transaction type. |
| Money holders | Accounts, wallets ("No wallets yet") | **Accounts** |
| Category level 2 | Sub-category, Subcategory, L2 | **Subcategory** |
| Free money | Safe to spend, Spendable cash, Spendable | **Safe to spend** |
| Reserved money | Planned payment, Planned expense, Recurring bills | **Planned** (total). Rows: Budgets, Allowances, Bills, One-time plans |
| Time ranges | Trailing 6 months, Last 6 months | **Last 6 months** |

## 2. Errors: say what failed and what to do

| Where | Now | Suggested |
|---|---|---|
| `googleSheet.ts:748` | Google request failed (403). | Google Sheets refused the request. Sign in again. *(map 401/403 → sign in, 429 → "Too many requests. Wait a minute and try again.", 5xx → "Google Sheets is down. Try again later.")* |
| `Dashboard.tsx:54` | Sync needs attention. | Couldn't sync your ledger |
| `Dashboard.tsx:59` | Sheet needs repair. | Can't add new rows |
| `contract.ts:73` | Sheet headers no longer match Freya. {detail} Restore the template headers to log new rows. Reading still works. | Some column headers in your Google Sheet changed: {detail}. Change them back to add new rows. You can still view your data. |
| `contract.ts:46` | The sheet is missing the {tab} tab. Restore the Freya template to log new rows. | Your Google Sheet is missing the {tab} tab. Add it back to add new rows. |
| `LedgerContext.tsx` (all fallbacks) | Could not save the plan. / Could not log the transaction. / … | Couldn't save the plan. Try again. / Couldn't add the transaction. Try again. *(use "Couldn't" and always end with a next step)* |
| `LedgerContext.tsx:552` | Row 14 excluded. | Row 14 skipped: {reason}. Fix it in the sheet to include it. |
| `LedgerContext.tsx:561` | 3 rows excluded. | 3 rows skipped. Fix them in the sheet to include them. |
| auth throws | Sign in again before logging. / …before saving. / …before deleting. | Your sign-in expired. Sign in again to add this. *(same pattern for save and delete)* |
| not-on-sheet throws | That category is not on the sheet. | This category isn't in your ledger anymore. Choose another. *(same pattern for beneficiary, plan, transaction)* |
| ledger throw | This ledger cannot take a new line yet. | Can't add to this ledger yet. *(say why: still loading? needs repair?)* |
| ledger throw | Open a ledger before saving a plan. | Choose a ledger first. |
| `auth/google.ts` | Missing Google client ID. | Leave as is. Only you see it during setup. |

**Validation, inline:**

| Now | Suggested |
|---|---|
| Amount has to be a number greater than zero. / Amount has to be greater than zero. | Enter an amount above 0. *(one string everywhere)* |
| Name the transaction. | Add a name. |
| Choose a date and time. / Choose a date. | Keep. Use one of them consistently. |
| Choose a different account to transfer into. | Choose a different account to move money to. |

**Developer wording that can reach the UI.** These are thrown with `throw new Error` and shown through `error.message`. If the user can see any of them, rewrite or wrap it:
`a blank amount cannot save` → Enter an amount. · `a budget needs a category` / `a one-time plan needs a category` → Choose a category for this plan. · `annual every is month and day` → Choose a month and day. · `weekly every is the weekday` → Choose a day of the week. · `allowance plans keep no category` → Allowances don't use a category. · `edit keeps the other line` → leave as is (internal).

## 3. Empty states: explain and give a next step

| Where | Now | Suggested |
|---|---|---|
| SpendingCard:884 | There's no transaction yet | No transactions this month · [Add transaction] |
| ExpenseCard / SpendingCard | No expenses yet | No spending this month |
| SpendingCard:973 | No income this month | Keep |
| Dashboard.tsx | No spending in this range · Log an expense, or widen the range, to see the L2 breakdown. | No spending in this range · Add an expense or choose a longer range to see subcategories. |
| TransactionListCard | No transactions for this search. | No transactions match "{query}" |
| WealthDistribution | No wallets yet | No accounts yet |
| AddTransactionCardV2:1471 | Receipt details come in the next pass. | Hide it until it ships, or write "Receipt details coming soon" |

## 4. Labels, buttons, status

| Where | Now | Suggested | Why |
|---|---|---|---|
| Profile:40 | More option | More options | Typo |
| Transactions:299 | Search transaction | Search transactions | Grammar |
| AddTransactionCardV2 / PlanComposer | Beneficiary\*, Notes\* | Beneficiary (optional), Notes (optional) | Nothing explains the asterisk, and it usually means required. LogDialog already uses "Optional". |
| AddTransactionCardV2:1315 | Put note here | Add a note | Natural wording |
| AddTransactionCardV2:991 | Recording · Freya is writing this line. It stays here until the ledger shows it. | Saving… · This stays here until it appears in your ledger. | Plain wording, no "line" |
| PlanComposer:365 | Plan a transaction | New plan | Matches "Add plan" |
| PlanComposer | Select biller / category / … | Choose biller / … | The rest of the app says "Choose" |
| SafeToSpendCard:71 | Days remaining | Days left | Shorter |
| LiquidityCard | Days remaining to payday / Days remaining this month | Days to payday / Days left this month | Shorter |
| SafeToSpendCard:89 | Available liquidity | Cash available | Plain wording |
| SafeToSpendCard:103 | Insight | See insights | Buttons need a verb |
| SafeToSpendCard:102 | Can I afford? | Keep | Clear question |
| TransactionDetails | Slide to delete → Click twice to cancel | Slide to delete → Deleting… Click twice to undo | "Cancel" could mean either cancel the delete or close the panel |
| FinancialHealthCard | Your financial foundations are holding. / Several … need strengthening. / … need attention. | You're on solid ground. / A few areas need work. / Some areas need attention now. | "Foundations" is abstract. Better still: "2 of 5 checks need work." |
| Dashboard.tsx | Expense by sub-category | Spending by subcategory | Same term as the rest |
| Dashboard.tsx | Share | % of total | Clearer column header |
| Dashboard.tsx | Trailing 6 months | Last 6 months | Same term as the rest |
| DatePickerCard | aria-label "Calendar card" | Calendar | Don't put "card" in labels for screen readers |
| Sidebar | Expand | Expand sidebar | Matches "Collapse sidebar" |

## Keep as is

Your money. Your control. · Choose a ledger · Create ledger · Sync · Synced {date} · Safe to spend · Done · Edit · Apply / Cancel · No matches · Net cashflow · Monthly planner · Add plan · Can I afford?

# Freya UX copy audit

2026-12-23 · ux-writing skill · scope: all of `src/` and `library/src/` except the DesignSystem preview.
Replaces the 2026-12-19 audit, which is in git history.

Overall: **7/10**, up from 6. Errors and empty states are mostly fixed. What remains is in the screens built since: Afford, Import, Projection, Installments and Budget report.

## 0. Done today: "Left to keep" card

| Now | Was | Why |
|---|---|---|
| Free to spend | Left after plans, Left to keep | Answers the question: what can I spend before payday without touching bills or plans |
| Set aside | Planned | This side also holds card debt, which nobody planned |
| Days to payday | Days left | Left until what? Same words as the Overall balance card |
| Allowance left | Allowance | Matches "Budget left" |
| One-time plans | One time | Needed a noun |
| Can I afford it? | Can I afford? | Complete sentence. Matches the page it opens |

The Afford page now says "free to spend", "Set aside", "Cash" and "Card debt" too.

## 1. Copy that says something untrue (fix first)

| Where | Now | Problem | Suggested |
|---|---|---|---|
| `AffordPage.jsx:94` | "Yes · You can, with room to spare" with no amount typed | Answers before you ask | Enter an amount to check. |
| `AffordPage.jsx:109-110` | "still reserved" / "still covered" | Fixed text. Still shown when the answer is "No" | Show the amounts. They are already passed in, only hidden by `status` |
| `health.js:87` | Expenses exceeded income. | Fine, but at a net worth of exactly 0 line 107 says "Debt exceeds assets." | Assets and debt are equal. |
| `AddTransactionCardV2.jsx:1473` | Receipt details coming soon. | Promises a feature on a dead-end screen | Remove the entry until it works |

## 2. One word for each thing

| Concept | In use now | Use |
|---|---|---|
| Leave the account | Logout (Profile), Sign out (Sidebar, AuthCard) | **Sign out** |
| Money after planning | Left over (Planner), Free to spend | Keep both. Planner compares *income* with plans, the card compares *cash* |
| Budget still unspent | Remaining, Remaining budget, Budget left, % left | **Left** |
| Repeat yearly | Annually (composer), Annual (planner row) | **Yearly** in both |
| Paid toast | Marked paid / Marked unpaid | **Marked as paid / Marked as unpaid**, like the button |
| Choosing | Select transaction, Choose category | **Choose** |
| Category level 2 | sub-category (SpendingCard), Subcategory | **subcategory** |
| Cash | Available liquidity, Total liquidity, Cash available, Cash on hand | **Cash on hand** |
| Cash flow | Cashflow, Cash flow | **Cashflow** |
| Future money page | Outlook (tab), Projection (dialog), Projected net worth | **Projection** |
| Monthly spend | Monthly expenses, Monthly spending | **Monthly spending** |

## 3. Errors

| Where | Now | Suggested |
|---|---|---|
| `LedgerContext.tsx:408` | This ledger cannot take a new line yet. | Fix your Google Sheet before converting this. |
| `LedgerContext.tsx:410` | Sign in again before converting. | Your sign-in expired. Sign in again to convert this. |
| `LedgerContext.tsx:415` | That transaction is not on the sheet. | This transaction isn't in your ledger anymore. Sync and try again. |
| `LedgerContext.tsx:425` | The new installments were added, but the old rows were not removed. Delete the old rows by hand. | Installments added, but the original is still there. Delete it so it isn't counted twice. |
| `LedgerContext.tsx:428`, `InstallmentCard.jsx:119` | Could not convert (the transaction). | Couldn't convert the transaction. Try again. |
| `InstallmentCard.jsx:119` | Could not save the plan. | Couldn't save the installments. Try again. |
| `LedgerContext.tsx:636` | Sign in before creating a sheet. | Sign in to create a ledger. |
| `googleSheet.ts:843, 963` | The sheet has no beneficiaries tab. / The sheet is missing the {tab} tab. | Your Google Sheet is missing the {tab} tab. Add it back, then sync. |
| `google.ts:70, 78` | Google sign-in failed to load. / Google did not return a token. | Google sign-in didn't load. Check your connection and reload. / Google sign-in didn't finish. Try again. |
| `ImportPage.jsx:141` | Import problem | Couldn't import this file (reading) / Couldn't add these rows (saving) |
| `readPdf.ts:9` | This PDF can't be opened. | This PDF can't be opened. Download it again from your bank. |
| `parsers.ts:108` | Couldn't find the statement totals. | Couldn't find the statement totals. Check the rows yourself before adding. |

## 4. Empty states

| Where | Now | Suggested |
|---|---|---|
| Planner list | Add plan | No plans yet · Add plan. When a type filter is on: No {type} plans |
| Calendar | Add scheduled payment · Nothing planned yet | No upcoming payments · Add a plan |
| Calendar, all paid | All done · No more payments coming up | All paid · Nothing else due |
| PlanPayCard:180 | No expenses match this month. | No matching expenses this month. Try another month or clear the filters. |
| Transactions | No transactions match your search. | Shown for an empty month too. Without a search or filter: No transactions this month |
| Budget report | No budgets this month. Add one in the monthly planner. | Keep. Add an "Add budget" button |

## 5. Labels and buttons

| Where | Now | Suggested | Why |
|---|---|---|---|
| Toasts | Deleted ! · Updated ! · Converted ! · Copied ! | Deleted · Updated · Converted · Copied | Stray space, and deleting is not a celebration |
| ImportPage | Write to ledger | Add {n} to ledger | Plain verb, shows the count |
| ImportPage | EXPENSE / INCOME / TRANSFER groups | Expense / Income / Transfer | Raw sheet values |
| ImportPage | Include {name} | Keep | Good screen reader label |
| ImportPage:123 | They are read in your browser and never uploaded. | Freya reads them in your browser and never uploads them. | Active voice |
| IncomeCard | Set amount · 12-month median · 6-month avg | My amount · Typical month · 6-month average | "Median" needs explaining |
| IncomeCard:110 | The middle value of your salary over the last N full months. It updates as you log. | Your typical salary over the last N full months. Updates by itself. | Shorter |
| IncomeCard:110, 155 | No full month of history yet, so the median is zero. | No full month yet. Set your own amount for now. | Gives a next step |
| IncomeCard:143 | Enter only what you get on top of normal pay that month, after tax. It repeats every year. | Extra pay only, after tax. Repeats every year. | 18 words to 8 |
| InstallmentCard | Payment 1/6 - 2026-01-24 | Payment 1 of 6 · 24 Jan 2026 | Raw date |
| InstallmentCard | Saving / Converting | Saving… / Converting… | Shows progress |
| InstallmentCard:207 | Saving replaces every payment in this plan, including changes you made to a single payment. | Saving replaces every payment, including ones you edited. | Shorter |
| PlanPayCard | Mark without transaction | Mark as paid without one | Reads as a full action |
| BudgetReport | Planner (button) | Back to planner | Needs a verb |
| BudgetReport | Remaining of Rp… | Left of Rp… | Natural wording |
| CalendarCard | Upcoming payment | Upcoming payments | It is a list |
| CalendarCard | Due in 3d · 2 Bills | Due in 3 days · 2 bills | Full word, sentence case |
| Charts | Compare to Nov, cashflow in Dec | Cashflow in Dec, compared with Nov | Grammar |
| SpendingCard | Top category with total | Top category | "with total" adds nothing |
| SpendingCard | Biggest spending · 20% from limit | Biggest expense · 20% of limit | Grammar |
| WealthDistribution | Most balance | Largest balance | Grammar |
| Profile | Category | Categories | It opens a list |
| Profile:73 | Reset the simulation ledger? Your changes will be lost. | Reset the simulation? You'll lose your changes. | Shorter, active |
| AuthCard | Create ledger (title) · Create Ledger (button) | Create ledger | Sentence case |
| App:139 | …then shows the month as cashflow. The records stay yours, in the browser or in a Google Sheet you can edit. | See where your money goes each month. Your records stay in your browser or your own Google Sheet. | Leads with the benefit |

**Financial health** gives orders without a how:

| Now | Suggested |
|---|---|
| Improve monthly cash flow by about Rp X. | Spend about Rp X less a month to break even. |
| Raise net worth by about Rp X so assets exceed debt. | Pay down about Rp X so you own more than you owe. |
| Increase available liquidity by about Rp X to reach 6 months. | Save about Rp X more to cover 6 months of spending. |

## 6. Old screen still reachable

Profile → Category opens the first version of the app (`Shell.tsx`, `LogDialog.tsx`). It shows developer wording: "Headers match the M1 contract", "Sheet contract is broken", "Stored as a positive number. Type decides the sign.", "Load sample", "Log transaction". Rebuild or remove the screen instead of rewriting its copy.

## Not a wording issue

The "32 days" pill is red at the start of every month because `level()` treats more than 14 days as negative. Red reads as a warning when nothing is wrong. A neutral pill would fit better.

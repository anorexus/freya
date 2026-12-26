# Changelog

## 2026-12-26 — Recurring payments by due date (0.1.55)

- A monthly payment is tracked by its due date, so a payday month can hold two of the same plan, or none.
- Free to spend, the planner, the calendar and overdue follow each due date.
- The transaction picker names the plan and date a transaction is already linked to.
- A plan due on the 31st falls on the last day of shorter months.
- Upcoming payments keep every overdue plan and say when it was due.
- The liquidity and spending chart uses one scale and shows average spending.

## 2026-12-26 — Update prompt (0.1.54)

- When a new version is ready, the app offers Reload, or Update on the sign-in page.
- A service worker keeps a copy of the app, so it opens offline.

## 2026-12-26 — Liquidity trend and flat account lists (0.1.53)

- Analytics leads with net worth and adds a chart of available liquidity against spending.
- Analytics on a phone drops the cashflow, spending and month picker blocks.
- Account cards list their rows flat instead of stacked.
- The "Invested" line shows the cost of what was held each day.
- Describe USDT and trading balances in the investment tab rules.

## 2026-12-26 — Asset logos and a month per page (0.1.52)

- Investments shows asset logos, and money taken out now comes off "Invested".
- Each page keeps its own month and opens on the latest one.
- Analytics is in the desktop sidebar, shows net worth and always covers all accounts.
- Accounts no longer has the month picker or the wealth arc.
- The free-to-spend bar shows free money against what is already spoken for.
- The phone calendar has a new look, and upcoming days show what is due.
- Going forward through history is blocked.
- The price script covers gold and sold assets, from the first trade.

## 2026-12-26 — Salary starts the month (0.1.51)

- A recorded salary starts the month on its date. Until then, the expected payday is used.
- Remove the hand-set paydays and the holiday switch from Settings.

## 2026-12-26 — Asset history and one net worth (0.1.50)

- Tap an asset on Investments to see its history. The chart gains an "All" range and says "Invested".
- The net worth card can add investments to the total and chart.
- Net worth is the same everywhere: card debt and unpaid loans come off it.
- The price script fetches coin prices from Yahoo and saves after each asset.

## 2026-12-26 — Investments page (0.1.49)

- Add an Investments page under Accounts, with value, gain and a chart over time. It only reads the sheet and never counts toward liquidity.
- Add `docs/prices.gs`, which saves daily prices, and describe the investment tabs.
- Redesign the UX goals page.
- The "MAX" range is now "All" and shows every month.

## 2026-12-25 — Refunds, affordability and UX goals (0.1.48)

- Count a purchase at its amount after refunds, even when a filter hides the refund row.
- "Can I afford it?" takes an optional category and warns when it goes over that budget.
- Add a UX goals page under the profile.
- Line up the savings rate columns with the goal line.

## 2026-12-25 — Figma logo (0.1.47)

- Use the white circle artwork for the Figma biller logo.

## 2026-12-24 — Insights and debt tweaks (0.1.46)

- Redesign the savings rate chart with a goal tag, category marks and an insight line.
- Explain card debt and net worth on Insights, and remove the Move to savings button.
- The outer debt ring now shows what is left after debt. Debt Collection no longer lowers the debt.
- Add budget trend and budget bar previews to the design system.

## 2026-12-24 — Insights page (0.1.45)

- Add an Insights page with runway and savings rate.
- Type a monthly expense for the projection; the sample data keeps its own projection.
- Say in plain words what the net worth projection is based on.
- Show all matching transactions from a transaction, and go back or home in one tap.
- Update income, budget, planner, date picker, and button styling.

## 2026-12-24 — Category types and transaction breakdown (0.1.44)

- Delete Cursor editor files, an old copy audit, and finished briefs.
- Change a category's type; a rename updates matching rows of either type.
- Show a transaction breakdown, slide to delete, and Back buttons to the profile page.
- Update categories, transaction filters, the calendar, sidebar, and cards.

## 2026-12-24 — Item price breakdown (0.1.43)

- Record quantity, unit price, and discount per item. The app adds three columns to Transactions on sync.
- Show payslip lines on salary transactions, read from Transaction_Lines.
- Update the date picker, installments, plan composer, settings, and add-transaction card.

## 2026-12-23 — Settings and categories (0.1.42)

- Add a Settings page. Settings are saved to a Settings tab in the ledger, so they survive a new device.
- Add, rename, and delete categories in the app; a rename updates matching rows.
- Replace the safe to spend card with a free to spend card, and add pull to refresh.
- Update the iOS shortcut, import page, and navigation. Remove the old shell and categories pages.

## 2026-12-23 — Faster pages, projection settings, and free to spend (0.1.41)

- Speed up month changes, chart hover, and the transactions list, and lock page zoom on phones.
- Add projection settings to the trend card: monthly income, yearly bonuses, and the expense basis. No pay figures are built in.
- Rework free to spend and plans: bills and one-time plans stand apart from budgets, and savings can be counted.
- Keep browser history in step with the view, add swipe back, and add a month picker.
- Fill the simulation with sample data for every feature.
- Make the iOS shortcut review list clearer and show the reply when a save fails.

## 2026-12-23 — PDF import and installments (0.1.40)

- Add an import page that reads bank and wallet PDF statements, using pdfjs-dist.
- Rework installments and the installment card.
- Add an iOS shortcut that logs a receipt from the phone.
- Update the budget card, transactions, ledger data, and shared styles.

## 2026-12-23 — Transfers share one id (0.1.39)

- Save both sides of an internal transfer under one transaction id, with a name that says what moved and which way, so the details show From and To.
- Editing a transfer fills in both accounts and changes both rows. It used to leave the old Transfer In behind and add a new one.
- An older transfer with only one side in the ledger can be edited without inventing the other side.
- The id and import rules now ask for one id per transfer.

## 2026-12-22 — Early December payday (0.1.39)

- Set the December 2026 payday to the 22nd, the day the company paid. December runs 25 Nov – 21 Dec and January opens on 22 Dec.
- Other months keep the 25th rule.

## 2026-12-21 — Insights page and trend outlook (0.1.38)

- Add an Insights page opened from the safe to spend card, and slide the Afford and Insights pages over the dashboard.
- Extend the trend card with a forward outlook, built from plans and recent spending.
- On phones, move cashflow and spending to Analytics. Desktop Dashboard tab opens the Dashboard itself.
- Tidy the budget, plan, account, and profile cards.

## 2026-12-20 — Card debt in safe to spend (0.1.37)

- Subtract credit card debt from safe to spend, on the card and the afford page.
- Read budgets only from the Budgets and BudgetMonths tabs; the old Config_Categories budget columns are ignored.
- Redesign the budget report and budget gauge.
- Update the schema rule and the sheet briefs to match.

## 2026-12-20 — Budget months and plan payments (0.1.36)

- Keep each budget amount per month on a BudgetMonths tab, and add a monthly budget report.
- Record every plan payment on a Payments tab, keyed by a stable plan id.
- On load, migrate an existing sheet: add the new tabs and id columns.
- Add a plan pay card, a wide budget gauge, and the briefs that describe the sheet format.

## 2026-12-20 — Afford page and plan breakdown (0.1.35)

- Add an afford page, and a breakdown of plans nested under a budget or allowance in the plan detail sheet.
- Carry plan and spendable changes through the sheet, local, and simulation ledgers.
- Smooth the fold transitions on the add-transaction card, and tidy buttons, lists, and the planner.

## 2026-12-20 — Safe to spend rows (0.1.34)

- Hide zero-amount rows in the safe-to-spend card, and always show the share next to each name.

## 2026-12-20 — Simulation reset (0.1.33)

- Add a reset for the simulation ledger and its plans, and keep an empty plan list instead of reseeding it.
- The Dashboard tab reopens the planner when you left from it.
- Show "from budget" on the budget card, and a slow fake save in simulation so the paid state is visible.
- Polish card styles and add a reset icon.

## 2026-12-20 — Budget and installment cards (0.1.32)

- Add a budget card and an installment card, and show a biller on plans.
- Plan timing reads in plain words ("Every day", "Every 5 Mar", ordinal days).
- Refresh the ledger context, sheet and local ledgers, and the simulation ledger (wallet ids now match wallet names).
- Tidy shared card and page components, add a UX copy audit, and add check, calendar, Google, and Grab icons.

## 2026-12-19 — Safe to spend and plan composer (0.1.31)

- Add a safe-to-spend card and a plan composer, with plans kept in a new plans store.
- Rework the calendar card and the planner, and wire both into the dashboard.
- Extend the sheet, local, and simulation ledgers and the ledger context to carry plans.
- Add afford, insight, and biller icons, plus a few card and list tweaks. Drop two unused calendar images.

## 2026-12-19 — OpenCode dev guidelines (0.1.30)

- Add a root AGENTS.md so OpenCode follows the Freya rules every session: ponytail, design tokens, transaction ids, Go, Obsidian log, CodeGraph.
- Port freya-git, verify-freya, and ledger-import into .opencode/skills so OpenCode loads the same workflows Cursor already had.

## 2026-12-18 — Monthly planner (0.1.29)

- Add a Monthly planner page. The plans on it are sample rows, not the sheet.
- Read category budget frequency from the sheet. Older sheets without those columns still open.
- Rename the token files, and drop the unused public logos.

## 2026-12-18 — Trend v4 (0.1.28)

- Use the v4 trend on the dashboard and analytics.
- Document the net-worth line in the design system, and put the login hero back in its frame.
- Restore tertiary type to the darker gray.

## 2026-12-18 — Login hero (0.1.27)

- Serve the login hero as WebP and preload it.
- Show a subcategory as parent, then child, and list simulation beneficiaries from the ledger.
- Record a landed push in the Obsidian history note.

## 2026-12-17 — Spending pages (0.1.26)

- Slide the spending rows as pages, and ease the card height when the view changes.
- Leave the beneficiary mark off the biggest-spending row.

## 2026-12-17 — Added receipt (0.1.25)

- After a save, show the transaction that was just added, with Done.
- Draw the processing button with a voice glow. A simulation save and delete wait so that state is visible.
- Keep the delete slide in place until the ledger finishes. A missing sign-in lets the slide reset.

## 2026-12-16 — Transaction scroll (0.1.24)

- Keep the transaction search fixed and scroll the month, chart, and list together.
- Delete commits after a drag past 75%. A second tap or click cancels it.
- Mark a row that has a beneficiary, and drop the glow on the trend line.

## 2026-12-16 — Detail slide (0.1.23)

- Slide between phone tabs. Desktop still switches with no motion.
- Restyle transaction details, and delete by sliding the button past halfway.
- Reset the spending chart when its view changes.

## 2026-12-16 — Dashboard pan (0.1.22)

- Keep the phone dashboard from scrolling sideways. A vertical pan still scrolls the page.

## 2026-12-16 — Shared month (0.1.21)

- Keep the selected month when moving between Dashboard, Transactions, Analytics, and Accounts.
- A second tap on the current tab scrolls to the top. One tap returns that tab to its root.
- Let a guest sign in from the profile sheet.

## 2026-12-15 — Profile slide (0.1.20)

- Slide between sidebar tabs, and open a profile sheet from the dashboard on a phone.
- Tighten the card layout, the wealth split, and the spending ring.
- Drop the unused category icon and add the nav marks.

## 2026-12-15 — Account month (0.1.19)

- Step the Accounts page by month and show each wallet’s balance through that period.
- Put the version on the auth card, and use the design-system button in the old shell and log dialog.
- Add a credit card to the simulation ledger.

## 2026-12-15 — Analytics page (0.1.18)

- Add an Analytics page in the nav, in place of Profile, with the month’s spending.
- Sit the mobile balance card beside liquidity. Its bar is the share of income still left.
- Move positive status from cyan to green, and open add-card pickers as menus on desktop.
- Refresh the simulation ledger and account icons.

## 2026-12-12 — Amount roll (0.1.17)

- Roll the last typed digit on the add-card amount through the digit before it.
- Flatten the sidebar wordmark to a single color and fit it to the nav slot.

## 2026-12-12 — Transition blur (0.1.16)

- Add transition-blur tokens: soft while something is moving, sharp when it rests.
- Draw the wealth pie in, and let the simulation add a transaction from the phone tab bar.

## 2026-12-12 — Processing button (0.1.15)

- Show a processing button while a transaction is saving.
- Close a spending drill when the click or Escape lands outside it.

## 2026-12-11 — Health and odometer (0.1.14)

- Add a financial health card, and roll amounts with an odometer.
- Wait for a save to finish before treating it as done. The add card uses a distortion wave.
- Set the site theme color to `#18181A`.

## 2026-12-11 — Surplus amount (0.1.13)

- Show the surplus or deficit amount beside the cashflow rate.
- Show that signed amount in the center of the cashflow spending ring.

## 2026-12-11 — Cashflow rate (0.1.12)

- Show the cashflow card rate as net divided by income. No income shows a dash.

## 2026-12-11 — Wealth balances (0.1.11)

- Plot each wealth point from wallet balances up to that day. Card debt counts, and unused card limit does not.

## 2026-12-11 — Month span (0.1.10)

- Stop the month arrows at the first and last month that contains a transaction.
- On a past month, count liquidity through that month’s end and freeze wallet balances there.
- Show a surplus or deficit against expenses on the landscape spending ring.

## 2026-12-11 — Wealth breakdown and line edits (0.1.9)

- Show wealth as its own breakdown on Accounts, and open that wallet’s transactions from a row.
- Edit one line of a receipt in place. The other lines that share its id stay.
- Add an unknown mark for a wallet or category that has no icon.

## 2026-12-10 — Deploy check (0.1.8)

- Run `npm ci` and the production build on this machine before a deploy push.
- Drop the unused receipt line so `tsc` can finish.

## 2026-12-10 — Holiday payday (0.1.7)

- Walk the 25th back over weekends and Indonesian national holidays. Christmas 2026 pays on the 24th.
- Keep 2025–2027 holidays in the app, and fetch a later year once from Tanggal Merah.

## 2026-12-10 — Go versions (0.1.6)

- A plain Go now bumps the patch version and tags it. The push still waits for a deploy.
- Net a later opposite-sign line on the same transaction against the first line, so a refund lowers the original spend.

## 2026-12-10 — Spending trend (0.1.5)

- Draw spending as equal blocks on a step line, with a daily or monthly grain and the period total under the chart.
- Size the add-card date and combo fields to the text they show.

## 2026-12-10 — Friday payday and cashflow ring (0.1.4)

- When the 25th is a weekend, payday is the Friday before, and the next label opens that day.
- Let the landscape spending card show income against expense, with a savings rate.
- Rebuild the add-transaction card and refresh the simulation ledger.

## 2026-12-10 — Wallet color and search

- Tint wallet marks with the wallet color, and let search fields clear.
- Paint a shared category name by the row type, so expense Gifts stays the expense color.
- Drill into subcategories only on the landscape spending card. The wealth chart opens on 1Y.

## 2026-12-09 — Amount mark and git skill (0.1.3)

- Soften the amount mark on the add-transaction card, and add the shared category icon.
- Keep the git job list in the repo so another machine can run it.

## 2026-12-09 — Sheet dates and subcategories

- Give a new transaction an `fy-` id, and write the date as a real sheet date so it has no leading apostrophe.
- Show a category’s subcategories when one spending slice is selected.
- Use the library icon in the sidebar, and accept a few extra names for wallet icon and color columns.

## 2026-12-08 — Sheet edits and wealth

- Update a transaction on its existing sheet rows, and keep the real row number when blank lines sit above it.
- Read the stored amount, so a rounded zero on screen does not become a zero in the total.
- Draw the wealth chart from the current net worth, and sort a picked spending category by highest amount.

## 2026-12-08 — Pages lockfile

- Pin esbuild 0.28.2 in the lockfile so `npm ci` on GitHub Pages can install.

## 2026-12-08 — Oxlint

- Run oxlint through Vite, and reformat the files it flagged.
- Add the product brief and the verify notes for the dashboard, transactions, and accounts.

## 2026-12-07 — Payday month

- Treat the open month as the 25th through the 24th, and keep day 1 as a calendar month.
- Remember the start day on this machine. The default is 25.

## 2026-12-05 — Account marks and color fills

- Show each account from its sheet icon, using the new account marks.
- Read a blank color cell from the sheet fill, and keep the last category rows on this machine.
- Drop the unused extra transfer icon.

## 2026-12-05 — Category icons

- Paint each transaction row with its category icon, tinted to the category color.
- Point the seeded categories and the simulation ledger at those icon names.
- Color the spending-ring dots from the same category color.

## 2026-12-05 — Ledger clock time

- Read a clock time off the date cell, show it on the row and the details card, and write it back when saving.
- Treat midnight `00:00` as no time, and keep day-first dates when the cell has no clock.
- Add the PDF import brief so a statement can land as timed ledger rows.

## 2026-12-04 — Time, accounts add, and toasts

- Let the date picker set a time, with masked date and time entry.
- Add and sync from the accounts page, and show a short toast after adding or deleting.
- Rename the nav labels to Transactions and Accounts, and animate the filter menus.

## 2026-12-04 — Narrower add card

- Cap the add-transaction card at 640px so it sits tighter on the page.

## 2026-12-04 — Transaction details

- Open a transaction to see its lines, then edit or delete it from the dashboard and the transactions page.
- Delete and edit write back to the sheet, the simulation ledger, or the local ledger.

## 2026-12-04 — Trend hover tip

- Hover the expense trend to see that point’s date and signed total.
- Color the line with the positive and negative fills.

## 2026-12-04 — Account balances

- Show each account balance in full rupiah, largest first, without wrapping.
- Read wallet headers such as `balance`, `saldo`, and `colour`, and parse the amount the same way as other sheet cells.
- Treat the accounts screen as part of the library layout.

## 2026-12-04 — Accounts and wallet color

- Rebuild the accounts screen from the open ledger, and give each wallet a color from the sheet.
- Share one segment bar for the monthly expense breakdown, and drop the primary button’s icon badge.

## 2026-12-04 — Mobile tab bar

- Hide the floating add button on a phone and use the tab bar’s outline plus instead.
- Raise the tab bar and drop the extra wallet menu from the transactions header.

## 2026-12-04 — Transaction sort

- Sort the transaction list by newest, oldest, amount, or category name.
- Limit the category and wallet filters to what appears in the open month, and keep dropdown labels from overflowing.

## 2026-12-04 — Iconography set

- Load product icons from one iconography set. Basic icons stay single-color and duotone icons keep their gradients.
- Remove the older loose icon copies and the unused design-inspiration images.

## 2026-12-03 — Spending slices and people count

- Give every spending slice a minimum width so a small category stays visible and the ring still closes.
- Show several people as a count, and use “people” on the add-transaction card.
- Let the first summary card span the row on a medium dashboard.

## 2026-12-03 — Expense tips and transaction titles

- Show a tip on each monthly-expense segment, and fold the tail into Others.
- Title each transaction row with the category, then the item name. Notes stay off the list.
- Document the landscape spending card and let the third summary card span the row on a medium dashboard.

## 2026-12-03 — Spending landscape

- Show a full spending ring on the transactions page, with the biggest expense and a category filter.
- Use the known category icons in the simulation ledger.
- Keep the local Vite restart script off the repo.

## 2026-12-02 — Clean working tree

- Ignore the local CodeGraph config so it does not stay untracked.
- Finish Go with a clean working tree.

## 2026-12-02 — Wallet transfers and beneficiaries

- Record a transfer as money leaving one wallet and arriving in another, using the wallet and people chosen on the card.
- Read a beneficiaries tab from the sheet, and write amounts as numbers so Sheets does not store a leading apostrophe.
- Open the library at `/library` without the login gate.
- Share one receipt id format, `fy-YYYY-MM-DD-xxxx`, for the app and Gemini.
- Keep the Pages build passing when a new sheet sets the amount format and the screens receive the beneficiary list.

## 2026-12-01 — Transfers, liquidity, and trend

- Count transfers in cashflow only when one wallet is selected. All wallets still leaves them out.
- Leave credit cards out of available liquidity, and label a card-only selection as available limit.
- Add a date picker on the add-transaction card and a new expense trend card in the design system.

## 2026-12-01 — Signed amounts and transaction rows

- Store expenses as negative amounts, including values written as `-IDR 16,549,975`, and keep spending totals positive.
- Show each transaction’s name, beneficiary, and account. A signed-out add tap goes to login.

## 2026-12-01 — Wealth chart and tab icons

- Draw the wealth chart as a smooth current line against a dashed prior period, with a hatched fill.
- Use a hamburger mark for Transactions in the mobile tab bar and give each sidebar icon its own gradient ids.
- Keep the add-transaction labels readable when the card is narrow.

## 2026-12-01 — Icon set, tab bar, and simulation ledger

- Move the library icons into one set and add a mobile tab bar with an add-transaction button.
- Open Wallets from the app shell.
- Keep simulation transactions in their own saved ledger, separate from the signed-in sheet.

## 2026-12-01 — Extra tabs and currency amounts

- Ignore spreadsheet tabs besides Transactions, Config_Categories, and Assets_Wallets instead of rejecting the file.
- Strip a leading currency code such as IDR before reading an amount.

## [0.1.2] - 2026-11-30 — Flexible date parsing from Google Sheet

- Accept human-readable date formats in the `Transactions` sheet: `30 Nov, 26`, `30 Nov 2026`, `30/11/26`, `30.11.2026`, and `30-11-26` are all normalised to `YYYY-MM-DD` on read. Rows with these formats are no longer excluded from totals.

## 2026-11-30 — Latest month and sheet amounts

- Open the dashboard and transactions on the month of the latest transaction until a month is chosen.
- Keep Indonesian sheet amounts such as 9.000.000, and bypass the browser cache when reading the ledger.
- Refresh the open ledger immediately and every 4 seconds.

## 2026-11-30 — Refresh the open ledger

- Re-read the linked sheet when the app regains focus and every 20 seconds while it stays open.

## 2026-11-29 — Auth card copyright line

- Center the version line and set it in label small type.
- Show “© 2026 Anorexus. All rights reserved.” with the version number, without the leading v.

## [0.1.1] - 2026-11-29 — Show app version on auth card

- Inject `__APP_VERSION__` from `package.json` in `vite.config.ts` and display it on `AuthCard`.

## 2026-11-29 — Default wallet seed

- Seed `Assets_Wallets` with a default `Main Cash` (`cash`) row when creating a new Freya sheet.

## 2026-11-29 — Account logos and sheet formatting

- Add account/wallet SVG logos in `public/logos/` and `resolveAccountLogo` / `accountInitials` helpers in `src/data/accountLogos.ts`.
- Read the `logo` column from `Assets_Wallets` in `walletsFromSheet`.
- Format newly created Freya sheets with `Roboto Mono` (12pt), 140px column width, and 28px row height across all tabs.

## 2026-11-29 — Wallets sync and expanded categories

- Read `Assets_Wallets` from the Freya sheet and parse wallet options into the ledger snapshot.
- Expand default income and expense categories with new icons in `Icons.tsx`.
- Freeze the header row and enable basic filtering on `Transactions` when creating a new Freya sheet.

## 2026-11-29 — Account on the sidebar

- Show the signed-in name, email, and photo in the sidebar, and offer Create ledger when no sheet is open.
- Use the split layout for create-ledger, with Try simulation beside it.
- Confirm a saved sheet still exists before opening or syncing it. A missing file is cleared and Freya searches again.
- Older category tabs without an icon column still pass the header check and use a placeholder icon.

## 2026-11-28 — Choose an existing ledger

- Show the login screen as a split layout: “Your money. Your control.”
- After sign-in, open the one Freya sheet, ask when there are several, or offer to create one.
- Mark sheets Freya creates so the next sign-in can find them. A missing saved sheet is dropped and the search runs again.

## 2026-11-28 — Wallet bar and spending tap

- Show the wallet dropdown in the dashboard and transactions bar, and label the empty choice “All wallets”.
- On a narrow screen or a touch device, a spending slice stays selected until the next tap.

## 2026-11-27 — Category icons and one account button

- Read each category’s icon and color from the sheet. The parent row owns them, and sub-category rows only add names.
- Check `Config_Categories` headers the same way as `Transactions`, including the new `icon` column.
- Show Login with Google or Sign out, not both. Simulation sign-out returns to the login card.
- Name the current site in the Google sign-in error when the window is blocked.

## 2026-11-27 — Auth card props

- Make the secondary action and sign-out optional so the create-ledger card typechecks and Pages can build.

## 2026-11-27 — Login gate

- Open on a login card: Google sign-in, or a simulation that stays in this browser.
- After sign-in, create the Freya sheet when none is linked, then enter the app.
- Replace the sidebar profile with Login with Google and Sign out.

## 2026-11-27 — Retire the mock site

- Stop publishing the library preview at `/freya/library/`. The app already uses those components.

## 2026-11-27 — Rotated site icon

- Rotate the Freya mark 45 degrees in the favicon and regenerate the raster sizes.

## 2026-11-27 — Site icons

- Add the Freya favicon, Apple touch icon, and web manifest so the installed site uses the mark on a `#0e0e10` background.

## 2026-11-27 — Library shell in the app

- Use the library sidebar, dashboard, and transactions page in the app, with the live ledger for sync, accounts, and new transactions.
- Let the account dropdown be controlled, and open the design system from the same shell.
- Load Manrope and Space Grotesk on the app, and allow JavaScript imports from the library.

## 2026-11-27 — Pages base path

- Serve the app and library from `/freya/` so the renamed GitHub Pages site can load its script and styles.

## 2026-11-27 — Card progress polish

- Soften the shared progress bar and show all three levels in the design system.
- Rename the liquidity card to Overall balance and place the period dates above the bar.
- Fade expense segments by category color. Hovering a spending slice replaces the center total, and row amounts use a compact figure.
- Drop the summary cards from the transactions page.

## 2026-11-27 — Progress bar and spending chart

- Share one progress bar on the liquidity and cashflow cards.
- Limit the spending ring to the top five categories plus Others, and sit it beside the spending trend.
- Add Numeric XXL at 40 and move Numeric XL to 32.

## 2026-11-26 — Go stays separate from deploy

- Keep Go as branch, changelog, commit, and merge. Push stays a separate command so the Pages site does not update on every Go.
- Leave local `mocks/` untracked.

## 2026-11-26 — Spending by category

- Add a spending-by-category card on the dashboard: a half ring of this month’s expenses, with rows that highlight the matching slice.
- Use checkboxes for people on the add-transaction card, and split category rows so the name expands and the control selects.

## 2026-11-26 — Calendar and add transaction

- Add a calendar on the dashboard that follows the selected month, and let the cashflow and spending trends page with that same focus.
- Replace the add-transaction dialog with a card that steps through expense, income, and transfer, including category, account, and beneficiary.
- Add a nude button and soften the pressed state on transaction rows.

## 2026-11-25 — Accounts page

- Add an Accounts page and rename Wallets to Accounts in the nav, liquidity card, and add-transaction form.
- Cap the dashboard width, keep the top bar sticky with a scroll shadow, and hide the dashboard and sidebar scrollbars.
- Lock page zoom on the library viewport.

## 2026-11-25 — Transactions page

- Add a Transactions page so “See more” on the dashboard opens the full month, grouped by day, with search.
- Always branch, commit, and merge when Go is said. Push stays out of that sequence.

## 2026-11-25

- Add an Add transaction dialog on the dashboard so a new expense, income, or transfer can be drafted without leaving the page.
- Register a close icon for that dialog.
- Split the sidebar logo into a brand control that opens the dashboard (or expands a collapsed sidebar) and a separate collapse control. Hide the collapse key while the sidebar is a drawer.
- Record the Go workflow so a later “Go” fetches, branches, writes this changelog, commits, and merges.

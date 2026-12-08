# Freya verification map

Read this index, then the feature file. Drive the main app at `http://localhost:5173/` after Doctor passes. Enter simulation once per browser profile; later features assume that gate is already open.

## Baseline preconditions

- Vite from this repo is serving `http://localhost:5173/` (`npm run dev`, `strictPort`). `127.0.0.1` does not answer.
- The Cursor browser tab was opened by this verification run.
- Do not click `Login with Google`.
- Proof files go in `.cursor/skills/verify-freya/artifacts/<feature-id>/`.

## Driving conventions

- Prefer the accessible names in each feature file.
- Hash routes: empty or `#dashboard` is the dashboard, `#transactions` is transactions, `#accounts` is accounts.
- Sidebar buttons `Dashboard`, `Transactions`, and `Accounts` are the same destinations.

## Features

- [Enter simulation](./enter-simulation.md) opens the sample ledger from the login gate and shows the dashboard.
- [Dashboard month](./dashboard.md) moves the visible month and checks the summary is still on screen.
- [Transactions](./transactions.md) opens the receipt list and the search field.
- [Accounts](./accounts.md) opens the accounts page from the sidebar.

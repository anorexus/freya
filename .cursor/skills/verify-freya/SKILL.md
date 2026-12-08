---
name: verify-freya
description: Drive the Freya web app at http://localhost:5173 the way a user does (login gate, simulation ledger, dashboard, transactions, accounts) and capture proof. Use when checking a UI change on the main app, or when asked to verify Freya.
---

# Verify Freya

Primary surface is the main web app (`src`, `npm run dev`). The component library preview on port 5176 is a second surface; do not treat it as proof of the main app. There is no CLI.

Google sign-in and sheet sync need `VITE_GOOGLE_CLIENT_ID` and a real Google account. Verification does not sign in. It enters the simulation ledger, which is the path that works with no client id.

## Launch

From the repo root, if nothing is already listening on 5173:

```powershell
npm run dev
```

Ready when the process prints `Local:   http://localhost:5173/` and `http://localhost:5173/` returns HTML. This Vite bind is IPv6 localhost only: `http://127.0.0.1:5173/` does not connect. `vite.config.ts` sets `strictPort: true`, so a second `npm run dev` fails instead of moving ports.

Record the PID you started. Teardown is `Stop-Process -Id <pid>` for that PID only.

Simulation data is `localStorage` key `freya.simulation.v1` on this origin. The personal ledger is `freya.ledger.v2`. Two browser profiles on the same origin do not share those keys; two tabs in one profile do. Do not start a second server, and do not drive a tab you did not open for this run.

## Doctor

Run this before driving. Stop if any check fails.

1. `Invoke-WebRequest http://localhost:5173 -UseBasicParsing` returns status 200 and a body that contains `id="root"`.
2. The listener on 5173 is the Vite process from Launch (or the user's already-running `npm run dev` that you confirmed is this repo). If the port is owned by something else, do not drive it.
3. Open only a Cursor browser tab you created for this run. If that tab is already past the login gate in someone else's session, do not click through it.

## Drive

Harness is the Cursor browser tools: `browser_navigate`, `browser_lock`, `browser_snapshot`, `browser_click`, `browser_fill`, `browser_take_screenshot`, then `browser_lock` unlock when finished.

Stable handles:

- Login gate: button name `Try simulation`. Do not click `Login with Google`.
- At desktop width the sidebar nav `Primary` has buttons `Dashboard`, `Transactions`, `Accounts`. Below 1024px the same names sit on the bottom tab bar. The Cursor browser often opens narrow, so use whichever of those two is in the snapshot. Library is `aria-label` `Library` and is the design-system page, not the ledger.
- Dashboard: button `Dashboard` in the top bar, headings `Overall balance` and `Net cashflow`, button `Previous month` / `Next month`. The `Summary` section exists in the DOM but the accessibility tree exposes those headings, not the section name.
- Transactions: button `Transactions` in the top bar, search field `aria-label` `Search`.
- Accounts: heading `Accounts`.

Start at `http://localhost:5173/`. Read `features/README.md`, then the feature file. One feature file is one journey.

## Evidence

Write proof under `.cursor/skills/verify-freya/artifacts/<feature-id>/`. Cleanup must not delete that directory.

Each proof includes:

- The control you used (role and accessible name) and the URL or hash after the action.
- An accessibility snapshot of the resulting view.
- A screenshot of that view.
- For a mutation, a second user-facing view of the same data (reopen the list or the other page). Entering simulation writes `freya.simulation.v1`; that is a real write, not a dry-run. Do not assert Google network calls.

A final screenshot with no record of the click that got there is not proof.

## Cleanup

Stop only the PID recorded at Launch. Leave the user's dev server running if you did not start it. Do not `Stop-Process` by image name. Do not clear `localStorage` and do not delete `artifacts/`.

## Helpers

No helper script. The commands in Launch, Doctor, and the feature files are the whole harness.

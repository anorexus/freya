# Dashboard month

Dashboard month lets a user step the visible month and keep the summary on screen.

## Sub-features

- `dash-prev` moves to the previous month.
- `dash-summary` keeps the `Summary` region after that move.

## How to get to it (user POV)

- After simulation (or a signed-in ledger), the app opens on the dashboard.
- Choose `Dashboard` in the sidebar named `Primary`.

## Driving it with the Cursor browser

Preconditions:

- The dashboard is visible: button `Dashboard` and heading `Net cashflow`.
- If the login gate is showing, run [Enter simulation](./enter-simulation.md) first and then return here. Do not skip the gate by writing `localStorage` from the console.

- **Note the month label.** Run `browser_snapshot`. Record the month text in the top bar.
- **Previous month.** Choose `Previous month`. Run `browser_click` on the button named `Previous month`. The month text changes and heading `Net cashflow` is still present.
- **Proof.** Save the before and after snapshots under `.cursor/skills/verify-freya/artifacts/dashboard/`.

## Gotchas

- `Next month` is disabled when the offset is the current month. Use `Previous month` for the proof.
- The library preview on port 5176 uses the same card components with sample rows. A screenshot from 5176 does not prove this feature.

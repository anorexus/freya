# Enter simulation

Enter simulation lets a signed-out user open the sample ledger and land on the dashboard without Google.

## Sub-features

- `sim-open` leaves the login gate via `Try simulation`.
- `sim-dashboard` shows the dashboard for that ledger.

## How to get to it (user POV)

- Load `http://localhost:5173/` while signed out and choose `Try simulation`.

## Driving it with the Cursor browser

Preconditions:

- Doctor passed for `http://localhost:5173/`.
- The tab shows the login gate, including a button named `Try simulation`.
- This tab is not already inside someone else's ledger session.

- **Open the gate.** Go to `http://localhost:5173/`. Run `browser_navigate` to that URL, then `browser_snapshot`. The snapshot includes a button named `Try simulation` and a button named `Login with Google`.
- **Enter simulation.** Choose `Try simulation`. Run `browser_click` on the button named `Try simulation`. The login gate is gone. The snapshot includes a button named `Dashboard`, the month label, and a heading `Net cashflow`.
- **Proof.** Run `browser_snapshot` and `browser_take_screenshot`. Save the snapshot text and a note of the click under `.cursor/skills/verify-freya/artifacts/enter-simulation/`. The snapshot names `Dashboard` and `Net cashflow`.

## Gotchas

- `Login with Google` starts OAuth. That is not this journey. If the button is disabled because the gate is `opening`, wait; do not click it.
- A profile that already chose simulation skips the gate and opens the dashboard directly. Record that entry in the proof and do not claim the button click happened.
- Entering simulation writes `localStorage` key `freya.simulation.v1` in this browser profile.

# Accounts

Accounts lets a user open the accounts page from the sidebar.

## Sub-features

- `acct-open` shows the accounts heading.

## How to get to it (user POV)

- Choose `Accounts` in the sidebar named `Primary`.
- Open `http://localhost:5173/#accounts`.

## Driving it with the Cursor browser

Preconditions:

- Simulation or a signed-in ledger is already open. If the login gate is showing, run [Enter simulation](./enter-simulation.md) first.

- **Sidebar.** Choose `Accounts`. Run `browser_click` on the button named `Accounts` inside nav `Primary`. The snapshot includes a heading `Accounts` and the URL hash is `#accounts`.
- **Proof.** Save the snapshot and a screenshot under `.cursor/skills/verify-freya/artifacts/accounts/`.

## Gotchas

- Sidebar label `Accounts` is the product page. Do not prove it from the design-system wallet specimens on `Library`.

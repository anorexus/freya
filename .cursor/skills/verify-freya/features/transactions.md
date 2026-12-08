# Transactions

Transactions lets a user open the receipt list and type in search.

## Sub-features

- `tx-open` shows the transactions page.
- `tx-search` focuses the search field.

## How to get to it (user POV)

- Choose `Transactions` in the sidebar named `Primary`.
- Open `http://localhost:5173/#transactions`.

## Driving it with the Cursor browser

Preconditions:

- Simulation or a signed-in ledger is already open. If the login gate is showing, run [Enter simulation](./enter-simulation.md) first.

- **Sidebar.** Choose `Transactions`. Run `browser_click` on the button named `Transactions` inside nav `Primary`. The top bar button reads `Transactions` and the URL hash is `#transactions`.
- **Search.** Run `browser_snapshot` and confirm a control named `Search`.
- **Proof.** Save the snapshot and a screenshot under `.cursor/skills/verify-freya/artifacts/transactions/`.

## Gotchas

- The design-system page (`Library` in the sidebar, or `/library`) is not the transactions list.
- Hash `#transactions` on the library preview (port 5176) is a different app shell.

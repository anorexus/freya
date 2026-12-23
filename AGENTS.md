# Freya

Freya is Armas's personal financial ledger and month view: React 19 + Vite 6 + TypeScript, deployed to GitHub Pages. The month is the unit of reading. Full product scope in `PRODUCT.md`; design spec in `DESIGN.md`; data model in `project_specification.md` and `product_development_plan.md`. Do not treat Freya as a product for other people.

The Google Sheet schema is a contract: never rename headers or delete columns. Add tabs or columns only when a brief in `docs/` specifies them and Armas asked for that change. Current plan and budget formats: `docs/gemini-recurring-payments.md` and `docs/gemini-budget-months.md`.

## Environment

- `git` is not on PATH. Call `C:\Program Files\Git\cmd\git.exe`.
- PowerShell does not accept `&&`. Run commands separately.
- Main app: `src`, `npm run dev`, http://localhost:5173/ (IPv6 localhost only). Component library preview: port 5176.

## Ponytail — lazy senior dev mode

The best code is the code never written. Take the first option that fully works:

1. Skip features, options, and flexibility nobody asked for; name them in one line.
2. Use helpers, components, and patterns already in this codebase the way surrounding code does. A house component beats a native widget.
3. Use installed dependencies. Never add one for a few lines.
4. Otherwise the minimum code that works. Deletion beats addition. Keep the codebase's existing layers, interfaces, and conventions.

Be lazy about the solution, never about the change itself: finish every part the task needs, including callers, tests, and fixtures the change breaks. No abstraction, wrapper, option, config, or "for later" code nobody asked for. Comment only the why the code cannot show. Bug fix: grep every caller first, fix the root cause once. New non-trivial logic (branches, loops, parsers, money, security) leaves one small test or an assert-based self-check; trivial changes need none. A shortcut with a known limit gets a comment: `shortcut: <limit>, <when to revisit>`.

Never cut: validation at trust boundaries, error handling that prevents data loss, security, accessibility, anything the user asked for.

End your reply with one or two lines: what you skipped or did not check, and any risk the user must know.

## Design system

New or changed product UI uses `library/src/components` and `library/src/tokens.css` only:

- Compose from existing components (`Button`, sidebar, cards, `Notification`). If a piece does not exist, add it under `library/src/components` styled only with tokens (`--typography-*`, `--background-*`, `--liq-*`, `--type-*`, `--outline-*`). No raw hex, one-off fonts, or old `fy-btn` styles.
- Apply on the main app (`src`, :5173), not only the library preview. The dashboard and transactions page must show the result.
- Icons come from `library/src/assets/iconography/index.js` (named raw SVGs). Do not copy icons under `library/src/assets/icon`. Wallet marks stay in `library/src/assets/wallets`.
- Motion blur while a transition moves uses the `--transition-blur-center` / `--transition-blur-side` tokens; no blur at rest; skip when `prefers-reduced-motion: reduce`.

## Transaction ids

`transaction_id` is the receipt key; every line of one purchase shares one id. Both sides of an internal transfer share one id too, and the same `item_name`, such as `Transfer: Jago to BCA`. New ids are `fy-YYYY-MM-DD-xxxx`, where `xxxx` is four characters from `23456789abcdefghjkmnpqrstuvwxyz` (no `0`, `1`, `i`, `l`, `o`), lowercase, no spaces. Keep existing ids, including `seed-…`.

## Git Go

When the user says **Go** (or clearly starts with it), run the git sequence to the end without a second confirmation: digest → fetch → branch → changelog → commit → merge. Never push on Go; deploy (push) only when the user says push. Load the `freya-git` skill for the full sequence, versioning, and deploy steps.

## Obsidian log

Vault: `C:\Users\armas\My Drive\Armas Obsidian Vault\10 Projects\Freya`. Write it only in the same turn as a git change from this conversation (Go or push): one dated section at the top of `history.md`, short bullets of what and why, `updated` set to today. A push that only publishes an already logged Go gets no second section. Touch `decisions.md` / `open-questions.md` only when that change settles something. No secrets, tokens, or sheet data. The repo is the source of truth.

## CodeGraph

When a task needs how Freya works — where a feature lives, what calls what — query the `codegraph` MCP server before Grep, Glob, or Read. If `codegraph` is missing from the tool list, say so and fall back to search. Do not invent graph results.

## Skills

Project skills in `.opencode/skills/`: `freya-git` (git jobs and deploy), `verify-freya` (drive the app and capture proof), `ledger-import` (parse bank/wallet statement PDFs into the Freya Ledger sheet). Load the matching skill before running those workflows.
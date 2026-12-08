# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Armas is the only user. They open Freya to log their own income and expenses and read that month back as cashflow.

## Product Purpose

Freya is Armas's personal ledger and month view. Success is logging a transaction and seeing the month's income, expense, and net without treating the app as a product for other people.

## Positioning

A private working ledger for one person, built to be operated daily, not a shared finance product.

## Operating Context

Used locally in the browser (`npm run dev`, `http://localhost:5173/`) and on the published site. The month is the unit of reading. The component library in `library/src` is the UI the app actually renders.

## Capabilities and Constraints

Current app behavior includes a dashboard, a transaction list, accounts, a signed-out simulation ledger, and an optional Google Sheet ledger. Armas did not mark the simulation or the sheet as constraints that later work must keep.

Binding constraint: later design work stays on the existing design tokens and components in `library/src`.

Open: whether the Google Sheet path and the signed-out simulation remain part of the product.

## Evidence on Hand

The running app and `README.md` describe the current flows. There are no testimonials, customer lists, or pricing. Do not invent any.

## Product Principles

- One user, one ledger: design for Armas logging and reading their own month.
- The month view is the point of the product, not a marketing surface.
- New UI is built from the existing token and component library.
- Do not add claims about other users, customers, or a public product story.

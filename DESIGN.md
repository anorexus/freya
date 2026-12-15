---
version: alpha
name: Freya
description: "A dark, quiet, high-contrast personal ledger system for one user to log daily income and expenses and read the month back as cashflow. Deep neutral-black grounds (#000000 to #18181A), crisp hairline outlines, Manrope for UI copy and Space Grotesk for every figure, with green (#4CAF50), amber (#FBC02D), and pink (#E91E63) reserved strictly for financial status and thresholds."
colors:
  background-primary: "#18181A"
  background-secondary: "#131315"
  background-tertiary: "#020203"
  background-quaternary: "#000000"
  outline-low: "rgba(255, 255, 255, 0.08)"
  outline-medium: "rgba(255, 255, 255, 0.24)"
  outline-high: "rgba(255, 255, 255, 0.48)"
  typography-title: "#E8E8E8"
  typography-body: "#8C8C8D"
  typography-tertiary: "#5D5D5F"
  typography-inverted: "#020203"
  typography-positive: "#4CAF50"
  typography-warning: "#FBC02D"
  typography-negative: "#E91E63"
  fill-primary: "#E8E8E8"
  fill-secondary: "#BABABA"
  fill-tertiary: "#8C8C8D"
  fill-quaternary: "#5D5D5F"
  fill-quinary: "#2F2F31"
  fill-positive: "#4CAF50"
  fill-warning: "#FBC02D"
  fill-negative: "#E91E63"
  pill-positive: "rgba(76, 175, 80, 0.24)"
  pill-warning: "rgba(251, 192, 45, 0.24)"
  pill-negative: "rgba(233, 30, 99, 0.24)"
  accent: "#009688"
  accent-soft: "rgba(0, 150, 136, 0.24)"
  notice: "#FF9800"
  frame: "#2F2F31"
typography:
  display-l:
    fontFamily: Manrope
    fontSize: 60px
    fontWeight: 600
    lineHeight: 68px
    letterSpacing: 0px
  heading-h1:
    fontFamily: Manrope
    fontSize: 40px
    fontWeight: 600
    lineHeight: 48px
    letterSpacing: 0px
  heading-h2:
    fontFamily: Manrope
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: 0px
  title-l:
    fontFamily: Manrope
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-m:
    fontFamily: Manrope
    fontSize: 16px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: 0px
  body-m:
    fontFamily: Manrope
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-s:
    fontFamily: Manrope
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-xs:
    fontFamily: Manrope
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-l:
    fontFamily: Manrope
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-s:
    fontFamily: Manrope
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0px
  caption-l:
    fontFamily: Manrope
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
  numeric-xxl:
    fontFamily: "Space Grotesk"
    fontSize: 40px
    fontWeight: 300
    lineHeight: 51px
    letterSpacing: 0px
  numeric-xl:
    fontFamily: "Space Grotesk"
    fontSize: 32px
    fontWeight: 300
    lineHeight: 40px
    letterSpacing: 0px
  numeric-l:
    fontFamily: "Space Grotesk"
    fontSize: 20px
    fontWeight: 300
    lineHeight: 26px
    letterSpacing: 0px
  numeric-m:
    fontFamily: "Space Grotesk"
    fontSize: 16px
    fontWeight: 300
    lineHeight: 21px
    letterSpacing: 0px
  numeric-s:
    fontFamily: "Space Grotesk"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  numeric-xs:
    fontFamily: "Space Grotesk"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
rounded:
  sm: 8px
  control: 10px
  card: 14px
  shell: 20px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  base: 16px
  lg: 20px
  xl: 24px
  xxl: 32px
  xxxl: 40px
  sidebar: 232px
components:
  card:
    backgroundColor: "{colors.background-tertiary}"
    textColor: "{colors.typography-title}"
    borderColor: "{colors.outline-low}"
    rounded: "{rounded.card}"
  panel:
    backgroundColor: "{colors.background-primary}"
    textColor: "{colors.typography-title}"
  button-primary:
    backgroundColor: "{colors.fill-primary}"
    textColor: "{colors.typography-inverted}"
    typography: "{typography.label-l}"
    rounded: "{rounded.pill}"
  button-secondary:
    backgroundColor: "{colors.background-primary}"
    textColor: "{colors.typography-title}"
    borderColor: "{colors.outline-low}"
    typography: "{typography.label-l}"
    rounded: "{rounded.pill}"
  pill-positive:
    backgroundColor: "{colors.pill-positive}"
    textColor: "{colors.typography-positive}"
    typography: "{typography.label-s}"
    rounded: "{rounded.pill}"
  pill-warning:
    backgroundColor: "{colors.pill-warning}"
    textColor: "{colors.typography-warning}"
    typography: "{typography.label-s}"
    rounded: "{rounded.pill}"
  pill-negative:
    backgroundColor: "{colors.pill-negative}"
    textColor: "{colors.typography-negative}"
    typography: "{typography.label-s}"
    rounded: "{rounded.pill}"
---

# Freya

## Overview

Freya is a private, daily-use personal ledger built around the month view. The interface is dark, quiet, and dense with real numbers: near-black grounds (`#000000` to `#18181A`), subtle white-alpha hairlines (`outline-low`), and zero decorative clutter so that cashflow, balances, and transactions read at a glance.

1. **Dark layered neutral grounds.** Everything sits on a four-step neutral-black scale (`background-quaternary` `#000000` at the deepest level, `background-tertiary` `#020203` for cards, `background-secondary` `#131315` for footers, and `background-primary` `#18181A` for elevated panels). There are no light-mode pages or marketing gradients.
2. **Two-font split: Manrope + Space Grotesk.** All UI labels, headings, and body copy use `Manrope`. Every monetary figure, date count, percentage, and odometer digit uses `Space Grotesk` (light weight `300` at large sizes, medium `500` at small sizes).
3. **Status-only color.** Color is never used for decoration. Green (`#4CAF50`) marks positive cashflow/income, amber (`#FBC02D`) marks warnings/thresholds, and pink (`#E91E63`) marks negative cashflow/expenses. Teal (`#009688`) serves as the quiet interactive accent.
4. **Motion-blurred numeric transitions.** Key figures animate smoothly with `Odometer` using `--duration: 0.2s` and subtle directional blur (`--transition-blur-center`, `--transition-blur-side`) while moving, crisp at rest.

## Colors

- `background-quaternary` (`#000000`) — deepest canvas ground behind the app shell.
- `background-tertiary` (`#020203`) — primary card surface (`--liq-card`).
- `background-secondary` (`#131315`) — footer and secondary container surface (`--liq-footer`).
- `background-primary` (`#18181A`) — elevated panel surface (`--liq-panel`).
- `outline-low` (`rgba(255, 255, 255, 0.08)`) — default 1px hairline border for cards, dividers, and inputs.
- `outline-medium` (`rgba(255, 255, 255, 0.24)`) — hovered or emphasized borders.
- `outline-high` (`rgba(255, 255, 255, 0.48)`) — active focus rings and high-contrast edges.
- `typography-title` (`#E8E8E8`) — primary text, headings, and active figures.
- `typography-body` (`#8C8C8D`) — secondary labels, descriptions, and metadata.
- `typography-tertiary` (`#5D5D5F`) — muted hints, disabled text, and inactive axis labels.
- `typography-inverted` (`#020203`) — text on light `fill-primary` buttons.
- `typography-positive` / `fill-positive` (`#4CAF50`) — income, positive net cashflow, and healthy states.
- `typography-warning` / `fill-warning` (`#FBC02D`) — budget thresholds and caution states.
- `typography-negative` / `fill-negative` (`#E91E63`) — expenses, overspending, and negative net cashflow.
- `pill-positive` / `pill-warning` / `pill-negative` — 24% opacity tinted backgrounds for status pills.
- `accent` (`#009688`) — interactive accent; `accent-soft` (`rgba(0, 150, 136, 0.24)`) for soft highlights.

## Typography

Two font families: `Manrope` for all interface text (`--font-family-sans`) and `Space Grotesk` for all numeric values (`--font-family-numeric`).

- **UI & Headings (`Manrope`)**:
  - `display-l` (60px / 68px, weight 600) and `heading-h1`–`heading-h4` (40px down to 24px, weight 600) for major page/section titles.
  - `title-l` (20px / 28px, weight 600) and `title-m` (16px / 24px, weight 500) for card headers.
  - `body-m` (16px), `body-s` (14px), and `body-xs` (13px) at weight 400 for general copy and list rows.
  - `label-l` (14px) down to `label-xs` (11px) at weight 600 for buttons, pills, and tags.
  - `caption-l` (12px) down to `caption-s` (10px) at weight 500 for timestamps and axis ticks.
- **Numbers (`Space Grotesk`)**:
  - `numeric-xxl` (40px / 51px, weight 300) and `numeric-xl` (32px / 40px, weight 300) for hero balances and monthly totals.
  - `numeric-l` (20px, weight 300) and `numeric-m` (16px, weight 300) for card sub-totals.
  - `numeric-s` (14px, weight 500) and `numeric-xs` (12px, weight 500) for transaction row amounts and compact badges.

## Layout & Spacing

- **Shell**: `lib-shell` centers the app with `8px` gaps between the `Sidebar` and the main content area, constrained to `max-width: 100%` and `height: 100%` with hidden scrollbars.
- **Spacing scale**: `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`, `40px`.
- **Responsive**: Below `1024px`, `lib-shell` expands to `width: 100%` and stacks/adapts cards cleanly.

## Elevation & Depth

Surfaces rely on tonal steps and `1px` hairline borders (`outline-low`) rather than heavy drop shadows. Subtle depth tokens exist for floating elements:
- `--liq-shadow-low`: `0 2px 2px rgba(0, 0, 0, 0.12)`
- `--liq-shadow-medium`: `0 2px 4px rgba(0, 0, 0, 0.32)`
- `--liq-shadow-high`: `0 4px 12px rgba(0, 0, 0, 0.32)`
- `--liq-glow-top-low`: `inset 0 1px 2px rgba(255, 255, 255, 0.04)`

## Shapes

- **Radii**: `8px` (`sm`), `10px` (`control`), `14px` (`card`), `20px` (`shell`), `999px` (`pill`).
- **Progress bars**: Use directional gradients (`--gradient-positive`, `--gradient-warning`, `--gradient-negative`) inside rounded pill tracks.

## Components

All active UI components live in `library/src/`:
- **Navigation**: `Sidebar` (`232px` width) for switching between Dashboard, Transactions, Accounts, and Analytics.
- **Core Controls**: `Button`, `Pill`, `CopyAmount`, `Odometer`, `ProgressBar`, `SegmentBar`, `StepTrack`, `Notification`.
- **Ledger & Month Cards**: `CashflowCard` / `CashflowCardV2`, `LiquidityCard` / `LiquidityCardV2`, `ExpenseCard`, `SpendingCard` / `SpendingCardLandscape`, `FinancialHealthCard`, `TrendCard` (V1–V4), `WealthDistribution`.
- **Transactions & Input**: `TransactionListCard`, `TransactionDetails`, `AddTransactionCard` / `AddTransactionCardV2`, `CalendarCard`, `DatePickerCard`, `AuthCard`.

# Freya plan frequency

How a plan’s frequency is stored on the active **Freya Ledger**. Ignore backup copies. Do not edit `Dashboard`. Do not change the app. Spendable cash itself is `docs/gemini-spendable-ledger.md`.

The amount cell is always one period. Do not multiply a daily amount into a month before writing it. A daily food budget of 50,000 stays `50000`.

Frequency is `daily`, `weekly`, `monthly`, or `annually`. A blank frequency means `monthly`.

## Schedule cell

`every` is the schedule from the plan card. It is not a second amount.

| Frequency | `every` | Example |
| --- | --- | --- |
| `daily` | blank | |
| `weekly` | weekday, lowercase | `thursday` |
| `monthly` | day of the month, `1`–`31` | `26` |
| `annually` | month and day, `MM-DD` | `11-26` |

Weekdays are `monday`, `tuesday`, `wednesday`, `thursday`, `friday`, `saturday`, `sunday`.

A budget or allowance limit for the payday month:

- Daily: amount × days in the payday month.
- Weekly: amount × days / 7.
- Monthly: the amount.
- Annually: amount / 12.

Free to spend holds back what is left of that limit. Daily and weekly ones hold at most the days left before payday.

A recurring payment holds back what is still unpaid before payday:

- Daily: amount × unpaid days left.
- Weekly: amount × unpaid `every` weekdays left.
- Monthly: amount × unpaid due dates in the payday month. That can be none or two when the salary date moves.
- Annually: the full amount in the payday month that contains the `every` date, and 0 in others. `11-26` is held in the December payday month, which starts 25 Nov.

## Where it is written

Do not rename existing headers. Add a column only when it is missing, in the order below.

Category budgets live on `Budgets` and `BudgetMonths`: see `docs/gemini-budget-months.md`. `Config_Categories` holds no budget.

`Beneficiaries` (the existing tab whose name contains `beneficiar`). Do not add an Allowances tab. Leave `Self` blank.

- `monthly_allowance` — amount for one period
- `allowance_frequency`
- `allowance_every`

`Recurring`:

`name`, `amount`, `frequency`, `every`, `category_l1`, `paid_month`, `transaction_id`

- `every` is required for weekly, monthly, and annually.
- `category_l1` is an `EXPENSE` parent.

`Plans` have no frequency and no `every`. One-time date is `date` as `YYYY-MM-DD`.

## Do not

- Do not write `Rp` or thousand separators.
- Do not store a full date such as `2026-11-26` in `every`.
- Do not put the same obligation on a category budget and on `Recurring`.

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

Spendable cash sizes the payday month from the frequency:

- Daily: amount × days in the payday month.
- Weekly: amount × days / 7.
- Monthly: the amount.
- Annually, budget or allowance: amount / 12.
- Annually, recurring: the full amount in the month of `every`, and 0 in other months. `11-26` is due in November.

Weekday and day of month stay on the sheet so the card can show them again. They do not change the reserved amount.

## Where it is written

Do not rename existing headers. Add a column only when it is missing, in the order below.

`Config_Categories`, parent row only (`category_l2` blank), `EXPENSE` only:

- `monthly_budget` — amount for one period
- `budget_frequency`
- `budget_every`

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

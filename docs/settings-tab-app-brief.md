# Settings tab

User settings live in the ledger, so they survive a new device or cleared browser data.

## Tab `Settings`

Headers `key`, `value`. One row per key. Values are text. Freya creates the tab on the first write; no other tab or column changes.

| key | value |
| --- | --- |
| `include_savings` | `1` or `0` |
| `projected_income` | rupiah per month, empty for the median |
| `projected_extras` | JSON list of `{name, month, amount}` |
| `projected_expenses` | `planned`, `6` or `12` |
| `month_start_day` | `1` to `28`, default `25`; changed on the Settings page |
| `month_mode` | `custom` for a fixed start date (no holiday moves or overrides), else `payday`; a `month_start_day` of `1` is the calendar month |
| `payday_overrides` | JSON of month to day, such as `{"2026-12":22}`; wins over the day-off rule |
| `holiday_moving` | `1` or `0`, default `1`; `0` keeps payday on its date, weekends included |

## Rules

- The device copy (`localStorage`) is a cache. On each sync the sheet wins.
- A change not yet written to the sheet wins over the sheet, and is written on the next sync.
- A setting the sheet does not have yet is copied up from the device.
- The simulation never writes settings to the sheet.

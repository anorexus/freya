import type { StoredRow } from "./types";

/**
 * Day-1 sheet contract from the product plan.
 * Users may edit cells and add other tabs. Freya requires these three; it also keeps Plans, Recurring, Payments, Budgets and BudgetMonths. They may not rename these headers. `budget_frequency` and `budget_every` may follow `monthly_budget`.
 * wallet_id and beneficiary are reserved now and used in later milestones.
 */
export const TRANSACTION_HEADERS = [
  "transaction_id",
  "date",
  "type",
  "amount",
  "category_l1",
  "category_l2",
  "item_name",
  "notes",
  "wallet_id",
  "beneficiary",
] as const satisfies ReadonlyArray<keyof StoredRow>;

export const CATEGORY_HEADERS = ["type", "category_l1", "category_l2", "icon", "color", "monthly_budget", "budget_frequency", "budget_every"] as const;

export const WALLET_HEADERS = [
  "asset_id",
  "name",
  "asset_class",
  "current_value",
  "last_updated",
  "notes",
  "color",
] as const;

export const SHEET_TABS = ["Transactions", "Config_Categories", "Assets_Wallets"] as const;

export type SchemaCheck = {
  ok: boolean;
  message: string | null;
};

export function validateSheet(input: { tabs: Array<string>; headers: Array<string>; categoryHeaders: Array<string> }): SchemaCheck {
  const missingTabs = SHEET_TABS.filter((tab) => !input.tabs.includes(tab));

  if (missingTabs.length > 0) {
    return {
      ok: false,
      message: `Your Google Sheet is missing the ${missingTabs[0]} tab. Add it back to add new rows.`,
    };
  }

  const transactions = headerCheck(input.headers, TRANSACTION_HEADERS, "Transactions");
  if (transactions) {return transactions;}

  const categories = headerCheck(input.categoryHeaders, categoryHeadersExpected(input.categoryHeaders), "Config_Categories");
  if (categories) {return categories;}

  return { ok: true, message: null };
}

/** Older sheets omit `icon`, `budget_frequency`, or `budget_every`. Those rows still pass. */
function categoryHeadersExpected(actual: Array<string>): ReadonlyArray<string> {
  const optional: ReadonlyArray<string> = ["icon", "budget_frequency", "budget_every"];
  const required = CATEGORY_HEADERS.filter((header) => !optional.includes(header) || actual.includes(header));
  const ordered = CATEGORY_HEADERS.filter((header) => required.includes(header));
  return ordered;
}

function headerCheck(actual: Array<string>, expected: ReadonlyArray<string>, tab: string): SchemaCheck | null {
  if (actual.length === expected.length && actual.every((header, index) => header === expected[index])) {return null;}
  const missing = expected.filter((header) => !actual.includes(header));
  const detail = missing.length > 0 ? `${tab} is missing ${missing[0]}.` : `${tab} headers are out of order or renamed.`;
  return {
    ok: false,
    message: `Some column headers in your Google Sheet changed. ${detail} Change them back to add new rows. You can still view your data.`,
  };
}

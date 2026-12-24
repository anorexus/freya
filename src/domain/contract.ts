import type { StoredRow } from "./types";

/**
 * Day-1 sheet contract from the product plan.
 * Users may edit cells and add other tabs. Freya requires these three; it also keeps Plans, Recurring, Payments, Budgets and BudgetMonths. They may not rename these headers.
 * wallet_id and beneficiary are reserved now and used in later milestones.
 */
export const BASE_TRANSACTION_HEADERS = [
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

/** Optional per-item price breakdown. Sheets without these columns still pass. */
export const BREAKDOWN_HEADERS = ["quantity", "unit_price", "discount"] as const;

export const TRANSACTION_HEADERS = [...BASE_TRANSACTION_HEADERS, ...BREAKDOWN_HEADERS] as const satisfies ReadonlyArray<keyof StoredRow>;

export const CATEGORY_HEADERS = ["type", "category_l1", "category_l2", "icon", "color"] as const;

/** Budgets moved to the Budgets tab. Older sheets may still carry these; Freya ignores them. */
const LEGACY_CATEGORY_HEADERS: ReadonlyArray<string> = ["monthly_budget", "budget_frequency", "budget_every"];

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

  const transactions = headerCheck(input.headers, input.headers.length > BASE_TRANSACTION_HEADERS.length ? TRANSACTION_HEADERS : BASE_TRANSACTION_HEADERS, "Transactions");
  if (transactions) {return transactions;}

  const categoryHeaders = input.categoryHeaders.filter((header) => !LEGACY_CATEGORY_HEADERS.includes(header));
  const categories = headerCheck(categoryHeaders, categoryHeadersExpected(categoryHeaders), "Config_Categories");
  if (categories) {return categories;}

  return { ok: true, message: null };
}

/** Older sheets omit `icon`. Those rows still pass. */
function categoryHeadersExpected(actual: Array<string>): ReadonlyArray<string> {
  return CATEGORY_HEADERS.filter((header) => header !== "icon" || actual.includes(header));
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

const passes = (headers: ReadonlyArray<string>) => validateSheet({ tabs: [...SHEET_TABS], headers: [...headers], categoryHeaders: [...CATEGORY_HEADERS] }).ok;
if (!passes(BASE_TRANSACTION_HEADERS) || !passes(TRANSACTION_HEADERS) || passes(TRANSACTION_HEADERS.slice(0, 11))) {
  throw new Error("transaction headers: with or without the price breakdown");
}

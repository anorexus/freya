import type { StoredRow } from "./types";

/**
 * Day-1 sheet contract from the product plan.
 * Users may edit cells and add other tabs. Freya ignores tabs besides these three. They may not rename these headers or add or delete columns.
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

export const CATEGORY_HEADERS = ["type", "category_l1", "category_l2", "icon", "color", "monthly_budget"] as const;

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
      message: `The sheet is missing the ${missingTabs[0]} tab. Restore the Freya template to log new rows.`,
    };
  }

  const transactions = headerCheck(input.headers, TRANSACTION_HEADERS, "Transactions");
  if (transactions) {return transactions;}

  const categories = headerCheck(input.categoryHeaders, categoryHeadersExpected(input.categoryHeaders), "Config_Categories");
  if (categories) {return categories;}

  return { ok: true, message: null };
}

/** Older sheets omit `icon`. Those rows use the placeholder icon when read. */
function categoryHeadersExpected(actual: Array<string>): ReadonlyArray<string> {
  if (actual.includes("icon")) {return CATEGORY_HEADERS;}
  return CATEGORY_HEADERS.filter((header) => header !== "icon");
}

function headerCheck(actual: Array<string>, expected: ReadonlyArray<string>, tab: string): SchemaCheck | null {
  if (actual.length === expected.length && actual.every((header, index) => header === expected[index])) {return null;}
  const missing = expected.filter((header) => !actual.includes(header));
  const detail = missing.length > 0 ? `${tab} is missing ${missing[0]}.` : `${tab} headers are out of order or renamed.`;
  return {
    ok: false,
    message: `Sheet headers no longer match Freya. ${detail} Restore the template headers to log new rows. Reading still works.`,
  };
}

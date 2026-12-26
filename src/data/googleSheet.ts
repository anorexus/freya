import { CATEGORIES, type CategoryOption } from "./categories";
import { renamedCells, renameType, type CategoryDraft } from "./categoryEdits";
import { BASE_TRANSACTION_HEADERS, BREAKDOWN_HEADERS, CATEGORY_HEADERS, SHEET_TABS, TRANSACTION_HEADERS, WALLET_HEADERS } from "../domain/contract";
import { newPlanId, newTransactionId, parseLedgerStamp, storedAmount } from "../domain/money";
import type { NewTransaction, StoredRow } from "../domain/types";
import { applySheetSettings, markSettingsSynced,monthStartDay, unsyncedSettings } from "./localLedger";
import { BUDGET_HEADERS, BUDGET_MONTH_HEADERS, budgetMonthsFromSheet, budgetsFromSheet, monthKey, newBudgetId, planBudgetMigration, upsertBudgetMonth, type BudgetMonthRecord } from "./budgets";
import { PAYMENT_HEADERS, PLAN_HEADERS, RECURRING_HEADERS, paymentDraft, paymentValues, paymentsFromSheet, planMigration, planValues, samePayment, upsertPayment, type PaymentRecord, type PlanRecord, type PlanTab } from "./plans";

const SHEET_KEY = "freya.sheet.v1";
const LEDGER_MARK = { freya: "ledger", schema: "v1" };
const SETTINGS_HEADERS = ["key", "value"] as const;

export type SheetLink = {
  id: string;
  title: string;
};

export type LedgerCandidate = {
  id: string;
  title: string;
  modifiedTime: string;
};

export type SheetGrid = {
  title: string;
  tabs: Array<string>;
  headers: Array<string>;
  dataRows: Array<string>[];
  /** Sheet row of each dataRows entry. Blank rows stay in the sheet and are skipped here. */
  dataRowNumbers: Array<number>;
  categoryHeaders: Array<string>;
  categoryRows: Array<string>[];
  walletHeaders: Array<string>;
  walletRows: Array<string>[];
  beneficiaryHeaders: Array<string>;
  beneficiaryRows: Array<string>[];
  planHeaders: Array<string>;
  planRows: Array<string>[];
  recurringHeaders: Array<string>;
  recurringRows: Array<string>[];
  paymentHeaders: Array<string>;
  paymentRows: Array<string>[];
  budgetHeaders: Array<string>;
  budgetRows: Array<string>[];
  budgetMonthHeaders: Array<string>;
  budgetMonthRows: Array<string>[];
  /** The whole `Settings` tab, header row first. */
  settingsGrid: Array<string>[];
  /** The whole `Transaction_Lines` tab, header row first. Read only. */
  lineGrid: Array<string>[];
  /** The whole investment tabs, header row first. Read only. */
  investmentGrid: Array<string>[];
  tradeGrid: Array<string>[];
  priceGrid: Array<string>[];
};

export function readSheetLink(): SheetLink | null {
  try {
    const raw = localStorage.getItem(SHEET_KEY);
    if (!raw) {return null;}
    const link = JSON.parse(raw) as SheetLink;
    return link.id ? link : null;
  } catch {
    return null;
  }
}

export function writeSheetLink(link: SheetLink) {
  localStorage.setItem(SHEET_KEY, JSON.stringify(link));
}

export function clearSheetLink() {
  localStorage.removeItem(SHEET_KEY);
}

export function sheetUrl(id: string): string {
  return `https://docs.google.com/spreadsheets/d/${id}`;
}

export function transactionRows(input: NewTransaction, transactionId: string = input.transactionId ?? newTransactionId(input.date)): Array<StoredRow> {
  return input.lines.map((line) => ({
    transaction_id: transactionId,
    date: input.date,
    type: input.type,
    amount: storedAmount(input.type, line.amount, line.signed),
    category_l1: line.categoryL1,
    category_l2: line.categoryL2 ?? "",
    item_name: line.itemName,
    notes: input.notes,
    wallet_id: input.walletId,
    beneficiary: line.beneficiary ?? input.beneficiary,
    quantity: line.quantity ?? "",
    unit_price: line.unitPrice ?? "",
    discount: line.discount ?? "",
  }));
}

export async function createFreyaSheet(accessToken: string): Promise<SheetLink> {
  const created = await googleJson<{ id: string }>(accessToken, "https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    body: JSON.stringify({
      name: "Freya Ledger",
      mimeType: "application/vnd.google-apps.spreadsheet",
      appProperties: LEDGER_MARK,
    }),
  });

  try {
    const meta = await googleJson<{ sheets?: Array<{ properties?: { sheetId?: number; title?: string } }> }>(
      accessToken,
      `https://sheets.googleapis.com/v4/spreadsheets/${created.id}?fields=sheets.properties`,
    );
    const firstSheetId = meta.sheets?.[0]?.properties?.sheetId ?? 0;
    const setup = await googleJson<{ replies?: Array<{ addSheet?: { properties?: { sheetId?: number } } }> }>(
      accessToken,
      `https://sheets.googleapis.com/v4/spreadsheets/${created.id}:batchUpdate`,
      {
        method: "POST",
        body: JSON.stringify({
          requests: [
            {
              updateSheetProperties: {
                properties: {
                  sheetId: firstSheetId,
                  title: SHEET_TABS[0],
                  gridProperties: { frozenRowCount: 1 },
                },
                fields: "title,gridProperties.frozenRowCount",
              },
            },
            {
              setBasicFilter: {
                filter: {
                  range: {
                    sheetId: firstSheetId,
                    startRowIndex: 0,
                    startColumnIndex: 0,
                    endColumnIndex: TRANSACTION_HEADERS.length,
                  },
                },
              },
            },
            ...SHEET_TABS.slice(1).map((title) => ({ addSheet: { properties: { title } } })),
          ],
        }),
      },
    );
    const allSheetIds = [
      firstSheetId,
      ...(setup.replies ?? [])
        .map((reply) => reply.addSheet?.properties?.sheetId)
        .filter((id): id is number => typeof id === "number"),
    ];
    await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${created.id}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: [
          ...allSheetIds.flatMap((sheetId) => [
          {
            repeatCell: {
              range: { sheetId },
              cell: { userEnteredFormat: { textFormat: { fontFamily: "Roboto Mono", fontSize: 12 } } },
              fields: "userEnteredFormat.textFormat(fontFamily,fontSize)",
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId, dimension: "COLUMNS", startIndex: 0, endIndex: TRANSACTION_HEADERS.length },
              properties: { pixelSize: 140 },
              fields: "pixelSize",
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId, dimension: "ROWS", startIndex: 0, endIndex: 1000 },
              properties: { pixelSize: 28 },
              fields: "pixelSize",
            },
          },
        ]),
          amountNumberFormat(firstSheetId),
        ],
      }),
    });
    await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${created.id}/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: [
          { range: "Transactions!A1", values: [[...TRANSACTION_HEADERS]] },
          { range: "Config_Categories!A1", values: [[...CATEGORY_HEADERS], ...categoryRows()] },
          { range: "Assets_Wallets!A1", values: [[...WALLET_HEADERS], ...walletRows()] },
        ],
      }),
    });
  } catch (error) {
    await fetch(`https://www.googleapis.com/drive/v3/files/${created.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    }).catch(() => undefined);
    throw error;
  }

  const link = { id: created.id, title: "Freya Ledger" };
  writeSheetLink(link);
  return link;
}

export async function listFreyaLedgers(accessToken: string): Promise<Array<LedgerCandidate>> {
  const query = [
    "mimeType='application/vnd.google-apps.spreadsheet'",
    "trashed=false",
    "(appProperties has { key='freya' and value='ledger' } or name='Freya Ledger')",
  ].join(" and ");
  const params = new URLSearchParams({
    q: query,
    fields: "files(id,name,modifiedTime)",
    orderBy: "modifiedTime desc",
    pageSize: "20",
    spaces: "drive",
  });
  const body = await googleJson<{ files?: Array<{ id?: string; name?: string; modifiedTime?: string }> }>(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?${params}`,
  );
  return (body.files ?? [])
    .filter((file): file is { id: string; name?: string; modifiedTime?: string } => Boolean(file.id))
    .map((file) => ({
      id: file.id,
      title: file.name || "Freya Ledger",
      modifiedTime: file.modifiedTime ?? "",
    }));
}

export async function ledgerFileOpen(accessToken: string, spreadsheetId: string): Promise<boolean> {
  try {
    const file = await googleJson<{ trashed?: boolean }>(
      accessToken,
      `https://www.googleapis.com/drive/v3/files/${spreadsheetId}?fields=trashed`,
    );
    return file.trashed !== true;
  } catch (error: unknown) {
    const status = (error as { status?: number }).status;
    if (status === 403 || status === 404) {return false;}
    throw error;
  }
}

export async function stampFreyaLedger(accessToken: string, spreadsheetId: string) {
  await googleJson(accessToken, `https://www.googleapis.com/drive/v3/files/${spreadsheetId}`, {
    method: "PATCH",
    body: JSON.stringify({ appProperties: LEDGER_MARK }),
  });
}

export async function readFreyaSheet(accessToken: string, spreadsheetId: string, migrate = true): Promise<SheetGrid> {
  const meta = await googleJson<{
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,sheets.properties.title`,
  );
  const tabs = (meta.sheets ?? []).map((sheet) => sheet.properties?.title || "").filter(Boolean);
  const peopleTab = tabs.find((tab) => {
    return tab.trim().toLowerCase().includes("beneficiar");
  });
  const ranges = ["Transactions", "Config_Categories", "Assets_Wallets"];
  if (peopleTab) {ranges.push(peopleTab);}
  if (tabs.includes("Plans")) {ranges.push("Plans");}
  if (tabs.includes("Recurring")) {ranges.push("Recurring");}
  const extra = ["Payments", "Budgets", "BudgetMonths", "Settings", "Transaction_Lines", "Investment_Assets", "Investment_Trades", "Prices"].filter((tab) => tabs.includes(tab));
  ranges.push(...extra);
  const batch = await googleJson<{ valueRanges?: Array<{ values?: string[][] }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${ranges.map((range) => `ranges=${encodeURIComponent(sheetRange(range))}`).join("&")}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE&_=${Date.now()}`,
  );
  const transactions = await withRawAmounts(accessToken, spreadsheetId, batch.valueRanges?.[0]?.values ?? []);
  const transactionBody = sheetBody(transactions);
  const categories = await withColorFills(accessToken, spreadsheetId, batch.valueRanges?.[1]?.values ?? [], "Config_Categories", "A1:H");
  const wallets = await withColorFills(accessToken, spreadsheetId, batch.valueRanges?.[2]?.values ?? [], "Assets_Wallets", "A1:Z");
  const beneficiaries = peopleTab ? batch.valueRanges?.[3]?.values ?? [] : [];
  let nextRange = peopleTab ? 4 : 3;
  const plans = tabs.includes("Plans") ? batch.valueRanges?.[nextRange++]?.values ?? [] : [];
  const recurring = tabs.includes("Recurring") ? batch.valueRanges?.[nextRange++]?.values ?? [] : [];
  const extraStart = ranges.length - extra.length;
  const extraGrid = (tab: string) => extra.includes(tab) ? batch.valueRanges?.[extraStart + extra.indexOf(tab)]?.values ?? [] : [];
  const payments = extraGrid("Payments");
  const budgets = extraGrid("Budgets");
  const budgetMonths = extraGrid("BudgetMonths");
  if (migrate) {
    const columns = headerCells(transactions[0]);
    const pending = [
      columns.join() === BASE_TRANSACTION_HEADERS.join()
        ? async () => {await ensureColumns(accessToken, spreadsheetId, "Transactions", columns, [...BREAKDOWN_HEADERS]);}
        : null,
      needsPaymentMigration(tabs, plans, recurring, payments) ? migratePayments : null,
      needsBudgetMigration(budgets, budgetMonths) ? migrateBudgets : null,
    ].filter((task) => task !== null);
    // Migrations split history by month, so a new device needs the saved start day first.
    if (pending.length) {applySheetSettings(extraGrid("Settings"));}
    let moved = false;
    for (const task of pending) {
      try {
        await oneAtATime(() => task(accessToken, spreadsheetId));
        moved = true;
      } catch (error: unknown) {
        // The ledger still opens. The next sync tries again.
        console.warn("Sheet history not migrated.", error);
      }
    }
    if (moved) {return await readFreyaSheet(accessToken, spreadsheetId, false);}
  }
  return {
    title: meta.properties?.title || "Freya Ledger",
    tabs,
    headers: headerCells(transactions[0]),
    dataRows: transactionBody.rows,
    dataRowNumbers: transactionBody.numbers,
    categoryHeaders: headerCells(categories[0]),
    categoryRows: bodyRows(categories),
    walletHeaders: headerCells(wallets[0]),
    walletRows: bodyRows(wallets),
    beneficiaryHeaders: headerCells(beneficiaries[0]),
    beneficiaryRows: bodyRows(beneficiaries),
    planHeaders: headerCells(plans[0]),
    planRows: bodyRows(plans),
    recurringHeaders: headerCells(recurring[0]),
    recurringRows: bodyRows(recurring),
    paymentHeaders: headerCells(payments[0]),
    paymentRows: bodyRows(payments),
    budgetHeaders: headerCells(budgets[0]),
    budgetRows: bodyRows(budgets),
    budgetMonthHeaders: headerCells(budgetMonths[0]),
    budgetMonthRows: bodyRows(budgetMonths),
    settingsGrid: extraGrid("Settings"),
    lineGrid: extraGrid("Transaction_Lines"),
    investmentGrid: extraGrid("Investment_Assets"),
    tradeGrid: extraGrid("Investment_Trades"),
    priceGrid: extraGrid("Prices"),
  };
}

/** Writes the settings this device has not saved to the ledger yet. */
export async function writeSettings(accessToken: string, spreadsheetId: string) {
  await oneAtATime(async () => {
    const pending = unsyncedSettings();
    if (!pending.length) {return;}
    await ensureTab(accessToken, spreadsheetId, "Settings", SETTINGS_HEADERS);
    const grid = await readTab(accessToken, spreadsheetId, "Settings");
    const headers = await ensureColumns(accessToken, spreadsheetId, "Settings", grid[0] ?? [], [...SETTINGS_HEADERS]);
    const keyColumn = headers.findIndex((header) => header.toLowerCase() === "key");
    const added: Array<Record<string, string>> = [];
    for (const setting of pending) {
      const index = grid.findIndex((row, at) => at > 0 && cellAt(row, keyColumn) === setting.key);
      if (index > 0) {await putRow(accessToken, spreadsheetId, "Settings", index + 1, headers, grid[index] ?? [], setting);}
      else {added.push(setting);}
    }
    await appendRecords(accessToken, spreadsheetId, "Settings", headers, added);
    markSettingsSynced(pending);
  });
}

/** Adds, changes (`previous` and `next`) or deletes one category in Config_Categories. */
export async function writeCategory(accessToken: string, spreadsheetId: string, previous: CategoryOption | null, next: CategoryDraft | null) {
  await oneAtATime(async () => {
    const tab = "Config_Categories";
    const grid = await readTab(accessToken, spreadsheetId, tab);
    const headers = headerCells(grid[0]).map((header) => header.toLowerCase());
    const column = (name: string) => headers.indexOf(name);
    if (["type", "category_l1", "category_l2", "icon", "color"].some((name) => column(name) < 0)) {
      throw new Error("Config_Categories needs the columns type, category_l1, category_l2, icon and color.");
    }
    const append = (draft: CategoryDraft) => appendRecords(accessToken, spreadsheetId, tab, headers, [{ type: draft.type, category_l1: draft.l1, icon: draft.icon, color: draft.color }]);
    if (!previous) {
      if (next) {await append(next);}
      return;
    }
    const found = grid.flatMap((row, index) => index > 0 && cellAt(row, column("type")) === previous.type && cellAt(row, column("category_l1")) === previous.l1 ? [index] : []);
    if (!found.length) {throw new Error("This category isn't in your ledger anymore. Sync and try again.");}
    if (!next) {
      const sheetId = await tabSheetId(accessToken, spreadsheetId, tab);
      await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: "POST",
        body: JSON.stringify({ requests: [...found].reverse().map((index) => ({ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: index, endIndex: index + 1 } } })) }),
      });
      return;
    }
    const data: Array<{ range: string; values: Array<Array<string>> }> = [];
    const put = (title: string, row: number, at: number, value: string) => data.push({ range: `${title}!${columnLetter(at + 1)}${row}`, values: [[value]] });
    const parent = found.find((index) => !cellAt(grid[index], column("category_l2")));
    if (parent !== undefined) {
      put(tab, parent + 1, column("icon"), next.icon);
      put(tab, parent + 1, column("color"), next.color);
    }
    if (next.type !== previous.type) {
      for (const index of found) {put(tab, index + 1, column("type"), next.type);}
    }
    if (next.l1 !== previous.l1) {
      const only = renameType(previous, grid.slice(1).map((row) => ({ type: cellAt(row, column("type")) as CategoryOption["type"], l1: cellAt(row, column("category_l1")) })));
      for (const index of found) {put(tab, index + 1, column("category_l1"), next.l1);}
      const tabs = await tabTitles(accessToken, spreadsheetId);
      // Budgets and plans only spend, so they follow the expense category when both types share the name.
      const others = [SHEET_TABS[0], ...(only !== "INCOME" ? ["Budgets", "Recurring", "Plans"] : [])];
      for (const title of others.filter((item) => tabs.includes(item))) {
        const cells = renamedCells(await readTab(accessToken, spreadsheetId, title), previous.l1, next.l1, title === SHEET_TABS[0] ? only : undefined);
        for (const cell of cells) {put(title, cell.row, cell.column, cell.value);}
      }
    }
    // One request, so the new name lands everywhere or nowhere.
    if (data.length) {
      await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`, {
        method: "POST",
        body: JSON.stringify({ valueInputOption: "RAW", data }),
      });
    }
    if (parent === undefined) {await append(next);}
  });
}

let planQueue: Promise<unknown> = Promise.resolve();

/** Plan writes read then write, so two at once could add the same row twice. */
function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const run = planQueue.then(task, task);
  planQueue = run.catch(() => undefined);
  return run;
}

function needsPaymentMigration(tabs: Array<string>, plans: Array<string>[], recurring: Array<string>[], payments: Array<string>[]): boolean {
  if (!tabs.includes("Payments") || !payments.length) {return true;}
  const work = planMigration({ Recurring: recurring, Plans: plans }, payments, new Set(), monthStartDay());
  return work.ids.length > 0 || work.payments.length > 0;
}

async function migratePayments(accessToken: string, spreadsheetId: string) {
  await ensureTab(accessToken, spreadsheetId, "Payments", PAYMENT_HEADERS);
  const tabs = await tabTitles(accessToken, spreadsheetId);
  const grids: Partial<Record<PlanTab, Array<string>[]>> = {};
  for (const tab of ["Recurring", "Plans"] as const) {
    if (!tabs.includes(tab)) {continue;}
    const grid = await readTab(accessToken, spreadsheetId, tab);
    if (!grid.length) {continue;}
    grid[0] = await ensureColumns(accessToken, spreadsheetId, tab, grid[0], ["plan_id"]);
    grids[tab] = grid;
  }
  const transactions = await readTab(accessToken, spreadsheetId, SHEET_TABS[0]);
  const idColumn = headerCells(transactions[0]).indexOf("transaction_id");
  const receipts = new Set(transactions.slice(1).map((row) => cellAt(row, idColumn)).filter(Boolean));
  const paymentGrid = await readTab(accessToken, spreadsheetId, "Payments");
  const work = planMigration(grids, paymentGrid, receipts, monthStartDay());
  // Ids go first: a payment row must never point at an id the plan row does not have.
  if (work.ids.length) {
    await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: work.ids.map(({ tab, rowNumber, id }) => ({
          range: `${tab}!${columnLetter((grids[tab]?.[0] ?? []).findIndex((header) => header.toLowerCase() === "plan_id") + 1)}${rowNumber}`,
          values: [[id]],
        })),
      }),
    });
  }
  if (work.payments.length) {
    const headers = await ensureColumns(accessToken, spreadsheetId, "Payments", paymentGrid[0] ?? [], [...PAYMENT_HEADERS]);
    await appendPaymentRows(accessToken, spreadsheetId, headers, work.payments);
  }
}

function needsBudgetMigration(budgets: Array<string>[], months: Array<string>[]): boolean {
  if (!bodyRows(budgets).length) {return false;}
  const work = planBudgetMigration(budgets, months, () => "2000-01");
  return !months.length || work.cells.length > 0 || work.months.length > 0;
}

async function migrateBudgets(accessToken: string, spreadsheetId: string) {
  await ensureTab(accessToken, spreadsheetId, "Budgets", BUDGET_HEADERS);
  await ensureTab(accessToken, spreadsheetId, "BudgetMonths", BUDGET_MONTH_HEADERS);
  let grid = await readTab(accessToken, spreadsheetId, "Budgets");
  await ensureColumns(accessToken, spreadsheetId, "Budgets", grid[0] ?? [], ["budget_id", "name", "category_l1", "category_l2", "active"]);
  grid = await readTab(accessToken, spreadsheetId, "Budgets");
  const monthGrid = await readTab(accessToken, spreadsheetId, "BudgetMonths");
  const transactions = await readTab(accessToken, spreadsheetId, SHEET_TABS[0]);
  const column = (name: string) => headerCells(transactions[0]).indexOf(name);
  const current = monthKey(new Date(), monthStartDay());
  const firstMonth = (category: string, categoryL2: string) => transactions.slice(1).reduce((first, row) => {
    if (cellAt(row, column("type")) !== "EXPENSE" || cellAt(row, column("category_l1")) !== category) {return first;}
    if (categoryL2 && cellAt(row, column("category_l2")) !== categoryL2) {return first;}
    const { date } = parseLedgerStamp(cellAt(row, column("date")));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {return first;}
    const month = monthKey(new Date(`${date}T00:00:00`), monthStartDay());
    return month < first ? month : first;
  }, current);
  const work = planBudgetMigration(grid, monthGrid, firstMonth);
  // Ids go first: a month row must never point at an id the budget row does not have.
  if (work.cells.length) {
    const names = headerCells(grid[0]).map((header) => header.toLowerCase());
    await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: work.cells.map(({ rowNumber, header, value }) => ({ range: `Budgets!${columnLetter(names.indexOf(header) + 1)}${rowNumber}`, values: [[value]] })),
      }),
    });
  }
  if (work.months.length) {
    const monthHeaders = await ensureColumns(accessToken, spreadsheetId, "BudgetMonths", monthGrid[0] ?? [], [...BUDGET_MONTH_HEADERS]);
    await appendRecords(accessToken, spreadsheetId, "BudgetMonths", monthHeaders, work.months.map(monthValues));
  }
}

function monthValues(row: BudgetMonthRecord): Record<string, string | number> {
  return { budget_id: row.budgetId, month: row.month, amount: row.amount, note: row.note };
}

/** RAW keeps months as text. */
async function appendRecords(accessToken: string, spreadsheetId: string, tab: string, headers: Array<string>, records: Array<Record<string, string | number>>) {
  if (!records.length) {return;}
  const values = records.map((record) => headers.map((header) => record[header.toLowerCase()] ?? ""));
  const range = encodeURIComponent(`${tab}!A:${columnLetter(headers.length)}`);
  await googleJson(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values }) },
  );
}

async function putRow(accessToken: string, spreadsheetId: string, tab: string, rowNumber: number, headers: Array<string>, old: Array<string>, record: Record<string, string | number>) {
  const range = encodeURIComponent(`${tab}!A${rowNumber}`);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [headers.map((header, index) => record[header.toLowerCase()] ?? old[index] ?? "")] }),
  });
}

async function tabTitles(accessToken: string, spreadsheetId: string): Promise<Array<string>> {
  const meta = await googleJson<{ sheets?: Array<{ properties?: { title?: string } }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
  );
  return (meta.sheets ?? []).map((sheet) => sheet.properties?.title || "");
}

async function appendPaymentRows(accessToken: string, spreadsheetId: string, headers: Array<string>, payments: Array<PaymentRecord>) {
  const values = payments.map((payment) => {
    const byHeader = paymentValues(payment);
    return headers.map((header) => byHeader[header.toLowerCase()] ?? "");
  });
  const range = encodeURIComponent(`Payments!A:${columnLetter(headers.length)}`);
  await googleJson(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values }) },
  );
}

/** Updates the plan's Payments row for the same payment, or appends it. RAW keeps periods as text. */
async function upsertPaymentRow(accessToken: string, spreadsheetId: string, payment: PaymentRecord, once: boolean) {
  await ensureTab(accessToken, spreadsheetId, "Payments", PAYMENT_HEADERS);
  const grid = await readTab(accessToken, spreadsheetId, "Payments");
  const headers = await ensureColumns(accessToken, spreadsheetId, "Payments", grid[0] ?? [], [...PAYMENT_HEADERS]);
  const idColumn = headers.findIndex((header) => header.toLowerCase() === "plan_id");
  const rowIndex = grid.findIndex((row, index) => {
    if (index < 1 || cellAt(row, idColumn) !== payment.planId) {return false;}
    return once || samePayment(paymentsFromSheet(headers, [row])[0], payment);
  });
  if (rowIndex < 1) {
    await appendPaymentRows(accessToken, spreadsheetId, headers, [payment]);
    return;
  }
  const old = grid[rowIndex] ?? [];
  const [merged] = upsertPayment(paymentsFromSheet(headers, [old]), payment, once);
  const byHeader = paymentValues(merged);
  const range = encodeURIComponent(`Payments!A${rowIndex + 1}`);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [headers.map((header, index) => byHeader[header.toLowerCase()] ?? old[index] ?? "")] }),
  });
}

export async function writePayment(accessToken: string, spreadsheetId: string, plan: PlanRecord, payment: PaymentRecord) {
  if (!plan.planId) {throw new Error("This plan has no id yet. Sync and try again.");}
  await oneAtATime(() => upsertPaymentRow(accessToken, spreadsheetId, payment, plan.kind === "once"));
}

/** Row number by plan_id, looked up right before a write because deletes shift rows. */
function planRowNumber(grid: Array<string>[], planId: string | undefined): number {
  const column = headerCells(grid[0]).findIndex((header) => header.toLowerCase() === "plan_id");
  const index = planId ? grid.findIndex((row, at) => at > 0 && cellAt(row, column) === planId) : -1;
  if (index < 1) {throw new Error("This plan isn't in your ledger anymore. Sync and try again.");}
  return index + 1;
}

function ledgerCellValues(row: StoredRow) {
  return TRANSACTION_HEADERS.map((header) => ({
    userEnteredValue: cellValue(header, row),
  }));
}

function cellValue(header: keyof StoredRow, row: StoredRow) {
  if (header === "amount") {return { numberValue: Number(row.amount) };}
  if (header === "date") {
    const serial = sheetsDateSerial(row.date);
    if (serial != null) {return { numberValue: serial };}
  }
  if (isBreakdown(header) && row[header]) {return { numberValue: Number(row[header]) };}
  return { stringValue: row[header] ?? "" };
}

/** Plain values so Sheets copies the row format onto the new row. Numbers stay numbers. */
function ledgerAppendValues(row: StoredRow): Array<string | number> {
  return TRANSACTION_HEADERS.map((header) => {
    if (header === "amount") {return Number(row.amount);}
    if (header === "date") {
      const serial = sheetsDateSerial(row.date);
      if (serial != null) {return serial;}
    }
    if (isBreakdown(header) && row[header]) {return Number(row[header]);}
    return row[header] ?? "";
  });
}

function isBreakdown(header: string): boolean {
  return (BREAKDOWN_HEADERS as ReadonlyArray<string>).includes(header);
}

/** Sheets date serial so the cell is a date, not text with a leading apostrophe. */
function sheetsDateSerial(raw: string): number | null {
  const { date, time } = parseLedgerStamp(raw);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {return null;}
  const [hour, minute] = (time || "00:00").split(":").map(Number);
  const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hour || 0, minute || 0);
  return (utc - Date.UTC(1899, 11, 30)) / 86400000;
}

if (ledgerCellValues({
  transaction_id: "fy-a",
  date: "2026-12-09",
  type: "EXPENSE",
  amount: "-5",
  category_l1: "Food",
  category_l2: "",
  item_name: "Cafe",
  notes: "",
  wallet_id: "cash",
  beneficiary: "",
})[3]?.userEnteredValue.numberValue !== -5 || sheetsDateSerial("12/3/2026 14:13:00") == null || ledgerCellValues({
  transaction_id: "fy-a",
  date: "2026-12-09",
  type: "EXPENSE",
  amount: "-5",
  category_l1: "Bills",
  category_l2: "",
  item_name: "jugjis",
  notes: "",
  wallet_id: "cash",
  beneficiary: "",
})[5]?.userEnteredValue.stringValue !== "") {
  throw new Error("ledger cell values");
}

const sampleAppend = ledgerAppendValues({
  transaction_id: "fy-a",
  date: "2026-12-09",
  type: "EXPENSE",
  amount: "-5",
  category_l1: "Bills",
  category_l2: "",
  item_name: "jugjis",
  notes: "",
  wallet_id: "cash",
  beneficiary: "",
});
if (sampleAppend[1] === "2026-12-09" || sampleAppend[3] !== -5 || sampleAppend[5] !== "") {
  throw new Error("ledger append values");
}

export async function updateSheetRows(
  accessToken: string,
  spreadsheetId: string,
  edits: Array<{ rowNumber: number; row: StoredRow }>,
) {
  if (!edits.length) {return;}
  const sheetId = await transactionsSheetId(accessToken, spreadsheetId);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [dateTimeFormat(sheetId), ...edits.map(({ rowNumber, row }) => ({
        updateCells: {
          range: {
            sheetId,
            startRowIndex: rowNumber - 1,
            endRowIndex: rowNumber,
            startColumnIndex: 0,
            endColumnIndex: TRANSACTION_HEADERS.length,
          },
          rows: [{ values: ledgerCellValues(row) }],
          fields: "userEnteredValue",
        },
      }))],
    }),
  });
}

export async function deleteSheetRows(accessToken: string, spreadsheetId: string, rowNumbers: Array<number>) {
  if (!rowNumbers.length) {return;}
  const sheetId = await transactionsSheetId(accessToken, spreadsheetId);
  const requests = [...rowNumbers].sort((a, b) => b - a).map((row) => ({
    deleteDimension: {
      range: { sheetId, dimension: "ROWS", startIndex: row - 1, endIndex: row },
    },
  }));
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests }),
  });
}

export async function appendTransactions(accessToken: string, spreadsheetId: string, rows: Array<StoredRow>) {
  if (!rows.length) {return;}
  const sheetId = await transactionsSheetId(accessToken, spreadsheetId);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: [amountNumberFormat(sheetId), dateTimeFormat(sheetId)] }),
  });
  const range = encodeURIComponent(`Transactions!A:${columnLetter(TRANSACTION_HEADERS.length)}`);
  await googleJson(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: rows.map(ledgerAppendValues) }),
    },
  );
  // The rows are saved; an error here must not invite a second write. The next append repairs the column.
  await restoreDropdowns(accessToken, spreadsheetId, sheetId).catch(() => undefined);
}

type RuleRow = { values?: Array<{ dataValidation?: object }> };

/** Sheets drops the dropdown on appended cells that are blank, so each column's own rule goes back on every row. */
async function restoreDropdowns(accessToken: string, spreadsheetId: string, sheetId: number) {
  // shortcut: reads rules from the first 100 rows, revisit if a column has none there.
  const range = encodeURIComponent(`Transactions!A2:${columnLetter(TRANSACTION_HEADERS.length)}101`);
  const body = await googleJson<{ sheets?: Array<{ data?: Array<{ rowData?: Array<RuleRow> }> }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?ranges=${range}&fields=sheets.data.rowData.values.dataValidation`,
  );
  const requests = dropdownRequests(sheetId, body.sheets?.[0]?.data?.[0]?.rowData ?? []);
  if (!requests.length) {return;}
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests }),
  });
}

function dropdownRequests(sheetId: number, rows: Array<RuleRow>) {
  return TRANSACTION_HEADERS.flatMap((_, column) => {
    const rule = rows.find((row) => row.values?.[column]?.dataValidation)?.values?.[column]?.dataValidation;
    if (!rule) {return [];}
    return [{ setDataValidation: { range: { sheetId, startRowIndex: 1, startColumnIndex: column, endColumnIndex: column + 1 }, rule } }];
  });
}

{
  const rule = { strict: true };
  const requests = dropdownRequests(7, [{}, { values: [{}, {}, { dataValidation: rule }] }]);
  if (requests.length !== 1 || requests[0]?.setDataValidation.range.startColumnIndex !== 2 || requests[0].setDataValidation.rule !== rule) {
    throw new Error("dropdown rules: first rule in each column, none for columns without one");
  }
}

function columnLetter(count: number): string {
  return String.fromCharCode(64 + count);
}

export async function deletePlan(accessToken: string, spreadsheetId: string, plan: PlanRecord) {
  await oneAtATime(() => deletePlanRow(accessToken, spreadsheetId, plan));
}

async function deletePlanRow(accessToken: string, spreadsheetId: string, plan: PlanRecord) {
  if (plan.kind === "budget") {
    await writeBudget(accessToken, spreadsheetId, { stop: plan });
    return;
  }
  if (plan.kind === "allowance") {
    await writeAllowance(accessToken, spreadsheetId, { ...plan, amount: 0 });
    return;
  }
  const tab = plan.kind === "recurring" ? "Recurring" : "Plans";
  const rowNumber = planRowNumber(await readTab(accessToken, spreadsheetId, tab), plan.planId);
  const sheetId = await tabSheetId(accessToken, spreadsheetId, tab);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [{ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: rowNumber - 1, endIndex: rowNumber } } }],
    }),
  });
}

export async function writePlan(accessToken: string, spreadsheetId: string, plan: PlanRecord, previous?: PlanRecord | null) {
  await oneAtATime(() => writePlanRow(accessToken, spreadsheetId, plan, previous));
}

async function writePlanRow(accessToken: string, spreadsheetId: string, plan: PlanRecord, previous?: PlanRecord | null) {
  if (plan.kind === "budget") {
    await writeBudget(accessToken, spreadsheetId, { set: plan });
    return;
  }
  if (plan.kind === "allowance") {
    if (previous?.kind === "allowance" && previous.personId && previous.personId !== plan.personId) {
      await writeAllowance(accessToken, spreadsheetId, { ...previous, amount: 0 });
    }
    await writeAllowance(accessToken, spreadsheetId, plan);
    return;
  }
  const tab = plan.kind === "recurring" ? "Recurring" : "Plans";
  const headers = plan.kind === "recurring" ? RECURRING_HEADERS : PLAN_HEADERS;
  await ensureTab(accessToken, spreadsheetId, tab, headers);
  const grid = await readTab(accessToken, spreadsheetId, tab);
  const sheetHeaders = await ensureColumns(accessToken, spreadsheetId, tab, grid[0] ?? [], [...headers]);
  // A new plan, or one moved to the other tab, gets its own id.
  const planId = previous?.kind === plan.kind && previous.planId ? previous.planId : await unusedPlanId(accessToken, spreadsheetId);
  const byHeader = planValues({ ...plan, planId });
  const cellFor = (header: string, old = "") => byHeader[header.toLowerCase()] ?? old;
  if (previous && previous.kind === plan.kind) {
    const rowNumber = planRowNumber([sheetHeaders, ...grid.slice(1)], previous.planId);
    const old = grid[rowNumber - 1] ?? [];
    const values = sheetHeaders.map((header, index) => cellFor(header, String(old[index] ?? "")));
    const range = encodeURIComponent(`${tab}!A${rowNumber}`);
    await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`, {
      method: "PUT",
      body: JSON.stringify({ values: [values] }),
    });
    await syncOncePayment(accessToken, spreadsheetId, { ...plan, planId }, previous);
    return;
  }
  const values = sheetHeaders.map((header) => cellFor(header));
  const range = encodeURIComponent(`${tab}!A:${columnLetter(sheetHeaders.length)}`);
  await googleJson(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: [values] }) },
  );
  await syncOncePayment(accessToken, spreadsheetId, { ...plan, planId });
}

/** A one-time plan has exactly one Payments row. Its period follows the plan date. */
async function syncOncePayment(accessToken: string, spreadsheetId: string, plan: PlanRecord, previous?: PlanRecord) {
  if (plan.kind !== "once") {return;}
  const old = previous?.payments?.[0];
  const next = old ? { ...old, period: plan.date, dueDate: plan.date } : paymentDraft(plan, "pending", new Date(), monthStartDay());
  try {
    await upsertPaymentRow(accessToken, spreadsheetId, next, true);
  } catch (error: unknown) {
    // The plan row is saved; failing the save would add the plan again on retry. A missing row reads as unpaid.
    console.warn("Payment row not written for the saved plan.", error);
  }
}

/** An id no plan row or payment has used. */
async function unusedPlanId(accessToken: string, spreadsheetId: string): Promise<string> {
  const taken = new Set<string>();
  for (const tab of await tabTitles(accessToken, spreadsheetId)) {
    if (!["Recurring", "Plans", "Payments"].includes(tab)) {continue;}
    const grid = await readTab(accessToken, spreadsheetId, tab);
    const column = headerCells(grid[0]).findIndex((header) => header.toLowerCase() === "plan_id");
    for (const row of grid.slice(1)) {taken.add(cellAt(row, column));}
  }
  return newPlanId(taken);
}

type BudgetChange = { set: PlanRecord } | { stop: PlanRecord };

/** Saves or stops one budget. Rows are looked up by budget_id right before the write. */
async function writeBudget(accessToken: string, spreadsheetId: string, change: BudgetChange) {
  await migrateBudgets(accessToken, spreadsheetId);
  const grid = await readTab(accessToken, spreadsheetId, "Budgets");
  const headers = await ensureColumns(accessToken, spreadsheetId, "Budgets", grid[0] ?? [], [...BUDGET_HEADERS]);
  const budgets = budgetsFromSheet(headers, bodyRows(grid));
  const plan = "set" in change ? change.set : change.stop;
  const { category, categoryL2 } = plan;
  const found = budgets.find((item) => item.budgetId === plan.id)
    ?? budgets.find((item) => item.active && item.category === category && item.categoryL2 === categoryL2);
  if (!found && "stop" in change) {throw new Error("This budget isn't in your ledger anymore. Sync and try again.");}
  const monthGrid = await readTab(accessToken, spreadsheetId, "BudgetMonths");
  const monthHeaders = await ensureColumns(accessToken, spreadsheetId, "BudgetMonths", monthGrid[0] ?? [], [...BUDGET_MONTH_HEADERS]);
  const months = budgetMonthsFromSheet(monthHeaders, monthGrid.slice(1));
  const current = monthKey(new Date(), monthStartDay());
  const budgetId = found?.budgetId ?? newBudgetId(new Set([...budgets.map((item) => item.budgetId), ...months.map((item) => item.budgetId)]));
  const idColumn = headers.findIndex((header) => header.toLowerCase() === "budget_id");
  const rowIndex = found ? grid.findIndex((row, index) => index > 0 && cellAt(row, idColumn) === budgetId) : -1;
  // shortcut: frequency is one per budget, so changing it re-reads past months too; revisit if that happens.
  const record: Record<string, string> = { budget_id: budgetId, active: "stop" in change ? "FALSE" : "TRUE" };
  if ("set" in change) {Object.assign(record, { name: categoryL2 || category, category_l1: category, category_l2: categoryL2, frequency: change.set.frequency || "monthly" });}
  if (rowIndex > 0) {await putRow(accessToken, spreadsheetId, "Budgets", rowIndex + 1, headers, grid[rowIndex] ?? [], record);}
  else {await appendRecords(accessToken, spreadsheetId, "Budgets", headers, [record]);}
  let month = current;
  let amount = 0;
  if ("set" in change) {
    month = change.set.fromMonth || current;
    amount = change.set.amount;
  }
  const next = upsertBudgetMonth(months, { budgetId, month, amount, note: "" });
  if (next === months) {return;}
  const column = (name: string) => monthHeaders.findIndex((header) => header.toLowerCase() === name);
  const at = monthGrid.findIndex((row, index) => index > 0 && cellAt(row, column("budget_id")) === budgetId && budgetMonthsFromSheet(monthHeaders, [row])[0]?.month === month);
  if (at > 0) {await putRow(accessToken, spreadsheetId, "BudgetMonths", at + 1, monthHeaders, monthGrid[at] ?? [], { amount });}
  else {await appendRecords(accessToken, spreadsheetId, "BudgetMonths", monthHeaders, [monthValues({ budgetId, month, amount, note: "" })]);}
}

async function writeAllowance(accessToken: string, spreadsheetId: string, plan: PlanRecord) {
  const meta = await googleJson<{ sheets?: Array<{ properties?: { title?: string } }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
  );
  const tab = (meta.sheets ?? []).map((sheet) => sheet.properties?.title || "").find((title) => title.trim().toLowerCase().includes("beneficiar"));
  if (!tab) {throw new Error("The sheet has no beneficiaries tab.");}
  const grid = await readTab(accessToken, spreadsheetId, tab);
  const headers = await ensureColumns(accessToken, spreadsheetId, tab, grid[0] ?? [], ["monthly_allowance", "allowance_frequency", "allowance_every"]);
  const nameIndex = headers.findIndex((header) => ["name", "beneficiary"].includes(header.toLowerCase()) || header.toLowerCase().includes("beneficiar"));
  const idIndex = headers.findIndex((header) => header.toLowerCase() === "id" || header.toLowerCase() === "beneficiary_id");
  const amount = headers.findIndex((header) => header.toLowerCase() === "monthly_allowance");
  const frequency = headers.findIndex((header) => header.toLowerCase() === "allowance_frequency");
  const every = headers.findIndex((header) => header.toLowerCase() === "allowance_every");
  const rowIndex = grid.findIndex((row, index) => {
    if (index < 1) {return false;}
    const id = cellAt(row, idIndex) || cellAt(row, nameIndex);
    return id === plan.personId || cellAt(row, nameIndex) === plan.name;
  });
  if (rowIndex < 1 || amount < 0) {throw new Error("This beneficiary isn't in your ledger anymore. Choose another.");}
  const row = [...(grid[rowIndex] ?? [])];
  while (row.length < headers.length) {row.push("");}
  row[amount] = String(plan.amount);
  if (frequency >= 0) {row[frequency] = plan.frequency || "monthly";}
  if (every >= 0) {row[every] = plan.every;}
  const range = encodeURIComponent(`${sheetRange(tab)}!A${rowIndex + 1}`);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`, {
    method: "PUT",
    body: JSON.stringify({ values: [row] }),
  });
}

async function ensureTab(accessToken: string, spreadsheetId: string, title: string, headers: ReadonlyArray<string>) {
  const meta = await googleJson<{ sheets?: Array<{ properties?: { title?: string } }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
  );
  const tabs = (meta.sheets ?? []).map((sheet) => sheet.properties?.title || "");
  if (!tabs.includes(title)) {
    await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
    });
  }
  const grid = await readTab(accessToken, spreadsheetId, title);
  if (!(grid[0] ?? []).some((cell) => String(cell ?? "").trim())) {
    const range = encodeURIComponent(`${title}!A1`);
    await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=RAW`, {
      method: "PUT",
      body: JSON.stringify({ values: [[...headers]] }),
    });
  }
}

async function ensureColumns(accessToken: string, spreadsheetId: string, tab: string, headers: Array<string>, needed: Array<string>) {
  const next = headers.map((header) => String(header ?? "").trim());
  let changed = false;
  for (const header of needed) {
    if (next.some((item) => item.toLowerCase() === header)) {continue;}
    next.push(header);
    changed = true;
  }
  if (!changed) {return next;}
  const range = encodeURIComponent(`${sheetRange(tab)}!A1`);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [next] }),
  });
  return next;
}

async function readTab(accessToken: string, spreadsheetId: string, tab: string): Promise<Array<string>[]> {
  const range = encodeURIComponent(sheetRange(tab));
  const body = await googleJson<{ values?: string[][] }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`,
  );
  return body.values ?? [];
}

function cellAt(row: Array<string> | undefined, index: number): string {
  if (index < 0) {return "";}
  return String(row?.[index] ?? "").trim();
}

const AMOUNT_COLUMN = TRANSACTION_HEADERS.indexOf("amount");
const DATE_COLUMN = TRANSACTION_HEADERS.indexOf("date");

/** Date-time format so Sheets shows `12/3/2026 14:13:00` with no leading apostrophe. */
function dateTimeFormat(sheetId: number) {
  return {
    repeatCell: {
      range: {
        sheetId,
        startRowIndex: 1,
        startColumnIndex: DATE_COLUMN,
        endColumnIndex: DATE_COLUMN + 1,
      },
      cell: { userEnteredFormat: { numberFormat: { type: "DATE_TIME", pattern: "m/d/yyyy hh:mm:ss" } } },
      fields: "userEnteredFormat.numberFormat",
    },
  };
}

/** Number format so Sheets stores the amount as a number, with no leading apostrophe. */
function amountNumberFormat(sheetId: number) {
  return {
    repeatCell: {
      range: {
        sheetId,
        startRowIndex: 1,
        startColumnIndex: AMOUNT_COLUMN,
        endColumnIndex: AMOUNT_COLUMN + 1,
      },
      cell: { userEnteredFormat: { numberFormat: { type: "NUMBER", pattern: "#,##0" } } },
      fields: "userEnteredFormat.numberFormat",
    },
  };
}

async function tabSheetId(accessToken: string, spreadsheetId: string, title: string): Promise<number> {
  const meta = await googleJson<{ sheets?: Array<{ properties?: { sheetId?: number; title?: string } }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties(sheetId,title)`,
  );
  const id = meta.sheets?.find((sheet) => sheet.properties?.title === title)?.properties?.sheetId;
  if (typeof id !== "number") {throw new Error(`The sheet is missing the ${title} tab.`);}
  return id;
}

async function transactionsSheetId(accessToken: string, spreadsheetId: string): Promise<number> {
  return tabSheetId(accessToken, spreadsheetId, SHEET_TABS[0]);
}

function categoryRows(): Array<string>[] {
  const rows: Array<string>[] = [];
  for (const category of CATEGORIES) {
    rows.push([category.type, category.l1, "", category.icon, category.color]);
    for (const sub of category.l2) {rows.push([category.type, category.l1, sub, "", ""]);}
  }
  return rows;
}

function walletRows(): Array<string>[] {
  return [["cash", "Main Cash", "Cash", "0", "", "", "#4CAF50"]];
}

function sheetRange(tab: string): string {
  return `'${tab.replaceAll('\'', "''")}'`;
}

type ColorCell = {
  formattedValue?: string;
  effectiveFormat?: { backgroundColor?: { red?: number; green?: number; blue?: number } };
};

/** A blank color cell still carries the swatch as its fill. */
async function withColorFills(accessToken: string, spreadsheetId: string, rows: Array<string>[], tab: string, columns: string): Promise<Array<string>[]> {
  const colorIndex = headerCells(rows[0]).findIndex((header) => ["color", "colour", "hex color", "hex"].includes(header.trim().toLowerCase()));
  if (colorIndex < 0) {return rows;}
  const paint = await googleJson<{ sheets?: Array<{ data?: { rowData?: { values?: ColorCell[] }[] }[] }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?ranges=${encodeURIComponent(`${sheetRange(tab)}!${columns}`)}&includeGridData=true&fields=sheets.data.rowData.values(formattedValue,effectiveFormat.backgroundColor)`,
  );
  const painted = paint.sheets?.[0]?.data?.[0]?.rowData ?? [];
  return rows.map((row, index) => {
    if (index === 0 || isHex(row[colorIndex])) {return row;}
    const fill = fillHex(painted[index]?.values?.[colorIndex]?.effectiveFormat?.backgroundColor);
    if (!fill) {return row;}
    const next = row.slice();
    next[colorIndex] = fill;
    return next;
  });
}

function isHex(value: string | undefined): boolean {
  const hex = String(value ?? "").trim().replace(/^#/, "");
  return /^[\da-fA-F]{3}$/.test(hex) || /^[\da-fA-F]{6}$/.test(hex);
}

function fillHex(color: { red?: number; green?: number; blue?: number } | undefined): string {
  if (!color) {return "";}
  const channel = (part = 0) => Math.round(Math.min(1, Math.max(0, part)) * 255);
  const red = channel(color.red);
  const green = channel(color.green);
  const blue = channel(color.blue);
  if (red === 255 && green === 255 && blue === 255) {return "";}
  const hex = (part: number) => part.toString(16).padStart(2, "0");
  return `#${hex(red)}${hex(green)}${hex(blue)}`.toUpperCase();
}

/** `#,##0` rounds -0.02 to 0 on screen. Totals use the stored number. Dates stay formatted. */
async function withRawAmounts(accessToken: string, spreadsheetId: string, rows: Array<string>[]): Promise<Array<string>[]> {
  const amountIndex = headerCells(rows[0]).indexOf("amount");
  if (amountIndex < 0 || amountIndex > 25) {return rows;}
  const column = String.fromCharCode(65 + amountIndex);
  const raw = await googleJson<{ values?: Array<Array<string | number>> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${sheetRange("Transactions")}!${column}:${column}`)}?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE&_=${Date.now()}`,
  );
  const amounts = raw.values ?? [];
  return rows.map((row, index) => {
    const value = amounts[index]?.[0];
    if (index === 0 || value === undefined || value === "") {return row;}
    const next = row.slice();
    next[amountIndex] = String(value);
    return next;
  });
}

function headerCells(row: Array<string> | undefined): Array<string> {
  return (row ?? []).map((cell) => String(cell ?? "").trim());
}

/** Keep the real sheet row. Filtering blanks first makes later deletes hit the wrong line. */
function sheetBody(grid: Array<string>[]): { rows: Array<string>[]; numbers: Array<number> } {
  const rows: Array<string>[] = [];
  const numbers: Array<number> = [];
  for (let index = 1; index < grid.length; index += 1) {
    const cells = (grid[index] ?? []).map((cell) => String(cell ?? ""));
    if (!cells.some((cell) => cell.trim() !== "")) {continue;}
    rows.push(cells);
    numbers.push(index + 1);
  }
  return { rows, numbers };
}

function bodyRows(grid: Array<string>[]): Array<string>[] {
  return grid
    .slice(1)
    .map((row) => row.map((cell) => String(cell ?? "")))
    .filter((row) => row.some((cell) => cell.trim() !== ""));
}

async function googleJson<T>(accessToken: string, url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    let message = response.status === 401 || response.status === 403
      ? "Google Sheets refused the request. Sign in again."
      : response.status === 429
        ? "Too many requests to Google Sheets. Wait a minute, then try again."
        : response.status >= 500
          ? "Google Sheets isn't responding. Try again later."
          : `Couldn't reach Google Sheets (${response.status}). Try again.`;
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      const detail = body.error?.message ?? "";
      if (detail.includes("insufficient authentication scopes")) {
        message = "Google didn't give Freya permission to create a file. Sign out, sign in again, and allow access to files Freya creates.";
      } else if (detail && response.status < 500 && ![401, 403, 429].includes(response.status)) {
        // Google's text is technical; keep it only for other 4xx errors, where it is the only clue.
        message = detail;
      }
    } catch {
      /* The status line is enough. */
    }
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return (await response.json()) as T;
}

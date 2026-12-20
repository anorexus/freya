import { CATEGORIES } from "./categories";
import { CATEGORY_HEADERS, SHEET_TABS, TRANSACTION_HEADERS, WALLET_HEADERS } from "../domain/contract";
import { newTransactionId, parseLedgerStamp, storedAmount } from "../domain/money";
import type { NewTransaction, StoredRow } from "../domain/types";
import { PLAN_HEADERS, RECURRING_HEADERS, budgetShifts, planValues, type BudgetShift, type PlanRecord } from "./plans";

const SHEET_KEY = "freya.sheet.v1";
const LEDGER_MARK = { freya: "ledger", schema: "v1" };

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

export function transactionRows(input: NewTransaction, transactionId: string = newTransactionId(input.date)): Array<StoredRow> {
  return input.lines.map((line) => ({
    transaction_id: transactionId,
    date: input.date,
    type: input.type,
    amount: storedAmount(input.type, line.amount),
    category_l1: line.categoryL1,
    category_l2: line.categoryL2 ?? "",
    item_name: line.itemName,
    notes: input.notes,
    wallet_id: input.walletId,
    beneficiary: input.beneficiary,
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
              range: { sheetId, dimension: "COLUMNS", startIndex: 0, endIndex: 10 },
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

export async function readFreyaSheet(accessToken: string, spreadsheetId: string): Promise<SheetGrid> {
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
  const recurring = tabs.includes("Recurring") ? batch.valueRanges?.[nextRange]?.values ?? [] : [];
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
  };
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
  return { stringValue: row[header] ?? "" };
}

/** Plain values so Sheets copies column dropdowns onto the new row. Numbers stay numbers. */
function ledgerAppendValues(row: StoredRow): Array<string | number> {
  return TRANSACTION_HEADERS.map((header) => {
    if (header === "amount") {return Number(row.amount);}
    if (header === "date") {
      const serial = sheetsDateSerial(row.date);
      if (serial != null) {return serial;}
    }
    return row[header] ?? "";
  });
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
}

function columnLetter(count: number): string {
  return String.fromCharCode(64 + count);
}

export async function deletePlan(accessToken: string, spreadsheetId: string, plan: PlanRecord) {
  await deletePlanRow(accessToken, spreadsheetId, plan);
  await shiftBudgets(accessToken, spreadsheetId, budgetShifts(plan, null));
}

async function deletePlanRow(accessToken: string, spreadsheetId: string, plan: PlanRecord) {
  if (plan.kind === "budget") {
    await writeBudget(accessToken, spreadsheetId, { ...plan, amount: 0 });
    return;
  }
  if (plan.kind === "allowance") {
    await writeAllowance(accessToken, spreadsheetId, { ...plan, amount: 0 });
    return;
  }
  const tab = plan.kind === "recurring" ? "Recurring" : "Plans";
  if (!plan.rowNumber) {throw new Error("This plan isn't in your ledger anymore. Sync and try again.");}
  const sheetId = await tabSheetId(accessToken, spreadsheetId, tab);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [{ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: plan.rowNumber - 1, endIndex: plan.rowNumber } } }],
    }),
  });
}

export async function writePlan(accessToken: string, spreadsheetId: string, plan: PlanRecord, previous?: PlanRecord | null) {
  await writePlanRow(accessToken, spreadsheetId, plan, previous);
  await shiftBudgets(accessToken, spreadsheetId, budgetShifts(previous, plan));
}

async function writePlanRow(accessToken: string, spreadsheetId: string, plan: PlanRecord, previous?: PlanRecord | null) {
  if (plan.kind === "budget") {
    if (previous?.kind === "budget" && previous.category && (previous.category !== plan.category || previous.categoryL2 !== plan.categoryL2)) {
      await writeBudget(accessToken, spreadsheetId, { ...previous, amount: 0 });
    }
    await writeBudget(accessToken, spreadsheetId, plan);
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
  const byHeader = planValues(plan);
  const cellFor = (header: string, old = "") => byHeader[header.toLowerCase()] ?? old;
  if (previous?.rowNumber && previous.kind === plan.kind) {
    const old = grid[previous.rowNumber - 1] ?? [];
    const values = sheetHeaders.map((header, index) => cellFor(header, String(old[index] ?? "")));
    const range = encodeURIComponent(`${tab}!A${previous.rowNumber}`);
    await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`, {
      method: "PUT",
      body: JSON.stringify({ values: [values] }),
    });
    return;
  }
  const values = sheetHeaders.map((header) => cellFor(header));
  const range = encodeURIComponent(`${tab}!A:${columnLetter(sheetHeaders.length)}`);
  await googleJson(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: [values] }) },
  );
}

function sheetNumber(value: string | undefined): number {
  const amount = Number(String(value ?? "").replaceAll(",", ""));
  return Number.isFinite(amount) ? amount : 0;
}

/** Moves category budgets and allowances by the plan change. The plan row is already saved, so a failure here only warns: retrying the save would count the amount twice. */
async function shiftBudgets(accessToken: string, spreadsheetId: string, shifts: Array<BudgetShift>) {
  for (const shift of shifts) {
    try {
      const plan = { category: shift.category, categoryL2: shift.categoryL2, personId: shift.personId, name: shift.beneficiary, amount: shift.delta } as PlanRecord;
      if (shift.personId) {await writeAllowance(accessToken, spreadsheetId, plan, true);}
      else {await writeBudget(accessToken, spreadsheetId, plan, true);}
    } catch (error: unknown) {
      console.warn("Budget not updated for the saved plan.", error);
    }
  }
}

async function writeBudget(accessToken: string, spreadsheetId: string, plan: PlanRecord, add = false) {
  const grid = await readTab(accessToken, spreadsheetId, "Config_Categories");
  const headers = await ensureColumns(accessToken, spreadsheetId, "Config_Categories", grid[0] ?? [], ["budget_frequency"]);
  const l1 = headers.findIndex((header) => header.toLowerCase() === "category_l1");
  const l2 = headers.findIndex((header) => header.toLowerCase() === "category_l2");
  const type = headers.findIndex((header) => header.toLowerCase() === "type");
  const budget = headers.findIndex((header) => header.toLowerCase() === "monthly_budget");
  const frequency = headers.findIndex((header) => header.toLowerCase() === "budget_frequency");
  const every = headers.findIndex((header) => header.toLowerCase() === "budget_every");
  const rowIndex = grid.findIndex((row, index) => index > 0 && cellAt(row, type) === "EXPENSE" && cellAt(row, l1) === plan.category && cellAt(row, l2) === (plan.categoryL2 || ""));
  if (rowIndex < 1 || budget < 0) {throw new Error("This category isn't in your ledger anymore. Choose another.");}
  const row = [...(grid[rowIndex] ?? [])];
  while (row.length < headers.length) {row.push("");}
  row[budget] = add ? String(Math.max(0, sheetNumber(row[budget]) + plan.amount)) : String(plan.amount);
  if (!add && frequency >= 0) {row[frequency] = plan.frequency || "monthly";}
  if (!add && every >= 0) {row[every] = "";}
  const range = encodeURIComponent(`Config_Categories!A${rowIndex + 1}`);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`, {
    method: "PUT",
    body: JSON.stringify({ values: [row] }),
  });
}

async function writeAllowance(accessToken: string, spreadsheetId: string, plan: PlanRecord, add = false) {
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
  row[amount] = add ? String(Math.max(0, sheetNumber(row[amount]) + plan.amount)) : String(plan.amount);
  if (!add && frequency >= 0) {row[frequency] = plan.frequency || "monthly";}
  if (!add && every >= 0) {row[every] = plan.every;}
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
    rows.push([category.type, category.l1, "", category.icon, category.color, "", "", ""]);
    for (const sub of category.l2) {rows.push([category.type, category.l1, sub, "", "", "", "", ""]);}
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

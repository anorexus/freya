import { CATEGORIES } from "./categories";
import { CATEGORY_HEADERS, SHEET_TABS, TRANSACTION_HEADERS, WALLET_HEADERS } from "../domain/contract";
import { storedAmount } from "../domain/money";
import type { NewTransaction, StoredRow } from "../domain/types";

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

export function transactionRows(input: NewTransaction, transactionId: string = crypto.randomUUID()): Array<StoredRow> {
  return input.lines.map((line) => ({
    transaction_id: transactionId,
    date: input.date,
    type: input.type,
    amount: storedAmount(input.type, line.amount),
    category_l1: line.categoryL1,
    category_l2: line.categoryL2,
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
  const batch = await googleJson<{ valueRanges?: Array<{ values?: string[][] }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${ranges.map((range) => `ranges=${encodeURIComponent(sheetRange(range))}`).join("&")}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE&_=${Date.now()}`,
  );
  const transactions = await withRawAmounts(accessToken, spreadsheetId, batch.valueRanges?.[0]?.values ?? []);
  const transactionBody = sheetBody(transactions);
  const categories = await withColorFills(accessToken, spreadsheetId, batch.valueRanges?.[1]?.values ?? [], "Config_Categories", "A1:F");
  const wallets = await withColorFills(accessToken, spreadsheetId, batch.valueRanges?.[2]?.values ?? [], "Assets_Wallets", "A1:Z");
  const beneficiaries = peopleTab ? batch.valueRanges?.[3]?.values ?? [] : [];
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
  };
}

export async function updateSheetRows(
  accessToken: string,
  spreadsheetId: string,
  edits: Array<{ rowNumber: number; row: StoredRow }>,
) {
  if (!edits.length) {return;}
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: edits.map(({ rowNumber, row }) => ({
        range: `Transactions!A${rowNumber}`,
        values: [TRANSACTION_HEADERS.map((header) => (header === "amount" ? Number(row.amount) : row[header]))],
      })),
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
  const sheetId = await transactionsSheetId(accessToken, spreadsheetId);
  await googleJson(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: [amountNumberFormat(sheetId)] }),
  });
  const values = rows.map((row) =>
    TRANSACTION_HEADERS.map((header) => (header === "amount" ? Number(row.amount) : row[header])),
  );
  await googleJson(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent("Transactions!A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ majorDimension: "ROWS", values }),
    },
  );
}

const AMOUNT_COLUMN = TRANSACTION_HEADERS.indexOf("amount");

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

async function transactionsSheetId(accessToken: string, spreadsheetId: string): Promise<number> {
  const meta = await googleJson<{ sheets?: Array<{ properties?: { sheetId?: number; title?: string } }> }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties(sheetId,title)`,
  );
  const id = meta.sheets?.find((sheet) => sheet.properties?.title === SHEET_TABS[0])?.properties?.sheetId;
  if (typeof id !== "number") {throw new Error("The sheet is missing the Transactions tab.");}
  return id;
}

function categoryRows(): Array<string>[] {
  const rows: Array<string>[] = [];
  for (const category of CATEGORIES) {
    rows.push([category.type, category.l1, "", category.icon, category.color, ""]);
    for (const sub of category.l2) {rows.push([category.type, category.l1, sub, "", "", ""]);}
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
  const colorIndex = headerCells(rows[0]).findIndex((header) => header.toLowerCase() === "color");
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
    let message = `Google request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      if (body.error?.message) {
        message = body.error.message.includes("insufficient authentication scopes")
          ? "Google did not grant Freya permission to create a file. Sign out, sign in again, and allow access to files Freya creates."
          : body.error.message;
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

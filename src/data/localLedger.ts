import { beneficiariesFromSheet, type BeneficiaryOption } from "./beneficiaries";
import { CATEGORIES, categoriesFromSheet, type CategoryOption } from "./categories";
import { walletsFromSheet, type WalletOption } from "./wallets";
import { CATEGORY_HEADERS, SHEET_TABS, TRANSACTION_HEADERS, validateSheet, type SchemaCheck } from "../domain/contract";
import { buildSeed } from "../domain/seed";
import { storedAmount, todayISO } from "../domain/money";
import { parseLedger, withRowNumbers } from "../domain/parse";
import type { NewTransaction, ParsedRow, RowIssue, StoredRow } from "../domain/types";

const STORAGE_KEY = "freya.ledger.v2";
const CATEGORY_KEY = "freya.categories.v1";
const SIMULATION_KEY = "freya.simulation.v1";
const MONTH_START_KEY = "freya.monthStartDay.v1";

export function monthStartDay(): number {
  try {
    const day = Number(localStorage.getItem(MONTH_START_KEY));
    if (!Number.isInteger(day) || day < 1 || day > 28) return 25;
    return day;
  } catch {
    return 25;
  }
}

export function setMonthStartDay(day: number) {
  const next = Math.trunc(Number(day));
  if (!Number.isInteger(next) || next < 1 || next > 28) return;
  localStorage.setItem(MONTH_START_KEY, String(next));
}

export type LedgerSnapshot = {
  rows: ParsedRow[];
  issues: RowIssue[];
  schema: SchemaCheck;
  categories: CategoryOption[];
  wallets: WalletOption[];
  beneficiaries: BeneficiaryOption[];
  syncedAt: Date;
  isSample: boolean;
};

export function loadSnapshot(): LedgerSnapshot {
  const stored = readStored();
  return snapshotFrom(stored.rows, stored.sample);
}

export function dropTransaction(current: StoredRow[], transactionId: string): StoredRow[] {
  return current.filter((row) => row.transaction_id !== transactionId);
}

export function appendTransaction(current: StoredRow[], input: NewTransaction, transactionId: string = crypto.randomUUID()): StoredRow[] {
  return [
    ...current,
    ...input.lines.map((line) => ({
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
    })),
  ];
}

export function saveTransaction(current: StoredRow[], input: NewTransaction): StoredRow[] {
  const next = appendTransaction(current, input);
  writeStored(next, false);
  return next;
}

export function readSimulation(revision: string, fallback: StoredRow[]): StoredRow[] {
  try {
    const raw = localStorage.getItem(SIMULATION_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as { revision?: string; rows?: StoredRow[] };
    if (parsed.revision !== revision || !Array.isArray(parsed.rows)) return fallback;
    return parsed.rows;
  } catch {
    return fallback;
  }
}

export function writeSimulation(revision: string, rows: StoredRow[]) {
  localStorage.setItem(SIMULATION_KEY, JSON.stringify({ revision, rows }));
}

export function replaceLedger(rows: StoredRow[], sample: boolean) {
  writeStored(rows, sample);
}

export function readStored(): { rows: StoredRow[]; sample: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = buildSeed(todayISO());
      writeStored(seeded, true);
      return { rows: seeded, sample: true };
    }
    const parsed = JSON.parse(raw) as { rows?: StoredRow[]; sample?: boolean } | StoredRow[];
    if (Array.isArray(parsed)) return { rows: parsed, sample: false };
    return { rows: parsed.rows ?? [], sample: Boolean(parsed.sample) };
  } catch {
    return { rows: [], sample: false };
  }
}

export function writeCategoryCache(headers: string[], rows: string[][]) {
  if (!rows.length) return;
  localStorage.setItem(CATEGORY_KEY, JSON.stringify({ headers, rows }));
}

export function snapshotFrom(rows: StoredRow[], sample: boolean): LedgerSnapshot {
  const cached = readCategoryCache();
  const snapshot = snapshotFromGrid(
    [...TRANSACTION_HEADERS],
    rows.map(storedToCells),
    [...SHEET_TABS],
    sample,
    cached.headers.length ? cached.headers : [...CATEGORY_HEADERS],
    cached.rows,
  );
  if (cached.rows.length) return snapshot;
  return { ...snapshot, categories: CATEGORIES };
}

function readCategoryCache(): { headers: string[]; rows: string[][] } {
  try {
    const parsed = JSON.parse(localStorage.getItem(CATEGORY_KEY) || "") as { headers?: string[]; rows?: string[][] };
    if (!Array.isArray(parsed.rows) || !parsed.rows.length) return { headers: [], rows: [] };
    return { headers: parsed.headers ?? [], rows: parsed.rows };
  } catch {
    return { headers: [], rows: [] };
  }
}

export function snapshotFromGrid(
  headers: string[],
  dataRows: string[][],
  tabs: string[],
  sample: boolean,
  categoryHeaders: string[],
  categoryRows: string[][],
  walletHeaders: string[] = [],
  walletRows: string[][] = [],
  beneficiaryHeaders: string[] = [],
  beneficiaryRows: string[][] = [],
): LedgerSnapshot {
  const stored = dataRows.map((cells) => rowFromCells(headers, cells));
  const parsed = parseLedger(withRowNumbers(stored));
  return {
    rows: parsed.rows,
    issues: parsed.issues,
    schema: validateSheet({ tabs, headers, categoryHeaders }),
    categories: categoriesFromSheet(categoryHeaders, categoryRows),
    wallets: walletsFromSheet(walletHeaders, walletRows),
    beneficiaries: beneficiariesFromSheet(beneficiaryHeaders, beneficiaryRows),
    syncedAt: new Date(),
    isSample: sample,
  };
}

function storedToCells(row: StoredRow): string[] {
  return TRANSACTION_HEADERS.map((header) => row[header]);
}

function rowFromCells(headers: string[], cells: string[]): StoredRow {
  const value = (name: keyof StoredRow) => {
    const index = headers.indexOf(name);
    return index >= 0 ? String(cells[index] ?? "") : "";
  };
  return {
    transaction_id: value("transaction_id"),
    date: value("date"),
    type: value("type"),
    amount: value("amount"),
    category_l1: value("category_l1"),
    category_l2: value("category_l2"),
    item_name: value("item_name"),
    notes: value("notes"),
    wallet_id: value("wallet_id"),
    beneficiary: value("beneficiary"),
  };
}

function writeStored(rows: StoredRow[], sample: boolean) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows, sample }));
}

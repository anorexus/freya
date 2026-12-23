import { beneficiariesFromSheet } from './beneficiaries';
import type { BeneficiaryOption } from './beneficiaries';
import { CATEGORIES, categoriesFromSheet } from './categories';
import type { CategoryOption } from './categories';
import { allowancesFromPeople, plansFromSheet, recurringFromSheet, paymentsFromSheet, withPayments, budgetPlans } from './plans';
import { budgetMonthsFromSheet, budgetsFromSheet, monthKey } from './budgets';
import type { PlanRecord } from './plans';
import { walletsFromSheet } from './wallets';
import type { WalletOption } from './wallets';
import { CATEGORY_HEADERS, SHEET_TABS, TRANSACTION_HEADERS, validateSheet } from '../domain/contract';
import type { SchemaCheck } from '../domain/contract';
import { buildSeed } from "../domain/seed";
import { newTransactionId, storedAmount, todayISO } from "../domain/money";
import { parseLedger, withRowNumbers } from "../domain/parse";
import type { NewTransaction, ParsedRow, RowIssue, StoredRow } from "../domain/types";

const STORAGE_KEY = "freya.ledger.v2";
const CATEGORY_KEY = "freya.categories.v1";
const SIMULATION_KEY = "freya.simulation.v1";
const MONTH_START_KEY = "freya.monthStartDay.v1";
const INCOME_KEY = "freya.projectedIncome.v1";
const EXTRAS_KEY = "freya.projectedExtras.v1";
const EXPENSES_KEY = "freya.projectedExpenses.v1";
const SAVINGS_KEY = "freya.includeSavings.v1";

let calendarMonth = false;

/** The simulation reads in calendar months; the real ledger keeps the payday cycle. */
export function setCalendarMonth(on: boolean) {
  calendarMonth = on;
}

export function monthStartDay(): number {
  if (calendarMonth) {return 1;}
  try {
    const day = Number(localStorage.getItem(MONTH_START_KEY));
    if (!Number.isInteger(day) || day < 1 || day > 28) {return 25;}
    return day;
  } catch {
    return 25;
  }
}

export function setMonthStartDay(day: number) {
  const next = Math.trunc(Number(day));
  if (!Number.isInteger(next) || next < 1 || next > 28) {return;}
  localStorage.setItem(MONTH_START_KEY, String(next));
}

/** Whether free to spend counts savings wallets. Kept on this device. */
export function includeSavings(): boolean {
  try {
    return localStorage.getItem(SAVINGS_KEY) === "1";
  } catch {
    return false;
  }
}

export function setIncludeSavings(on: boolean) {
  localStorage.setItem(SAVINGS_KEY, on ? "1" : "0");
}

/** Monthly income typed for the projection; null means use the 12-month median. */
export function projectedIncome(): number | null {
  try {
    const amount = Number(localStorage.getItem(INCOME_KEY));
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  } catch {
    return null;
  }
}

// shortcut: kept on this device only, move to a sheet tab if the projection must match across devices.
export function setProjectedIncome(amount: number | null) {
  if (amount === null) {localStorage.removeItem(INCOME_KEY);}
  else {localStorage.setItem(INCOME_KEY, String(amount));}
}

/** Yearly income on top of salary, such as THR; `month` is 1-12. */
export type ExtraIncome = { name: string; month: number; amount: number };

export function projectedExtras(): Array<ExtraIncome> {
  try {
    const saved = JSON.parse(localStorage.getItem(EXTRAS_KEY) || "[]") as Array<ExtraIncome>;
    return saved.filter((item) => typeof item.name === "string" && item.month >= 1 && item.month <= 12 && item.amount > 0);
  } catch {
    return [];
  }
}

export function setProjectedExtras(extras: Array<ExtraIncome>) {
  localStorage.setItem(EXTRAS_KEY, JSON.stringify(extras));
}

/** What the projection takes as monthly spending: the planner, or the average of the last 6 or 12 months. */
export type ExpenseBasis = "planned" | "6" | "12";

export function projectedExpenses(): ExpenseBasis {
  try {
    const saved = localStorage.getItem(EXPENSES_KEY);
    return saved === "6" || saved === "12" ? saved : "planned";
  } catch {
    return "planned";
  }
}

export function setProjectedExpenses(basis: ExpenseBasis) {
  localStorage.setItem(EXPENSES_KEY, basis);
}

export type LedgerSnapshot = {
  rows: Array<ParsedRow>;
  issues: Array<RowIssue>;
  schema: SchemaCheck;
  categories: Array<CategoryOption>;
  wallets: Array<WalletOption>;
  beneficiaries: Array<BeneficiaryOption>;
  plans: Array<PlanRecord>;
  syncedAt: Date;
  isSample: boolean;
};

export function loadSnapshot(): LedgerSnapshot {
  const stored = readStored();
  return snapshotFrom(stored.rows, stored.sample);
}

export function dropTransaction(current: Array<StoredRow>, transactionId: string): Array<StoredRow> {
  return current.filter((row) => row.transaction_id !== transactionId);
}

/** Replaces one line. Other lines that share the transaction id stay. */
export function replaceTransactionRow(current: Array<StoredRow>, transactionId: string, index: number, next: StoredRow): Array<StoredRow> {
  const row = current[index];
  if (!row || row.transaction_id !== transactionId) {throw new Error("This transaction isn't in your ledger anymore. Sync and try again.");}
  const copy = current.slice();
  copy[index] = next;
  return copy;
}

const kept = replaceTransactionRow(
  [
    { transaction_id: "same", date: "", type: "EXPENSE", amount: "-50", category_l1: "Food", category_l2: "", item_name: "", notes: "", wallet_id: "", beneficiary: "" },
    { transaction_id: "same", date: "", type: "INCOME", amount: "60", category_l1: "Refund", category_l2: "", item_name: "", notes: "", wallet_id: "", beneficiary: "" },
  ],
  "same",
  1,
  { transaction_id: "same", date: "", type: "INCOME", amount: "70", category_l1: "Refund", category_l2: "", item_name: "", notes: "", wallet_id: "", beneficiary: "" },
);
if (kept.length !== 2 || kept[0].amount !== "-50" || kept[1].amount !== "70" || kept[1].transaction_id !== "same") {
  throw new Error("edit keeps the other line");
}

export function appendTransaction(current: Array<StoredRow>, input: NewTransaction, transactionId: string = input.transactionId ?? newTransactionId(input.date)): Array<StoredRow> {
  return [
    ...current,
    ...input.lines.map((line) => ({
      transaction_id: transactionId,
      date: input.date,
      type: input.type,
      amount: storedAmount(input.type, line.amount, line.signed),
      category_l1: line.categoryL1,
      category_l2: line.categoryL2 ?? "",
      item_name: line.itemName,
      notes: input.notes,
      wallet_id: input.walletId,
      beneficiary: input.beneficiary,
    })),
  ];
}

export function saveTransaction(current: Array<StoredRow>, input: NewTransaction): Array<StoredRow> {
  const next = appendTransaction(current, input);
  writeStored(next, false);
  return next;
}

export function readSimulation(revision: string, fallback: Array<StoredRow>): Array<StoredRow> {
  try {
    const raw = localStorage.getItem(SIMULATION_KEY);
    if (!raw) {return fallback;}
    const parsed = JSON.parse(raw) as { revision?: string; rows?: Array<StoredRow> };
    if (parsed.revision !== revision || !Array.isArray(parsed.rows)) {return fallback;}
    return parsed.rows;
  } catch {
    return fallback;
  }
}

export function writeSimulation(revision: string, rows: Array<StoredRow>) {
  localStorage.setItem(SIMULATION_KEY, JSON.stringify({ revision, rows }));
}

export function replaceLedger(rows: Array<StoredRow>, sample: boolean) {
  writeStored(rows, sample);
}

export function readStored(): { rows: Array<StoredRow>; sample: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = buildSeed(todayISO());
      writeStored(seeded, true);
      return { rows: seeded, sample: true };
    }
    const parsed = JSON.parse(raw) as { rows?: Array<StoredRow>; sample?: boolean } | Array<StoredRow>;
    if (Array.isArray(parsed)) {return { rows: parsed, sample: false };}
    return { rows: parsed.rows ?? [], sample: Boolean(parsed.sample) };
  } catch {
    return { rows: [], sample: false };
  }
}

export function writeCategoryCache(headers: Array<string>, rows: Array<string>[]) {
  if (!rows.length) {return;}
  localStorage.setItem(CATEGORY_KEY, JSON.stringify({ headers, rows }));
}

export function snapshotFrom(rows: Array<StoredRow>, sample: boolean): LedgerSnapshot {
  const cached = readCategoryCache();
  const snapshot = snapshotFromGrid(
    [...TRANSACTION_HEADERS],
    rows.map(storedToCells),
    [...SHEET_TABS],
    sample,
    cached.headers.length ? cached.headers : [...CATEGORY_HEADERS],
    cached.rows,
  );
  return cached.rows.length ? snapshot : { ...snapshot, categories: CATEGORIES };
}

function readCategoryCache(): { headers: Array<string>; rows: Array<string>[] } {
  try {
    const parsed = JSON.parse(localStorage.getItem(CATEGORY_KEY) || "") as { headers?: Array<string>; rows?: Array<string>[] };
    if (!Array.isArray(parsed.rows) || !parsed.rows.length) {return { headers: [], rows: [] };}
    return { headers: parsed.headers ?? [], rows: parsed.rows };
  } catch {
    return { headers: [], rows: [] };
  }
}

export function snapshotFromGrid(
  headers: Array<string>,
  dataRows: Array<string>[],
  tabs: Array<string>,
  sample: boolean,
  categoryHeaders: Array<string>,
  categoryRows: Array<string>[],
  walletHeaders: Array<string> = [],
  walletRows: Array<string>[] = [],
  beneficiaryHeaders: Array<string> = [],
  beneficiaryRows: Array<string>[] = [],
  rowNumbers: Array<number> = [],
  planHeaders: Array<string> = [],
  planRows: Array<string>[] = [],
  recurringHeaders: Array<string> = [],
  recurringRows: Array<string>[] = [],
  paymentHeaders: Array<string> = [],
  paymentRows: Array<string>[] = [],
  budgetHeaders: Array<string> = [],
  budgetRows: Array<string>[] = [],
  budgetMonthHeaders: Array<string> = [],
  budgetMonthRows: Array<string>[] = [],
): LedgerSnapshot {
  const stored = dataRows.map((cells) => rowFromCells(headers, cells));
  const parsed = parseLedger(withRowNumbers(stored, rowNumbers));
  const categories = categoriesFromSheet(categoryHeaders, categoryRows);
  const beneficiaries = beneficiariesFromSheet(beneficiaryHeaders, beneficiaryRows);
  const budgets = budgetsFromSheet(budgetHeaders, budgetRows);
  return {
    rows: parsed.rows,
    issues: parsed.issues,
    schema: validateSheet({ tabs, headers, categoryHeaders }),
    categories,
    wallets: walletsFromSheet(walletHeaders, walletRows),
    beneficiaries,
    plans: [
      ...withPayments(
        [...plansFromSheet(planHeaders, planRows, beneficiaries), ...recurringFromSheet(recurringHeaders, recurringRows, beneficiaries)],
        paymentsFromSheet(paymentHeaders, paymentRows),
      ),
      ...budgetPlans(budgets, budgetMonthsFromSheet(budgetMonthHeaders, budgetMonthRows), monthKey(new Date(), monthStartDay())),
      ...allowancesFromPeople(beneficiaries),
    ],
    syncedAt: new Date(),
    isSample: sample,
  };
}

function storedToCells(row: StoredRow): Array<string> {
  return TRANSACTION_HEADERS.map((header) => row[header]);
}

function rowFromCells(headers: Array<string>, cells: Array<string>): StoredRow {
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

function writeStored(rows: Array<StoredRow>, sample: boolean) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows, sample }));
}

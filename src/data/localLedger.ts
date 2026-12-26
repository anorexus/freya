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
import { DEFAULT_PAYDAYS, setHolidayMoving, setPaydayOverrides } from "../../library/src/period.js";
import { newTransactionId, storedAmount, todayISO } from "../domain/money";
import { placeRows } from "../domain/placeRows";
import { parseAmount, parseLedger, withRowNumbers } from "../domain/parse";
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
  saveSetting("month_start_day", String(next));
}

const UNSYNCED_KEY = "freya.settingsUnsynced.v1";

/** `Settings` tab key to the device key that caches it. */
const SETTINGS = {
  include_savings: SAVINGS_KEY,
  projected_income: INCOME_KEY,
  projected_extras: EXTRAS_KEY,
  projected_expenses: EXPENSES_KEY,
  month_start_day: MONTH_START_KEY,
  payday_overrides: "freya.paydayOverrides.v1",
  holiday_moving: "freya.holidayMoving.v1",
  month_mode: "freya.monthMode.v1",
} as const;

function loadPaydayOverrides() {
  try {
    // A custom date starts on that date; only the payday cycle moves it.
    const fixed = customDate();
    setPaydayOverrides(fixed ? "{}" : localStorage.getItem(SETTINGS.payday_overrides) ?? "");
    setHolidayMoving(!fixed && holidayMoves());
  } catch {
    // No storage, so no overrides.
  }
}
loadPaydayOverrides();

/** Whether a start day after the 1st is a fixed date rather than a payday. */
export function customDate(): boolean {
  try {
    return localStorage.getItem(SETTINGS.month_mode) === "custom";
  } catch {
    return false;
  }
}

export function setCustomDate(on: boolean) {
  saveSetting("month_mode", on ? "custom" : "payday");
  loadPaydayOverrides();
}

/** `month` is `YYYY-MM`; a null day goes back to the automatic payday. */
export function setPaydayOverride(month: string, day: number | null) {
  let saved: Record<string, number> = {};
  try {
    saved = JSON.parse(localStorage.getItem(SETTINGS.payday_overrides) || DEFAULT_PAYDAYS) as Record<string, number>;
  } catch {
    // Unreadable text is replaced.
  }
  if (day === null) {delete saved[month];}
  else {saved[month] = day;}
  saveSetting("payday_overrides", JSON.stringify(saved));
  loadPaydayOverrides();
}

/** Whether payday moves earlier off weekends and national holidays. */
export function holidayMoves(): boolean {
  try {
    return localStorage.getItem(SETTINGS.holiday_moving) !== "0";
  } catch {
    return true;
  }
}

export function setHolidayMoves(on: boolean) {
  saveSetting("holiday_moving", on ? "1" : "0");
  loadPaydayOverrides();
}

/** Months with a payday set by hand, oldest first. */
export function paydayOverrides(): Array<[string, number]> {
  try {
    return Object.entries(JSON.parse(localStorage.getItem(SETTINGS.payday_overrides) || DEFAULT_PAYDAYS) as Record<string, number>).sort();
  } catch {
    return [];
  }
}

export type SettingKey = keyof typeof SETTINGS;

const settingKeys =Object.keys(SETTINGS) as Array<SettingKey>;
let settingListener: (() => void) | null = null;

export function onSettingChange(listener: (() => void) | null) {
  settingListener = listener;
}

function unsynced(): Array<SettingKey> {
  try {
    return JSON.parse(localStorage.getItem(UNSYNCED_KEY) || "[]") as Array<SettingKey>;
  } catch {
    return [];
  }
}

/** The simulation keeps its own projection, so the real salary never shows there or gets overwritten. */
function deviceKey(key: SettingKey, simulation = calendarMonth): string {
  return simulation && key.startsWith("projected_") ? `${SETTINGS[key]}.simulation` : SETTINGS[key];
}

if (deviceKey("projected_income", true) === INCOME_KEY || deviceKey("projected_income", false) !== INCOME_KEY || deviceKey("include_savings", true) !== SAVINGS_KEY) {
  throw new Error("settings: the simulation projection stays apart from the real one");
}

function saveSetting(key: SettingKey, value: string) {
  localStorage.setItem(deviceKey(key), value);
  // The simulation shares this device's other settings but never writes any to the ledger.
  if (calendarMonth) {return;}
  localStorage.setItem(UNSYNCED_KEY, JSON.stringify([...new Set([...unsynced(), key])]));
  settingListener?.();
}

/** Settings changed here that the ledger does not have yet. */
export function unsyncedSettings(): Array<{ key: SettingKey; value: string }> {
  return unsynced().map((key) => ({ key, value: localStorage.getItem(SETTINGS[key]) ?? "" }));
}

export function markSettingsSynced(written: Array<{ key: SettingKey; value: string }>) {
  // A value changed again while it was being written stays unsynced.
  const done = new Set(written.filter(({ key, value }) => localStorage.getItem(SETTINGS[key]) === value).map(({ key }) => key));
  localStorage.setItem(UNSYNCED_KEY, JSON.stringify(unsynced().filter((key) => !done.has(key))));
}

/** What a sync takes from the ledger, and what this device still has to write to it. */
export function mergeSettings(sheet: Map<string, string>, local: Array<SettingKey>, pending: Array<SettingKey>) {
  return {
    take: settingKeys.filter((key) => sheet.has(key) && !pending.includes(key)),
    give: [...new Set([...pending, ...local.filter((key) => !sheet.has(key))])],
  };
}

/** Rows of the `Settings` tab, header row first. */
export function applySheetSettings(grid: Array<Array<string>>) {
  const headers = (grid[0] ?? []).map((cell) => cell.trim().toLowerCase());
  const keyColumn = headers.indexOf("key");
  const valueColumn = headers.indexOf("value");
  const rows = keyColumn < 0 || valueColumn < 0 ? [] : grid.slice(1);
  const sheet = new Map(rows.map((row) => [(row[keyColumn] ?? "").trim(), row[valueColumn] ?? ""]));
  const { take, give } = mergeSettings(sheet, settingKeys.filter((key) => localStorage.getItem(SETTINGS[key]) !== null), unsynced());
  for (const key of take) {localStorage.setItem(SETTINGS[key], sheet.get(key) ?? "");}
  localStorage.setItem(UNSYNCED_KEY, JSON.stringify(give));
  loadPaydayOverrides();
}

{
  const merged = mergeSettings(new Map([["include_savings", "1"], ["projected_income", "5"]]), ["include_savings", "projected_expenses"], ["projected_income"]);
  if (merged.take.join() !== "include_savings" || merged.give.join() !== "projected_income,projected_expenses") {
    throw new Error("settings: the ledger wins, except over an unsaved change; what it lacks is copied up");
  }
}

/** Whether free to spend counts savings wallets. */
export function includeSavings(): boolean {
  try {
    return localStorage.getItem(SAVINGS_KEY) === "1";
  } catch {
    return false;
  }
}

export function setIncludeSavings(on: boolean) {
  saveSetting("include_savings", on ? "1" : "0");
}

const WORTH_INVESTMENTS_KEY = "freya.worthInvestments.v1";

/** Whether the net worth card adds investments. A view choice of this device, so it stays out of the ledger's settings. */
export function worthWithInvestments(): boolean {
  try {
    return localStorage.getItem(WORTH_INVESTMENTS_KEY) === "1";
  } catch {
    return false;
  }
}

export function setWorthWithInvestments(on: boolean) {
  try {
    localStorage.setItem(WORTH_INVESTMENTS_KEY, on ? "1" : "0");
  } catch { /* the choice lasts until the page closes */ }
}

/** Monthly income typed for the projection; null means use the 12-month median. */
export function projectedIncome(): number | null {
  try {
    const amount = Number(localStorage.getItem(deviceKey("projected_income")));
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  } catch {
    return null;
  }
}

export function setProjectedIncome(amount: number | null) {
  saveSetting("projected_income", amount === null ? "" : String(amount));
}

/** Yearly income on top of salary, such as THR; `month` is 1-12. */
export type ExtraIncome = { name: string; month: number; amount: number };

export function projectedExtras(): Array<ExtraIncome> {
  try {
    const saved = JSON.parse(localStorage.getItem(deviceKey("projected_extras")) || "[]") as Array<ExtraIncome>;
    return saved.filter((item) => typeof item.name === "string" && item.month >= 1 && item.month <= 12 && item.amount > 0);
  } catch {
    return [];
  }
}

export function setProjectedExtras(extras: Array<ExtraIncome>) {
  saveSetting("projected_extras", JSON.stringify(extras));
}

/** What the projection takes as monthly spending: the planner, the average of the last 6 or 12 months, or a typed amount, saved as `custom:<amount>`. */
export type ExpenseBasis = "planned" | "6" | "12" | number;

export function projectedExpenses(): ExpenseBasis {
  try {
    const saved = localStorage.getItem(deviceKey("projected_expenses"));
    if (saved === "6" || saved === "12") {return saved;}
    const amount = saved?.startsWith("custom:") ? Number(saved.slice(7)) : 0;
    return Number.isFinite(amount) && amount > 0 ? amount : "planned";
  } catch {
    return "planned";
  }
}

export function setProjectedExpenses(basis: ExpenseBasis) {
  saveSetting("projected_expenses", typeof basis === "number" ? `custom:${basis}` : basis);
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

/** Rewrites an edited transaction in place, and adds or drops lines only where the edit needs it. */
export function replaceTransaction(current: Array<StoredRow>, transactionId: string, next: Array<StoredRow>, rowNumber?: number): Array<StoredRow> {
  const place = placeRows(
    current.map((row, index) => ({ rowNumber: index + 2, transactionId: row.transaction_id, type: row.type.trim(), amount: parseAmount(row.amount) })),
    transactionId,
    next.map((row) => ({ type: row.type, amount: Number(row.amount) })),
    rowNumber,
  );
  const rows = current.slice();
  for (const { rowNumber: at, index } of place.updates) {rows[at - 2] = next[index];}
  const removed = new Set(place.removed);
  return [...rows.filter((_, index) => !removed.has(index + 2)), ...place.added.map((index) => next[index])];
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
      beneficiary: line.beneficiary ?? input.beneficiary,
      quantity: line.quantity ?? "",
      unit_price: line.unitPrice ?? "",
      discount: line.discount ?? "",
    })),
  ];
}

export function saveTransaction(current: Array<StoredRow>, input: NewTransaction, transactionId?: string): Array<StoredRow> {
  const next = appendTransaction(current, input, transactionId);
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
  return TRANSACTION_HEADERS.map((header) => row[header] ?? "");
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
    quantity: value("quantity"),
    unit_price: value("unit_price"),
    discount: value("discount"),
  };
}

function writeStored(rows: Array<StoredRow>, sample: boolean) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows, sample }));
}

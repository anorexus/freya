import { netting } from "../../library/src/expense.js";
import { activeMonth, periodForMonth, utcDay } from "../../library/src/period.js";
import { parseLedgerStamp } from "../domain/money";

export const BUDGET_HEADERS = ["budget_id", "name", "category_l1", "category_l2", "active", "amount", "frequency"] as const;
export const BUDGET_MONTH_HEADERS = ["budget_id", "month", "amount", "note"] as const;

export type BudgetRecord = {
  budgetId: string;
  name: string;
  category: string;
  categoryL2: string;
  active: boolean;
  frequency: string;
};

export type BudgetMonthRecord = { budgetId: string; month: string; amount: number; note: string };

const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

/** Budget ids are never reused, so pass every id already on the sheet. */
export function newBudgetId(taken: ReadonlySet<string>): string {
  let id = "";
  do {
    id = `bg-${Array.from({ length: 4 }, () => ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)]).join("")}`;
  } while (taken.has(id));
  return id;
}

/** The payday month a date belongs to, as `YYYY-MM`. */
export function monthKey(date: Date, startDay = 25): string {
  const month = activeMonth(date, startDay);
  return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [year, index] = month.split("-").map(Number);
  const date = new Date(year, index - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** The month's row, else the latest earlier row, else none. */
export function budgetAmountFor(rows: ReadonlyArray<BudgetMonthRecord>, budgetId: string, month: string): number | undefined {
  let found: BudgetMonthRecord | undefined;
  for (const row of rows) {
    if (row.budgetId === budgetId && row.month <= month && (!found || row.month >= found.month)) {found = row;}
  }
  return found?.amount;
}

/** One row per budget and month. An unchanged amount adds no row. */
export function upsertBudgetMonth(rows: Array<BudgetMonthRecord>, next: BudgetMonthRecord): Array<BudgetMonthRecord> {
  const index = rows.findIndex((row) => row.budgetId === next.budgetId && row.month === next.month);
  if (index >= 0) {return rows.map((row, at) => at === index ? { ...next, note: next.note || row.note } : row);}
  if (budgetAmountFor(rows, next.budgetId, next.month) === next.amount) {return rows;}
  return [...rows, next];
}

type SpendRow = { date: Date | string; type: string; amount: number; signed?: number; category_l1: string; category_l2?: string; transaction_id?: string };

/** Expense in that payday month under the budget's category, refunds netted. Transfers stay out, and so do `skip` receipts, which paid a bill or one-time plan. Never stored. */
export function spentFor(budget: { category: string; categoryL2: string }, month: string, transactions: ReadonlyArray<SpendRow>, startDay = 25, skip: ReadonlySet<string> = new Set()): number {
  const [year, index] = month.split("-").map(Number);
  const { start, end } = periodForMonth(year, index - 1, startDay);
  const settled = netting(transactions);
  return transactions.reduce((sum, row, at) => {
    if (settled.type[at] !== "EXPENSE" || row.category_l1 !== budget.category) {return sum;}
    if (row.transaction_id && skip.has(row.transaction_id)) {return sum;}
    if (budget.categoryL2 && row.category_l2 !== budget.categoryL2) {return sum;}
    const date = row.date instanceof Date ? row.date : new Date(`${row.date}T00:00:00`);
    if (Number.isNaN(date.getTime()) || utcDay(date) < utcDay(start) || utcDay(date) > utcDay(end)) {return sum;}
    return sum + settled.spend[at];
  }, 0);
}

type MonthlyBudget = { kind: string; id: string; amount: number; active?: boolean; history?: Array<BudgetMonthRecord> };

/**
 * Plans as they stood in `month`: each budget takes that month's amount and drops out when it has none.
 * A stopped budget only shows in months before `current`. Budgets with no history keep their one amount.
 */
export function plansForMonth<T extends MonthlyBudget>(plans: ReadonlyArray<T>, month: string, current: string): Array<T> {
  return plans.flatMap((plan) => {
    if (plan.kind !== "budget" || !plan.history) {return [plan];}
    const amount = budgetAmountFor(plan.history, plan.id, month);
    if (!amount || (plan.active === false && month >= current)) {return [];}
    return [{ ...plan, amount }];
  });
}

function cell(headers: Array<string>, row: Array<string>, name: string): string {
  const index = headers.findIndex((header) => String(header).trim().toLowerCase() === name);
  return index < 0 ? "" : String(row[index] ?? "").trim();
}

/** Sheets may turn a typed `2026-12` into a date cell. */
function monthCell(raw: string): string {
  if (/^\d{4}-\d{2}$/.test(raw)) {return raw;}
  const { date } = parseLedgerStamp(raw);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 7) : "";
}

export function budgetsFromSheet(headers: Array<string>, rows: Array<string>[]): Array<BudgetRecord> {
  return rows.flatMap((row) => {
    const budgetId = cell(headers, row, "budget_id");
    const category = cell(headers, row, "category_l1");
    if (!budgetId || !category) {return [];}
    const categoryL2 = cell(headers, row, "category_l2");
    return [{
      budgetId,
      name: cell(headers, row, "name") || categoryL2 || category,
      category,
      categoryL2,
      active: cell(headers, row, "active").toUpperCase() !== "FALSE",
      frequency: (cell(headers, row, "frequency") || "monthly").toLowerCase(),
    }];
  });
}

export function budgetMonthsFromSheet(headers: Array<string>, rows: Array<string>[]): Array<BudgetMonthRecord> {
  return rows.flatMap((row) => {
    const budgetId = cell(headers, row, "budget_id");
    const month = monthCell(cell(headers, row, "month"));
    const raw = cell(headers, row, "amount");
    const amount = Math.abs(Number(raw.replaceAll(",", "")));
    if (!budgetId || !month || raw === "" || !Number.isFinite(amount)) {return [];}
    return [{ budgetId, month, amount, note: cell(headers, row, "note") }];
  });
}

/**
 * What the Budgets rows still need: an id, an `active` flag, and a first month for any old `amount`.
 * Grids include the header row, so index + 1 is the sheet row. The old amount cell is never touched.
 */
export function planBudgetMigration(budgetGrid: Array<string>[], monthGrid: Array<string>[], firstMonth: (category: string, categoryL2: string) => string) {
  const headers = budgetGrid[0] ?? [];
  const existing = budgetMonthsFromSheet(monthGrid[0] ?? [], monthGrid.slice(1));
  const taken = new Set([...existing.map((row) => row.budgetId), ...budgetGrid.slice(1).map((row) => cell(headers, row ?? [], "budget_id"))]);
  const cells: Array<{ rowNumber: number; header: "budget_id" | "active"; value: string }> = [];
  const months: Array<BudgetMonthRecord> = [];
  budgetGrid.slice(1).forEach((row = [], index) => {
    const category = cell(headers, row, "category_l1");
    if (!category) {return;}
    let budgetId = cell(headers, row, "budget_id");
    if (!budgetId) {
      budgetId = newBudgetId(taken);
      taken.add(budgetId);
      cells.push({ rowNumber: index + 2, header: "budget_id", value: budgetId });
    }
    if (!cell(headers, row, "active")) {cells.push({ rowNumber: index + 2, header: "active", value: "TRUE" });}
    const raw = cell(headers, row, "amount");
    const amount = Math.abs(Number(raw.replaceAll(",", "")));
    if (!raw || !amount || existing.some((item) => item.budgetId === budgetId)) {return;}
    months.push({ budgetId, month: firstMonth(category, cell(headers, row, "category_l2")), amount, note: "" });
  });
  return { cells, months };
}

{
  const rows: Array<BudgetMonthRecord> = [{ budgetId: "bg-aaaa", month: "2026-10", amount: 100, note: "" }, { budgetId: "bg-aaaa", month: "2026-12", amount: 300, note: "" }];
  const amounts = ["2026-09", "2026-10", "2026-11", "2026-12", "2027-03"].map((month) => budgetAmountFor(rows, "bg-aaaa", month));
  if (amounts.join() !== ",100,100,300,300") {throw new Error("budget amount: exact month, carry forward, none before the first row");}
  const once = upsertBudgetMonth(rows, { budgetId: "bg-aaaa", month: "2027-01", amount: 500, note: "" });
  const twice = upsertBudgetMonth(once, { budgetId: "bg-aaaa", month: "2027-01", amount: 700, note: "" });
  if (twice.length !== 3 || twice[2].amount !== 700 || twice[1].amount !== 300 || upsertBudgetMonth(rows, { ...rows[1], month: "2027-01" }) !== rows) {
    throw new Error("budget months keep one row per month and add none when nothing changes");
  }
  const spend = [
    { date: new Date(2026, 11, 3), type: "EXPENSE", amount: 40, category_l1: "Food", category_l2: "Coffee" },
    { date: new Date(2026, 11, 4), type: "EXPENSE", amount: 10, category_l1: "Food", category_l2: "Lunch" },
    { date: new Date(2026, 11, 4), type: "TRANSFER", amount: 90, category_l1: "Food" },
    { date: new Date(2026, 9, 3), type: "EXPENSE", amount: 70, category_l1: "Food" },
  ];
  if (spentFor({ category: "Food", categoryL2: "" }, "2026-12", spend) !== 50 || spentFor({ category: "Food", categoryL2: "Coffee" }, "2026-12", spend) !== 40) {
    throw new Error("spent counts that month's expenses in the category");
  }
  if (spentFor({ category: "Food", categoryL2: "" }, "2026-12", [...spend, { ...spend[0], amount: 900, transaction_id: "fy-plan" }], 25, new Set(["fy-plan"])) !== 50) {
    throw new Error("a receipt that paid a one-time plan stays out of the budget");
  }
  const budget = { kind: "budget", id: "bg-aaaa", amount: 0, active: false, history: rows };
  if (plansForMonth([budget], "2026-11", "2026-12")[0]?.amount !== 100 || plansForMonth([budget], "2026-12", "2026-12").length !== 0) {
    throw new Error("a stopped budget keeps its past months only");
  }
  const migrated = planBudgetMigration([["name", "category_l1", "amount"], ["Food", "Food", "500"]], [], () => "2026-03");
  if (migrated.cells.length !== 2 || migrated.months[0]?.month !== "2026-03" || migrated.months[0].amount !== 500) {
    throw new Error("an old budget row gets an id, active, and a first month");
  }
}

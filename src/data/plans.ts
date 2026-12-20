import { activeMonth } from "../../library/src/period.js";
import { newPlanId, parseLedgerStamp } from "../domain/money";
import { monthKey, upsertBudgetMonth, budgetAmountFor, type BudgetMonthRecord, type BudgetRecord } from "./budgets";

/** Columns a writer needs; the sheet's own order wins, missing ones are appended. */
export const PLAN_HEADERS = ["plan_id", "name", "amount", "date", "category_l1", "category_l2", "beneficiary", "biller"] as const;
export const RECURRING_HEADERS = ["plan_id", "name", "amount", "frequency", "every", "category_l1", "category_l2", "beneficiary", "biller"] as const;
export const PAYMENT_HEADERS = ["plan_id", "period", "due_date", "expected_amount", "status", "transaction_id"] as const;

export type PaymentRecord = {
  planId: string;
  period: string;
  dueDate: string;
  expectedAmount: number;
  status: "pending" | "paid" | "skipped";
  transactionId: string;
};

export type PlanKind = "once" | "recurring" | "budget" | "allowance";

export type PlanRecord = {
  id: string;
  kind: PlanKind;
  name: string;
  amount: number;
  category: string;
  categoryL2: string;
  personId: string;
  frequency: string;
  every: string;
  date: string;
  /** Legacy cells, read only for migration. Payments is the record. */
  paidMonth: string;
  transactionId: string;
  rowNumber: number;
  planId?: string;
  payments?: Array<PaymentRecord>;
  /** Budgets only: amounts by month. Without it the one `amount` covers every month. */
  history?: Array<BudgetMonthRecord>;
  active?: boolean;
  /** Set while saving a budget: the month the new amount starts. */
  fromMonth?: string;
  walletId?: string;
  /** Set when the plan name is a known biller. */
  biller?: string;
  /** Beneficiary name, for plans paid from an allowance. */
  beneficiary?: string;
};

export type PlanDraft = {
  id?: string;
  kind: PlanKind;
  /** One-time and recurring plans draw from a budget category or a beneficiary's allowance. */
  owner?: "budget" | "allowance";
  amount: string;
  name: string;
  categoryL1: string;
  categoryL2: string;
  personId: string;
  frequency: string;
  weekday: string;
  date: string;
  walletId?: string;
  biller?: string;
  fromMonth?: string;
};

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

type PersonRef = { id: string; name: string };

function personIdFor(people: Array<PersonRef>, label: string): string {
  const name = label.trim().toLowerCase();
  return name ? people.find((person) => person.name.trim().toLowerCase() === name)?.id ?? "" : "";
}

export function paysFromAllowance(draft: Pick<PlanDraft, "kind" | "owner">): boolean {
  return draft.kind === "allowance" || ((draft.kind === "once" || draft.kind === "recurring") && draft.owner === "allowance");
}

export function planIssue(draft: PlanDraft): string {
  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) {return "Enter an amount.";}
  if ((draft.kind === "once" || draft.kind === "recurring") && !draft.name.trim()) {return "Enter a name.";}
  if (draft.kind !== "allowance" && !draft.categoryL1) {return "Choose a category.";}
  if (paysFromAllowance(draft) && !draft.personId) {return "Choose a beneficiary.";}
  return "";
}

if (planIssue({ kind: "once", amount: "", name: "Netflix", categoryL1: "", categoryL2: "", personId: "", frequency: "daily", weekday: "Thursday", date: "2026-11-26" }) !== "Enter an amount.") {
  throw new Error("a blank amount cannot save");
}
if (planIssue({ kind: "budget", amount: "50000", name: "", categoryL1: "", categoryL2: "", personId: "", frequency: "monthly", weekday: "Thursday", date: "2026-11-26" }) !== "Choose a category.") {
  throw new Error("a budget needs a category");
}
if (planIssue({ kind: "once", amount: "50000", name: "Netflix", categoryL1: "", categoryL2: "", personId: "", frequency: "daily", weekday: "Thursday", date: "2026-11-26" }) !== "Choose a category.") {
  throw new Error("a one-time plan needs a category");
}

export function everyFromDraft(draft: PlanDraft): string {
  if (draft.frequency === "daily") {return "";}
  if (draft.frequency === "weekly") {return draft.weekday.trim().toLowerCase();}
  const date = dateFromIso(draft.date);
  if (draft.frequency === "annually") {
    return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
  return String(date.getDate());
}

if (everyFromDraft({ kind: "recurring", amount: "1", name: "Rent", categoryL1: "", categoryL2: "", personId: "", frequency: "weekly", weekday: "Thursday", date: "2026-11-26" }) !== "thursday") {
  throw new Error("weekly every is the weekday");
}
if (everyFromDraft({ kind: "recurring", amount: "1", name: "Rent", categoryL1: "", categoryL2: "", personId: "", frequency: "annually", weekday: "Thursday", date: "2026-11-26" }) !== "11-26") {
  throw new Error("annual every is month and day");
}

export function draftFromPlan(plan: PlanRecord): PlanDraft {
  const date = plan.date || dateFromEvery(plan.frequency, plan.every);
  const weekday = plan.frequency === "weekly"
    ? titleCase(plan.every || "thursday")
    : WEEKDAYS[dateFromIso(date).getDay()].replace(/^\w/, (letter) => letter.toUpperCase());
  return {
    id: plan.id,
    kind: plan.kind,
    owner: plan.personId ? "allowance" : "budget",
    amount: plan.amount ? String(plan.amount) : "",
    name: plan.kind === "once" || plan.kind === "recurring" ? plan.name : "",
    categoryL1: plan.category,
    categoryL2: plan.categoryL2,
    personId: plan.personId,
    frequency: plan.frequency || "monthly",
    weekday,
    date,
    walletId: plan.walletId || "",
    biller: plan.biller || "",
  };
}

function ordinal(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) {return `${day}th`;}
  return `${day}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ?? "th"}`;
}

if (ordinal(1) !== "1st" || ordinal(22) !== "22nd" || ordinal(11) !== "11th" || ordinal(25) !== "25th" || ordinal(31) !== "31st") {
  throw new Error("ordinal suffixes");
}

export function planWhen(plan: PlanRecord): string {
  if (plan.kind === "budget" || plan.kind === "allowance" || plan.kind === "recurring") {
    if (plan.frequency === "daily") {return "Every day";}
    if (plan.frequency === "weekly") {return `Every ${titleCase(plan.every || "day")}`;}
    if (plan.frequency === "annually") {
      const [month, day] = (plan.every || "").split("-").map(Number);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return `Every ${day} ${new Date(2000, month - 1, 1).toLocaleDateString("en-GB", { month: "short" })}`;
      }
      return plan.every || "Annually";
    }
    if (/^\d{1,2}$/.test(plan.every)) {return `Every ${ordinal(Number(plan.every))}`;}
    if (plan.every) {return `Day ${plan.every}`;}
    if (plan.kind === "budget") {return "Monthly";}
  }
  if (!plan.date) {return "";}
  return dateFromIso(plan.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function plansFromSheet(headers: Array<string>, rows: Array<string>[], people: Array<PersonRef> = []): Array<PlanRecord> {
  return rows.flatMap((row, index) => {
    const name = cell(headers, row, "name");
    const amount = money(cell(headers, row, "amount"));
    if (!name && !amount) {return [];}
    return [{
      id: cell(headers, row, "plan_id") || `plan-${index + 2}`,
      planId: cell(headers, row, "plan_id"),
      kind: "once" as const,
      name: name || "Plan",
      amount,
      category: cell(headers, row, "category_l1"),
      categoryL2: cell(headers, row, "category_l2"),
      personId: personIdFor(people, cell(headers, row, "beneficiary")),
      beneficiary: cell(headers, row, "beneficiary"),
      biller: cell(headers, row, "biller"),
      frequency: "",
      every: "",
      date: isoDay(cell(headers, row, "date")),
      paidMonth: cell(headers, row, "paid_month"),
      transactionId: cell(headers, row, "transaction_id"),
      rowNumber: index + 2,
    }];
  });
}

export function recurringFromSheet(headers: Array<string>, rows: Array<string>[], people: Array<PersonRef> = []): Array<PlanRecord> {
  return rows.flatMap((row, index) => {
    const name = cell(headers, row, "name");
    const amount = money(cell(headers, row, "amount"));
    if (!name && !amount) {return [];}
    const frequency = (cell(headers, row, "frequency") || "monthly").toLowerCase();
    return [{
      id: cell(headers, row, "plan_id") || `recurring-${index + 2}`,
      planId: cell(headers, row, "plan_id"),
      kind: "recurring" as const,
      name: name || "Recurring",
      amount,
      category: cell(headers, row, "category_l1"),
      categoryL2: cell(headers, row, "category_l2"),
      personId: personIdFor(people, cell(headers, row, "beneficiary")),
      beneficiary: cell(headers, row, "beneficiary"),
      frequency,
      every: cell(headers, row, "every"),
      date: dateFromEvery(frequency, cell(headers, row, "every")),
      paidMonth: cell(headers, row, "paid_month"),
      transactionId: cell(headers, row, "transaction_id"),
      biller: cell(headers, row, "biller"),
      rowNumber: index + 2,
    }];
  });
}

export function budgetsFromCategories(categories: Array<{ type: string; l1: string; monthlyBudget?: number; budgetFrequency?: string; budgetEvery?: string; l2Budgets?: Array<{ l2: string; monthlyBudget: number; budgetFrequency: string; budgetEvery: string }> }>): Array<PlanRecord> {
  const budget = (l1: string, l2: string, amount: number, rawFrequency: string | undefined): PlanRecord => {
    const frequency = (rawFrequency || "monthly").toLowerCase();
    return {
      id: l2 ? `budget-${l1}-${l2}` : `budget-${l1}`,
      kind: "budget",
      name: l2 || l1,
      amount,
      category: l1,
      categoryL2: l2,
      personId: "",
      frequency,
      every: "",
      date: dateFromEvery(frequency, ""),
      paidMonth: "",
      transactionId: "",
      rowNumber: 0,
    };
  };
  return categories.flatMap((category) => {
    if (category.type !== "EXPENSE") {return [];}
    const own = category.monthlyBudget && category.monthlyBudget > 0
      ? [budget(category.l1, "", category.monthlyBudget, category.budgetFrequency)]
      : [];
    const subs = (category.l2Budgets ?? []).map((sub) => budget(category.l1, sub.l2, sub.monthlyBudget, sub.budgetFrequency));
    return [...own, ...subs];
  });
}

/** Sheet budgets as plan records. `amount` is the given month's, 0 when it has none. */
export function budgetPlans(budgets: Array<BudgetRecord>, months: Array<BudgetMonthRecord>, month: string): Array<PlanRecord> {
  return budgets.map((budget) => ({
    id: budget.budgetId,
    kind: "budget" as const,
    name: budget.name,
    amount: budgetAmountFor(months, budget.budgetId, month) ?? 0,
    category: budget.category,
    categoryL2: budget.categoryL2,
    personId: "",
    frequency: budget.frequency,
    every: "",
    date: dateFromEvery(budget.frequency, ""),
    paidMonth: "",
    transactionId: "",
    rowNumber: 0,
    active: budget.active,
    history: months.filter((row) => row.budgetId === budget.budgetId),
  }));
}

export function allowancesFromPeople(people: Array<{ id: string; name: string; monthlyAllowance?: number; allowanceFrequency?: string; allowanceEvery?: string }>): Array<PlanRecord> {
  return people.flatMap((person) => {
    if (person.name.trim().toLowerCase() === "self" || !(person.monthlyAllowance && person.monthlyAllowance > 0)) {return [];}
    const frequency = (person.allowanceFrequency || "monthly").toLowerCase();
    return [{
      id: `allowance-${person.id}`,
      kind: "allowance" as const,
      name: person.name,
      amount: person.monthlyAllowance,
      category: "",
      categoryL2: "",
      personId: person.id,
      frequency,
      every: person.allowanceEvery || "",
      date: dateFromEvery(frequency, person.allowanceEvery || ""),
      paidMonth: "",
      transactionId: "",
      rowNumber: 0,
    }];
  });
}

export type BudgetShift = { personId: string; beneficiary: string; category: string; categoryL2: string; delta: number };

function shiftKey(plan: PlanRecord): string {
  if (plan.kind !== "once" && plan.kind !== "recurring") {return "";}
  if (plan.personId) {return `a\0${plan.personId}`;}
  return plan.category ? `b\0${plan.category}\0${plan.categoryL2}` : "";
}

/**
 * How saving or deleting a one-time or recurring plan moves the budget it draws from:
 * the plan's amount is added to its category (or L2) budget, or to its beneficiary's allowance.
 * Editing shifts by the difference. shortcut: the raw amount is added whatever the plan's frequency; revisit if weekly or daily plans need monthly conversion.
 */
export function budgetShifts(previous: PlanRecord | null | undefined, next: PlanRecord | null): Array<BudgetShift> {
  const shifts = new Map<string, BudgetShift>();
  const add = (plan: PlanRecord | null | undefined, sign: number) => {
    const key = plan ? shiftKey(plan) : "";
    if (!plan || !key) {return;}
    const found = shifts.get(key) ?? { personId: plan.personId, beneficiary: plan.beneficiary ?? "", category: plan.category, categoryL2: plan.categoryL2, delta: 0 };
    found.delta += sign * plan.amount;
    shifts.set(key, found);
  };
  add(previous, -1);
  add(next, 1);
  return [...shifts.values()].filter((shift) => shift.delta !== 0);
}

{
  const base = { id: "x", kind: "once", name: "Lunch", amount: 100, category: "Food", categoryL2: "", personId: "", frequency: "", every: "", date: "", paidMonth: "", transactionId: "", rowNumber: 0 } as PlanRecord;
  const moved = budgetShifts(base, { ...base, amount: 150 });
  const swapped = budgetShifts(base, { ...base, category: "Bills", amount: 100 });
  if (moved.length !== 1 || moved[0].delta !== 50 || swapped.length !== 2 || budgetShifts(base, null)[0].delta !== -100) {
    throw new Error("budget shifts follow the difference between the old and new plan");
  }
}

/** Values keyed by sheet header, so writers follow whatever column order the sheet has. */
export function planValues(plan: PlanRecord): Record<string, string> {
  const recurring = plan.kind === "recurring";
  return {
    name: plan.name,
    amount: String(plan.amount),
    frequency: recurring ? plan.frequency || "monthly" : "",
    every: recurring ? plan.every : "",
    date: recurring ? "" : plan.date,
    category_l1: plan.category,
    category_l2: plan.categoryL2,
    beneficiary: plan.beneficiary ?? "",
    biller: plan.biller ?? "",
    plan_id: plan.planId ?? "",
  };
}

if (planValues({ ...recordFromDraft({ kind: "once", owner: "allowance", amount: "5", name: "Lunch", categoryL1: "", categoryL2: "", personId: "p1", frequency: "daily", weekday: "Thursday", date: "2026-11-26" }, [{ id: "p1", name: "Ayu" }]) }).beneficiary !== "Ayu") {
  throw new Error("an allowance-owned plan writes the beneficiary column");
}

export function recordFromDraft(draft: PlanDraft, people: Array<{ id: string; name: string }> = []): PlanRecord {
  const person = people.find((item) => item.id === draft.personId);
  const kind = draft.kind;
  const fromAllowance = paysFromAllowance(draft);
  const name = kind === "budget" ? (draft.categoryL2 || draft.categoryL1) : kind === "allowance" ? (person?.name || "Allowance") : draft.name.trim();
  return {
    id: draft.id || `${kind}-${Date.now()}`,
    kind,
    name,
    amount: Number(draft.amount) || 0,
    category: kind === "allowance" ? "" : draft.categoryL1,
    categoryL2: kind === "allowance" ? "" : draft.categoryL2,
    personId: fromAllowance ? draft.personId : "",
    beneficiary: fromAllowance ? person?.name ?? "" : "",
    frequency: kind === "once" ? "" : draft.frequency,
    every: kind === "once" ? "" : everyFromDraft(draft),
    date: draft.date,
    paidMonth: "",
    transactionId: "",
    rowNumber: 0,
    walletId: draft.walletId || "",
    biller: kind === "recurring" ? draft.biller || "" : "",
    ...(kind === "budget" && draft.fromMonth ? { fromMonth: draft.fromMonth } : {}),
  };
}

const allowanceOnce = recordFromDraft({ kind: "once", owner: "allowance", amount: "1", name: "Lunch", categoryL1: "Food", categoryL2: "", personId: "p1", frequency: "daily", weekday: "Thursday", date: "2026-11-26" }, [{ id: "p1", name: "Ayu" }]);
if (allowanceOnce.category !== "Food" || budgetShifts(null, allowanceOnce).some((shift) => !shift.personId) || allowanceOnce.beneficiary !== "Ayu" || allowanceOnce.personId !== "p1" || personIdFor([{ id: "p1", name: "Ayu" }], "ayu") !== "p1") {
  throw new Error("an allowance-owned plan moves only the allowance; its category is reference");
}
if (recordFromDraft({ kind: "allowance", amount: "50000", name: "", categoryL1: "Bills & Utilities", categoryL2: "", personId: "", frequency: "monthly", weekday: "Thursday", date: "2026-11-26" }).category !== "") {
  throw new Error("allowance plans keep no category");
}

function dateFromEvery(frequency: string, every: string): string {
  const now = new Date();
  if (frequency === "annually" && /^\d{2}-\d{2}$/.test(every)) {
    return `${now.getFullYear()}-${every}`;
  }
  if (frequency === "monthly" && /^\d{1,2}$/.test(every)) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${every.padStart(2, "0")}`;
  }
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function dateFromIso(iso: string): Date {
  const [year, month, day] = String(iso || "").split("-").map(Number);
  return Number.isFinite(year) ? new Date(year, (month || 1) - 1, day || 1) : new Date();
}

function titleCase(value: string): string {
  const text = value.trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}

function money(value: string): number {
  const amount = Number(String(value).replaceAll(",", ""));
  return Number.isFinite(amount) ? Math.abs(amount) : 0;
}

function cell(headers: Array<string>, row: Array<string>, name: string): string {
  const index = headers.findIndex((header) => header.trim().toLowerCase() === name);
  if (index < 0) {return "";}
  return String(row[index] ?? "").trim();
}

/** A budget with its amount changed from `month` on. */
export function budgetFrom(plan: PlanRecord, month: string, amount: number): PlanRecord {
  // A record with one amount for every month keeps it for the months before this one.
  const history = plan.history ?? [{ budgetId: plan.id, month: "2000-01", amount: plan.amount, note: "" }];
  return { ...plan, amount, history: upsertBudgetMonth(history, { budgetId: plan.id, month, amount, note: "" }) };
}

/** Applies budget shifts to the simulation's plan list, creating the budget or allowance row when it is missing. */
export function shiftedPlans(plans: Array<PlanRecord>, shifts: Array<BudgetShift>): Array<PlanRecord> {
  const next = [...plans];
  for (const shift of shifts) {
    const allowance = Boolean(shift.personId);
    const index = next.findIndex((plan) => allowance
      ? plan.kind === "allowance" && plan.personId === shift.personId
      : plan.kind === "budget" && plan.active !== false && plan.category === shift.category && plan.categoryL2 === shift.categoryL2);
    if (index >= 0) {
      const month = monthKey(new Date());
      const found = next[index];
      const amount = found.history ? budgetAmountFor(found.history, found.id, month) ?? 0 : found.amount;
      const moved = Math.max(0, amount + shift.delta);
      next[index] = allowance ? { ...found, amount: moved } : budgetFrom(found, month, moved);
    } else if (shift.delta > 0) {
      next.push({
        id: allowance ? `allowance-${shift.personId}` : shift.categoryL2 ? `budget-${shift.category}-${shift.categoryL2}` : `budget-${shift.category}`,
        kind: allowance ? "allowance" : "budget",
        name: allowance ? shift.beneficiary : shift.categoryL2 || shift.category,
        amount: shift.delta,
        category: allowance ? "" : shift.category,
        categoryL2: allowance ? "" : shift.categoryL2,
        personId: shift.personId,
        frequency: "monthly",
        every: "",
        date: dateFromEvery("monthly", ""),
        paidMonth: "",
        transactionId: "",
        rowNumber: 0,
      });
    }
  }
  return next;
}

function iso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Sheets may show a date cell as 12/22/2026. */
function isoDay(raw: string): string {
  const { date } = parseLedgerStamp(raw);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : raw;
}

function monthLabel(date: Date, startDay: number): string {
  return iso(activeMonth(date, startDay)).slice(0, 7);
}

/** `date` is the occurrence's due date (or today). Months and years are payday months, like the old paid_month. */
export function periodFor(plan: Pick<PlanRecord, "kind" | "frequency" | "date">, date: Date, startDay = 25): string {
  if (plan.kind === "once") {return plan.date;}
  if (plan.frequency === "weekly" || plan.frequency === "daily") {return iso(date);}
  const label = monthLabel(date, startDay);
  return plan.frequency === "annually" ? label.slice(0, 4) : label;
}

/** The date whose period "now" means: the next weekday for weekly plans, otherwise today. */
export function currentDue(plan: Pick<PlanRecord, "frequency" | "every">, today: Date): Date {
  const day = WEEKDAYS.indexOf(String(plan.every).toLowerCase());
  if (plan.frequency !== "weekly" || day < 0) {return today;}
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + ((day - today.getDay() + 7) % 7));
}

/** A one-time plan has one payment whatever its date is now. */
export function paymentFor(plan: PlanRecord, date: Date, startDay = 25): PaymentRecord | undefined {
  const period = periodFor(plan, date, startDay);
  return plan.payments?.find((item) => plan.kind === "once" || item.period === period);
}

export function isPlanPaid(plan: PlanRecord, date: Date, startDay = 25): boolean {
  return paymentFor(plan, date, startDay)?.status === "paid";
}

/** Nothing left to pay for this period. */
export function isPlanSettled(plan: PlanRecord, date: Date, startDay = 25): boolean {
  const status = paymentFor(plan, date, startDay)?.status;
  return status === "paid" || status === "skipped";
}

/** Due date inside a payday month, which can start in the previous calendar month. Blank when unknown. */
function dueDateIn(plan: PlanRecord, label: string, startDay: number): string {
  const [year, month] = label.split("-").map(Number);
  if (plan.frequency === "annually") {return /^\d{2}-\d{2}$/.test(plan.every) ? `${year}-${plan.every}` : "";}
  const day = Number(plan.every);
  if (plan.frequency !== "monthly" || !day) {return "";}
  const found = [new Date(year, month - 1, day), new Date(year, month - 2, day)].find((date) => monthLabel(date, startDay) === label);
  return found ? iso(found) : "";
}

export function paymentDraft(plan: PlanRecord, status: PaymentRecord["status"], today: Date, startDay = 25, transactionId = ""): PaymentRecord {
  const due = currentDue(plan, today);
  let dueDate = plan.date;
  if (plan.kind !== "once") {
    dueDate = plan.frequency === "weekly" || plan.frequency === "daily" ? iso(due) : dueDateIn(plan, monthLabel(today, startDay), startDay);
  }
  return { planId: plan.planId || plan.id, period: periodFor(plan, due, startDay), dueDate, expectedAmount: plan.amount, status, transactionId };
}

/** One row per plan_id + period (per plan_id for one-time). The expected amount of an existing row stays. */
export function upsertPayment(list: Array<PaymentRecord>, next: PaymentRecord, once: boolean): Array<PaymentRecord> {
  const index = list.findIndex((item) => item.planId === next.planId && (once || item.period === next.period));
  if (index < 0) {return [...list, next];}
  return list.map((item, at) => at === index ? { ...next, expectedAmount: item.expectedAmount } : item);
}

/** Receipts that already paid a plan; one receipt pays one plan. */
export function linkedReceipts(plans: Array<PlanRecord>): Set<string> {
  return new Set(plans.flatMap((plan) => (plan.payments ?? []).filter((item) => item.status === "paid" && item.transactionId).map((item) => item.transactionId)));
}

export function paymentsFromSheet(headers: Array<string>, rows: Array<string>[]): Array<PaymentRecord> {
  return rows.flatMap((row) => {
    const planId = cell(headers, row, "plan_id");
    if (!planId) {return [];}
    const status = cell(headers, row, "status").toLowerCase();
    return [{
      planId,
      period: isoDay(cell(headers, row, "period")),
      dueDate: isoDay(cell(headers, row, "due_date")),
      expectedAmount: money(cell(headers, row, "expected_amount")),
      status: status === "paid" || status === "skipped" ? status : "pending",
      transactionId: cell(headers, row, "transaction_id"),
    } satisfies PaymentRecord];
  });
}

/** Values keyed by sheet header. */
export function paymentValues(payment: PaymentRecord): Record<string, string | number> {
  return {
    plan_id: payment.planId,
    period: payment.period,
    due_date: payment.dueDate,
    expected_amount: payment.expectedAmount,
    status: payment.status,
    transaction_id: payment.transactionId,
  };
}

export function withPayments(plans: Array<PlanRecord>, payments: Array<PaymentRecord>): Array<PlanRecord> {
  return plans.map((plan) => ({ ...plan, payments: payments.filter((item) => item.planId === plan.planId) }));
}

export type PlanTab = "Recurring" | "Plans";

/**
 * What an older sheet still needs: a plan_id on each plan row and a paid Payments row for each paid_month.
 * Grids include the header row, so index + 1 is the sheet row. Old cells are never touched.
 */
export function planMigration(grids: Partial<Record<PlanTab, Array<string>[]>>, paymentGrid: Array<string>[], receipts: ReadonlySet<string>, startDay = 25) {
  const existing = paymentsFromSheet(paymentGrid[0] ?? [], paymentGrid.slice(1));
  const tabs = Object.entries(grids) as Array<[PlanTab, Array<string>[]]>;
  const taken = new Set([...existing.map((item) => item.planId), ...tabs.flatMap(([, grid]) => grid.slice(1).map((row) => cell(grid[0] ?? [], row, "plan_id")))]);
  const ids: Array<{ tab: PlanTab; rowNumber: number; id: string }> = [];
  let payments = existing;
  for (const [tab, grid] of tabs) {
    const headers = grid[0] ?? [];
    grid.slice(1).forEach((row, index) => {
      const [plan] = (tab === "Recurring" ? recurringFromSheet : plansFromSheet)(headers, [row ?? []]);
      if (!plan) {return;}
      let planId = plan.planId;
      if (!planId) {
        planId = newPlanId(taken);
        taken.add(planId);
        ids.push({ tab, rowNumber: index + 2, id: planId });
      }
      const once = tab === "Plans";
      const paid = isoDay(plan.paidMonth).slice(0, 7);
      if (!paid) {return;}
      // shortcut: a weekly or daily paid_month cannot name a due date, so its row is history only.
      let period = plan.frequency === "annually" ? paid.slice(0, 4) : paid;
      if (once) {period = plan.date || paid;}
      if (payments.some((item) => item.planId === planId && (once || item.period === period))) {return;}
      payments = [...payments, {
        planId,
        period,
        dueDate: once ? plan.date : dueDateIn(plan, paid, startDay),
        expectedAmount: plan.amount,
        status: "paid",
        transactionId: receipts.has(plan.transactionId) ? plan.transactionId : "",
      }];
    });
  }
  return { ids, payments: payments.slice(existing.length) };
}

{
  const day = new Date(2026, 11, 20);
  const plan = (kind: PlanKind, frequency: string, every = "") => ({ id: "rp-aaaa", planId: "rp-aaaa", kind, frequency, every, date: "2026-12-22", amount: 100 }) as PlanRecord;
  const keys = [plan("once", ""), plan("recurring", "monthly"), plan("recurring", "annually"), plan("recurring", "weekly"), plan("recurring", "daily")].map((item) => periodFor(item, day));
  if (keys.join() !== "2026-12-22,2026-12,2026,2026-12-20,2026-12-20") {
    throw new Error("period key per frequency");
  }
  const monthly = plan("recurring", "monthly", "14");
  const november = paymentDraft(monthly, "paid", new Date(2026, 10, 14));
  const december = paymentDraft(monthly, "paid", day);
  const both = upsertPayment(upsertPayment([november], december, false), { ...december, status: "pending", expectedAmount: 999 }, false);
  if (both.length !== 2 || both[0] !== november || both[1].status !== "pending" || both[1].expectedAmount !== 100 || december.dueDate !== "2026-12-14") {
    throw new Error("upsert keeps one row per plan and period");
  }
  if (upsertPayment([november], { ...december, period: "2026-12-30" }, true).length !== 1) {
    throw new Error("a one-time plan keeps one payment row");
  }
  const grid = [["name", "amount", "frequency", "every", "paid_month", "transaction_id"], ["Rent", "100", "monthly", "26", "2026-12", "fy-x"]];
  const first = planMigration({ Recurring: grid }, [], new Set(["fy-x"]));
  const second = planMigration({ Recurring: [[...grid[0], "plan_id"], [...grid[1], first.ids[0].id]] }, [[...PAYMENT_HEADERS], PAYMENT_HEADERS.map((header) => String(paymentValues(first.payments[0])[header]))], new Set());
  if (first.payments[0].period !== "2026-12" || first.payments[0].dueDate !== "2026-11-26" || first.payments[0].transactionId !== "fy-x" || second.ids.length || second.payments.length) {
    throw new Error("migration writes each paid month once");
  }
}

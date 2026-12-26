import { activeMonth, labeledPeriod, setSalaryDates, utcDay } from "../../library/src/period.js";
import { newPlanId, parseLedgerStamp } from "../domain/money";
import { upsertBudgetMonth, budgetAmountFor, type BudgetMonthRecord, type BudgetRecord } from "./budgets";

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
  /** Beneficiary name. On a one-time or recurring plan it is only a label: the plan draws from no allowance. */
  beneficiary?: string;
};

export type PlanDraft = {
  id?: string;
  kind: PlanKind;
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

export function planIssue(draft: PlanDraft): string {
  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) {return "Enter an amount.";}
  if ((draft.kind === "once" || draft.kind === "recurring") && !draft.name.trim()) {return "Enter a name.";}
  if (draft.kind !== "allowance" && !draft.categoryL1) {return "Choose a category.";}
  if (draft.kind === "allowance" && !draft.personId) {return "Choose a beneficiary.";}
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

if (planValues({ ...recordFromDraft({ kind: "once", amount: "5", name: "Lunch", categoryL1: "", categoryL2: "", personId: "p1", frequency: "daily", weekday: "Thursday", date: "2026-11-26" }, [{ id: "p1", name: "Ayu" }]) }).beneficiary !== "Ayu") {
  throw new Error("a plan for a person writes the beneficiary column");
}

export function recordFromDraft(draft: PlanDraft, people: Array<{ id: string; name: string }> = []): PlanRecord {
  const person = people.find((item) => item.id === draft.personId);
  const kind = draft.kind;
  const name = kind === "budget" ? (draft.categoryL2 || draft.categoryL1) : kind === "allowance" ? (person?.name || "Allowance") : draft.name.trim();
  return {
    id: draft.id || `${kind}-${Date.now()}`,
    kind,
    name,
    amount: Number(draft.amount) || 0,
    category: kind === "allowance" ? "" : draft.categoryL1,
    categoryL2: kind === "allowance" ? "" : draft.categoryL2,
    personId: kind === "budget" ? "" : draft.personId,
    beneficiary: kind === "budget" ? "" : person?.name ?? "",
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

const gift = recordFromDraft({ kind: "recurring", amount: "1", name: "Lunch", categoryL1: "Food", categoryL2: "", personId: "p1", frequency: "daily", weekday: "Thursday", date: "2026-11-26" }, [{ id: "p1", name: "Ayu" }]);
if (gift.category !== "Food" || gift.beneficiary !== "Ayu" || gift.personId !== "p1" || personIdFor([{ id: "p1", name: "Ayu" }], "ayu") !== "p1") {
  throw new Error("a plan keeps both its category and its beneficiary");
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

/** The due date of a monthly plan in one calendar month; day 31 falls on the last day of a shorter one. Null for any other plan or an unusable day. */
export function monthlyDue(plan: Pick<PlanRecord, "kind" | "frequency" | "every">, year: number, monthIndex: number): Date | null {
  const day = Number(plan.every);
  if (plan.kind !== "recurring" || plan.frequency !== "monthly" || !Number.isInteger(day) || day < 1 || day > 31) {return null;}
  return new Date(year, monthIndex, Math.min(day, new Date(year, monthIndex + 1, 0).getDate()));
}

/** Due dates of a monthly plan in the payday month `today` is in. A salary that moves can leave none or two. Null when the plan has no monthly day. */
export function monthlyDues(plan: Pick<PlanRecord, "kind" | "frequency" | "every">, today: Date, startDay = 25): Array<Date> | null {
  const { start, end } = labeledPeriod(today, 0, startDay);
  const dues: Array<Date> = [];
  for (const month = new Date(start.getFullYear(), start.getMonth(), 1); month <= end; month.setMonth(month.getMonth() + 1)) {
    const due = monthlyDue(plan, month.getFullYear(), month.getMonth());
    if (!due) {return null;}
    if (utcDay(due) >= utcDay(start) && utcDay(due) <= utcDay(end)) {dues.push(due);}
  }
  return dues;
}

/** `date` is the occurrence's due date (or today). Months and years are payday months, like the old paid_month. */
export function periodFor(plan: Pick<PlanRecord, "kind" | "frequency" | "date">, date: Date, startDay = 25): string {
  if (plan.kind === "once") {return plan.date;}
  if (plan.frequency === "weekly" || plan.frequency === "daily") {return iso(date);}
  const label = monthLabel(date, startDay);
  return plan.frequency === "annually" ? label.slice(0, 4) : label;
}

/**
 * The date whose payment "now" means: the next weekday for weekly plans; for monthly ones the first unpaid due date
 * of this payday month, its last one when all are paid, or the next one when it has none. Otherwise today.
 */
export function currentDue(plan: PlanRecord, today: Date, startDay = 25): Date {
  const dues = monthlyDues(plan, today, startDay);
  if (dues) {
    const next = new Date(labeledPeriod(today, 0, startDay).end);
    next.setDate(next.getDate() + 1);
    return dues.find((due) => !isPlanSettled(plan, due, startDay)) ?? dues.at(-1) ?? firstMonthlyDue(plan, next) ?? today;
  }
  const day = WEEKDAYS.indexOf(String(plan.every).toLowerCase());
  if (plan.frequency !== "weekly" || day < 0) {return today;}
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + ((day - today.getDay() + 7) % 7));
}

/** First monthly due date on or after `from`. */
function firstMonthlyDue(plan: PlanRecord, from: Date): Date | null {
  const due = monthlyDue(plan, from.getFullYear(), from.getMonth());
  return due && utcDay(due) < utcDay(from) ? monthlyDue(plan, from.getFullYear(), from.getMonth() + 1) : due;
}

/** The due dates the planner lists for a plan now: each one of a monthly plan, one for any other. */
export function listedDues(plan: PlanRecord, today: Date, startDay = 25): Array<Date> {
  const dues = monthlyDues(plan, today, startDay);
  return dues?.length ? dues : [currentDue(plan, today, startDay)];
}

/** `planWhen`, or the due date itself when this payday month holds none or two of a monthly plan. */
export function dueWhen(plan: PlanRecord, due: Date, today: Date, startDay = 25): string {
  const dues = monthlyDues(plan, today, startDay);
  return !dues || dues.length === 1 ? planWhen(plan) : shortDay(due);
}

function shortDay(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** A one-time plan has one payment whatever its date is now. A monthly one has one per calendar month of its due date, so `date` is that due date. */
export function paymentFor(plan: PlanRecord, date: Date, startDay = 25): PaymentRecord | undefined {
  const period = periodFor(plan, date, startDay);
  const month = monthlyDue(plan, date.getFullYear(), date.getMonth()) ? iso(date).slice(0, 7) : "";
  // A payment without a due date still counts for its payday month.
  return plan.payments?.find((item) => plan.kind === "once" || (month && item.dueDate ? item.dueDate.slice(0, 7) === month : item.period === period));
}

export function isPlanPaid(plan: PlanRecord, date: Date, startDay = 25): boolean {
  return paymentFor(plan, date, startDay)?.status === "paid";
}

/** Nothing left to pay for this period. */
export function isPlanSettled(plan: PlanRecord, date: Date, startDay = 25): boolean {
  const status = paymentFor(plan, date, startDay)?.status;
  return status === "paid" || status === "skipped";
}

const ANNUAL_DAY = /^(\d{2})-(\d{2})$/;

/** First yearly due date on or after `from`. Null when the plan has no usable month and day. */
function annualDue(plan: PlanRecord, from: Date): Date | null {
  const match = ANNUAL_DAY.exec(plan.every);
  if (!match) {return null;}
  const at = (year: number) => new Date(year, Number(match[1]) - 1, Number(match[2]));
  const due = at(from.getFullYear());
  return utcDay(due) < utcDay(from) ? at(from.getFullYear() + 1) : due;
}

/**
 * What a one-time or recurring plan still takes before the next payday. A plan with no usable due date counts in full.
 * shortcut: missed weekly and daily payments are not counted, because the planner can only mark the next one paid; revisit if it can mark older ones.
 */
export function dueBeforePayday(plan: PlanRecord, today: Date, startDay = 25): number {
  const { start, end } = labeledPeriod(today, 0, startDay);
  const owed = (due: Date) => isPlanSettled(plan, due, startDay) ? 0 : plan.amount;
  if (plan.kind === "once") {
    return /^\d{4}-\d{2}-\d{2}$/.test(plan.date) && utcDay(dateFromIso(plan.date)) > utcDay(end) ? 0 : owed(today);
  }
  if (plan.frequency === "annually") {
    const due = annualDue(plan, start);
    if (!due) {return owed(today);}
    return utcDay(due) > utcDay(end) ? 0 : owed(due);
  }
  const weekday = WEEKDAYS.indexOf(plan.every.toLowerCase());
  if (plan.frequency === "daily" || (plan.frequency === "weekly" && weekday >= 0)) {
    let total = 0;
    for (const day = new Date(today.getFullYear(), today.getMonth(), today.getDate()); utcDay(day) <= utcDay(end); day.setDate(day.getDate() + 1)) {
      if (plan.frequency === "daily" || day.getDay() === weekday) {total += owed(day);}
    }
    return total;
  }
  // Without a usable day, a monthly plan has one payment per payday month.
  return monthlyDues(plan, today, startDay)?.reduce((sum, due) => sum + owed(due), 0) ?? owed(today);
}

/** Due date inside a payday month, which can start in the previous calendar month. Blank when unknown. */
function dueDateIn(plan: PlanRecord, label: string, startDay: number): string {
  const [year, month] = label.split("-").map(Number);
  if (plan.frequency === "annually") {return /^\d{2}-\d{2}$/.test(plan.every) ? `${year}-${plan.every}` : "";}
  const found = [monthlyDue(plan, year, month - 1), monthlyDue(plan, year, month - 2)].find((date) => date && monthLabel(date, startDay) === label);
  return found ? iso(found) : "";
}

/**
 * The due date a one-time, monthly or yearly plan has missed, or null when nothing is late.
 * shortcut: a recurring bill is late only until the next payday, and missed weekly and daily payments never are, because the planner can only mark the current one paid; revisit if it can mark older ones.
 */
export function overdueSince(plan: PlanRecord, today: Date, startDay = 25): Date | null {
  const dues = monthlyDues(plan, today, startDay);
  if (dues) {return dues.find((date) => utcDay(date) < utcDay(today) && !isPlanSettled(plan, date, startDay)) ?? null;}
  if (isPlanSettled(plan, today, startDay)) {return null;}
  let due: Date | null = null;
  if (plan.kind === "recurring" && plan.frequency === "annually") {
    due = annualDue(plan, labeledPeriod(today, 0, startDay).start);
  } else if (plan.kind === "once" && /^\d{4}-\d{2}-\d{2}$/.test(plan.date)) {
    due = dateFromIso(plan.date);
  }
  return due && utcDay(due) < utcDay(today) ? due : null;
}

/** `due` is the payment's own due date, from `currentDue` or `listedDues`. */
export function paymentDraft(plan: PlanRecord, status: PaymentRecord["status"], due: Date, startDay = 25, transactionId = ""): PaymentRecord {
  let dueDate = plan.date;
  if (plan.kind !== "once") {
    const monthly = monthlyDue(plan, due.getFullYear(), due.getMonth());
    if (monthly) {due = monthly;}
    dueDate = monthly || plan.frequency === "weekly" || plan.frequency === "daily" ? iso(due) : dueDateIn(plan, monthLabel(due, startDay), startDay);
  }
  return { planId: plan.planId || plan.id, period: periodFor(plan, due, startDay), dueDate, expectedAmount: plan.amount, status, transactionId };
}

/** Whether two payments of one plan are the same one. Monthly ones go by due date, because a payday month can hold two. */
export function samePayment(a: PaymentRecord, b: PaymentRecord): boolean {
  const monthly = [a, b].every((item) => /^\d{4}-\d{2}$/.test(item.period) && item.dueDate);
  return monthly ? a.dueDate.slice(0, 7) === b.dueDate.slice(0, 7) : a.period === b.period;
}

/** One row per payment (per plan_id for one-time). The expected amount of an existing row stays. */
export function upsertPayment(list: Array<PaymentRecord>, next: PaymentRecord, once: boolean): Array<PaymentRecord> {
  const index = list.findIndex((item) => item.planId === next.planId && (once || samePayment(item, next)));
  if (index < 0) {return [...list, next];}
  return list.map((item, at) => at === index ? { ...next, expectedAmount: item.expectedAmount } : item);
}

/** Receipts that already paid a plan, with the payment each one is for, such as "Figma, 24 Dec". One receipt pays one plan. */
export function linkedReceipts(plans: Array<PlanRecord>): Map<string, string> {
  return new Map(plans.flatMap((plan) => (plan.payments ?? []).filter((item) => item.status === "paid" && item.transactionId).map((item) => [
    item.transactionId,
    /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate) ? `${plan.name}, ${shortDay(dateFromIso(item.dueDate))}` : plan.name,
  ] as const)));
}

/** First payday month where bills and one-time plans stand apart from budgets. Earlier months keep the figures they were read with. */
const STANDALONE_FROM = "2027-01";

/** Receipts that paid a bill or one-time plan. In `month` they count against the plan, not a budget or allowance. */
export function planReceipts(plans: Array<PlanRecord>, month: string): Set<string> {
  return month < STANDALONE_FROM ? new Set() : new Set(linkedReceipts(plans).keys());
}

if (planReceipts([{ ...gift, payments: [{ planId: "", period: "2027-01", dueDate: "", expectedAmount: 1, status: "paid", transactionId: "fy-bill" }] }], "2027-01").size !== 1 || planReceipts([gift], "2026-12").size) {
  throw new Error("a bill's receipt stands apart from budgets");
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

{
  // A salary on 22 Dec makes December 2026 run 25 Nov to 21 Dec.
  setSalaryDates(["2026-12-22"]);
  const plan = (kind: PlanKind, frequency: string, every: string, date = "") => ({ id: "rp-aaaa", planId: "rp-aaaa", name: "Bill", kind, frequency, every, date, amount: 100 }) as PlanRecord;
  const paid = (item: PlanRecord, period: string) => ({ ...item, payments: [{ planId: "rp-aaaa", period, dueDate: "", expectedAmount: 100, status: "paid" as const, transactionId: "" }] });
  const yearly = plan("recurring", "annually", "11-26");
  if (dueBeforePayday(yearly, new Date(2026, 10, 20)) !== 0 || dueBeforePayday(yearly, new Date(2026, 10, 26)) !== 100 || dueBeforePayday(paid(yearly, "2026"), new Date(2026, 10, 26)) !== 0) {
    throw new Error("a yearly bill is held in the payday month its due date falls in");
  }
  const newYear = plan("recurring", "annually", "01-05");
  if (dueBeforePayday(newYear, new Date(2026, 11, 23)) !== 100) {throw new Error("a yearly bill is found across the new year");}
  const weekly = plan("recurring", "weekly", "thursday");
  if (dueBeforePayday(weekly, new Date(2026, 11, 8)) !== 200 || dueBeforePayday(paid(weekly, "2026-12-10"), new Date(2026, 11, 8)) !== 100 || dueBeforePayday(weekly, new Date(2026, 11, 20)) !== 0) {
    throw new Error("a weekly bill counts each unpaid weekday left before payday");
  }
  if (dueBeforePayday(plan("recurring", "daily", ""), new Date(2026, 11, 20)) !== 200) {throw new Error("a daily bill counts the days left");}
  const laptop = plan("once", "", "", "2027-06-01");
  const overdue = plan("once", "", "", "2026-12-01");
  if (dueBeforePayday(laptop, new Date(2026, 11, 20)) !== 0 || dueBeforePayday(overdue, new Date(2026, 11, 20)) !== 100 || dueBeforePayday(paid(overdue, "2026-12-01"), new Date(2026, 11, 20)) !== 0 || dueBeforePayday(plan("once", "", ""), new Date(2026, 11, 20)) !== 100) {
    throw new Error("a one-time plan is held once it is due before payday, and stays held while overdue");
  }
  const since = (item: PlanRecord, date: Date) => {
    const due = overdueSince(item, date);
    return due ? iso(due) : "";
  };
  const monthly = plan("recurring", "monthly", "28");
  if (since(monthly, new Date(2026, 11, 8)) !== "2026-11-28" || since(monthly, new Date(2026, 10, 28)) || since(paid(monthly, "2026-12"), new Date(2026, 11, 8)) || since(monthly, new Date(2026, 11, 23))) {
    throw new Error("a missed monthly bill is overdue until it is paid or the next payday comes");
  }
  if (since(yearly, new Date(2026, 11, 8)) !== "2026-11-26" || since(newYear, new Date(2026, 11, 23)) || since(newYear, new Date(2027, 0, 8)) !== "2027-01-05") {
    throw new Error("a missed yearly bill is overdue in the payday month it falls in");
  }
  if (since(overdue, new Date(2026, 11, 20)) !== "2026-12-01" || since(paid(overdue, "2026-12-01"), new Date(2026, 11, 20)) || since(laptop, new Date(2026, 11, 20)) || since(weekly, new Date(2026, 11, 8))) {
    throw new Error("a missed one-time plan stays overdue until it is paid");
  }
  // January 2027 runs 22 Dec to 24 Jan, so it holds two 24ths and December holds none.
  const figma = plan("recurring", "monthly", "24");
  const inJanuary = new Date(2026, 11, 26);
  const inDecember = new Date(2026, 11, 8);
  const firstPaid = { ...figma, payments: [paymentDraft(figma, "paid", new Date(2026, 11, 24), 25, "fy-figma")] };
  const secondDraft = paymentDraft(firstPaid, "paid", currentDue(firstPaid, inJanuary));
  const bothPaid = { ...figma, payments: upsertPayment(firstPaid.payments, secondDraft, false) };
  if (dueBeforePayday(figma, inJanuary) !== 200 || dueBeforePayday(firstPaid, inJanuary) !== 100 || dueBeforePayday(bothPaid, inJanuary) !== 0 || dueBeforePayday(figma, inDecember) !== 0) {
    throw new Error("a monthly bill is held once for each due date in the payday month");
  }
  if (secondDraft.dueDate !== "2027-01-24" || secondDraft.period !== "2027-01" || firstPaid.payments[0].period !== "2027-01" || bothPaid.payments.length !== 2 || iso(currentDue(figma, inDecember)) !== "2026-12-24") {
    throw new Error("two due dates in one payday month keep two payments");
  }
  if (since(figma, inJanuary) !== "2026-12-24" || since(firstPaid, inJanuary) || linkedReceipts([firstPaid]).get("fy-figma") !== "Bill, 24 Dec") {
    throw new Error("each due date is late, paid and linked on its own");
  }
  if (iso(monthlyDue(plan("recurring", "monthly", "31"), 2027, 1) ?? inJanuary) !== "2027-02-28") {throw new Error("day 31 falls on the last day of a shorter month");}
  setSalaryDates([]);
}

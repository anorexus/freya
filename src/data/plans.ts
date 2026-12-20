/** Columns a writer needs; the sheet's own order wins, missing ones are appended. */
export const PLAN_HEADERS = ["name", "amount", "date", "category_l1", "category_l2", "beneficiary", "biller", "paid_month", "transaction_id"] as const;
export const RECURRING_HEADERS = ["name", "amount", "frequency", "every", "category_l1", "category_l2", "beneficiary", "paid_month", "transaction_id", "biller"] as const;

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
  paidMonth: string;
  transactionId: string;
  rowNumber: number;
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
  if (!paysFromAllowance(draft) && !draft.categoryL1) {return "Choose a category.";}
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
      id: `plan-${index + 2}`,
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
      date: cell(headers, row, "date"),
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
      id: `recurring-${index + 2}`,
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
    paid_month: plan.paidMonth,
    transaction_id: plan.transactionId,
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
    category: fromAllowance ? "" : draft.categoryL1,
    categoryL2: fromAllowance ? "" : draft.categoryL2,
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
  };
}

const allowanceOnce = recordFromDraft({ kind: "once", owner: "allowance", amount: "1", name: "Lunch", categoryL1: "Food", categoryL2: "", personId: "p1", frequency: "daily", weekday: "Thursday", date: "2026-11-26" }, [{ id: "p1", name: "Ayu" }]);
if (allowanceOnce.category !== "" || allowanceOnce.beneficiary !== "Ayu" || allowanceOnce.personId !== "p1" || personIdFor([{ id: "p1", name: "Ayu" }], "ayu") !== "p1") {
  throw new Error("an allowance-owned plan keeps the beneficiary, not a category, and resolves back to the id");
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

/** Applies budget shifts to the simulation's plan list, creating the budget or allowance row when it is missing. */
export function shiftedPlans(plans: Array<PlanRecord>, shifts: Array<BudgetShift>): Array<PlanRecord> {
  const next = [...plans];
  for (const shift of shifts) {
    const allowance = Boolean(shift.personId);
    const index = next.findIndex((plan) => allowance
      ? plan.kind === "allowance" && plan.personId === shift.personId
      : plan.kind === "budget" && plan.category === shift.category && plan.categoryL2 === shift.categoryL2);
    if (index >= 0) {
      next[index] = { ...next[index], amount: Math.max(0, next[index].amount + shift.delta) };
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

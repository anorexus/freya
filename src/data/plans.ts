export const PLAN_HEADERS = ["name", "amount", "date", "category_l1", "paid_month", "transaction_id"] as const;
export const RECURRING_HEADERS = ["name", "amount", "frequency", "every", "category_l1", "paid_month", "transaction_id", "biller"] as const;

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
  /** Recurring tab column H; set when the plan name is a known biller. */
  biller?: string;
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
};

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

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
  if (!plan.date) {return plan.kind === "budget" ? "Budget" : "";}
  return dateFromIso(plan.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function plansFromSheet(headers: Array<string>, rows: Array<string>[]): Array<PlanRecord> {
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
      categoryL2: "",
      personId: "",
      frequency: "",
      every: "",
      date: cell(headers, row, "date"),
      paidMonth: cell(headers, row, "paid_month"),
      transactionId: cell(headers, row, "transaction_id"),
      rowNumber: index + 2,
    }];
  });
}

export function recurringFromSheet(headers: Array<string>, rows: Array<string>[]): Array<PlanRecord> {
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
      categoryL2: "",
      personId: "",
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

export function planCells(plan: PlanRecord): Array<string> {
  if (plan.kind === "recurring") {
    return [plan.name, String(plan.amount), plan.frequency || "monthly", plan.every, plan.category, plan.paidMonth, plan.transactionId, plan.biller ?? ""];
  }
  return [plan.name, String(plan.amount), plan.date, plan.category, plan.paidMonth, plan.transactionId];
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
    categoryL2: draft.categoryL2,
    personId: draft.personId,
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

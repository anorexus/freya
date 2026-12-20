import { netting } from "./expense.js";
import { activeMonth, periodForMonth, utcDay } from "./period.js";

const HISTORY = 6;
const AHEAD = 12;
const PER_MONTH = { daily: 365 / 12, weekly: 52 / 12, monthly: 1, annually: 1 / 12 };

function median(values) {
  if (!values.length) {return 0;}
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function keyOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** `YYYY-MM-DD` as a local date. */
function dayOf(iso) {
  const [year, month, day] = String(iso).split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
}

/** A budget's amount in `month`: that month's row, else the latest earlier one. */
function budgetIn(plan, month) {
  if (!plan.history) {return plan.amount;}
  let found;
  for (const row of plan.history) {
    if (row.month <= month && (!found || row.month >= found.month)) {found = row;}
  }
  return found?.amount ?? 0;
}

function covers(budget, item) {
  return budget.category === item.category && (!budget.categoryL2 || budget.categoryL2 === item.categoryL2);
}

/**
 * Planned spending for one payday month. A bill inside a budget or an allowance is not
 * counted twice: each envelope costs the larger of its limit and the bills drawn from it.
 */
function plannedIn(plans, month, firstMonth, startDay) {
  const envelopes = [];
  for (const plan of plans) {
    if (plan.kind !== "budget" && plan.kind !== "allowance") {continue;}
    if (plan.active === false) {continue;}
    const limit = (plan.kind === "budget" ? budgetIn(plan, month) : plan.amount) * (PER_MONTH[plan.frequency] ?? 1);
    if (limit > 0) {envelopes.push({ plan, limit, bills: 0 });}
  }
  let loose = 0;
  const oneOffs = [];
  for (const plan of plans) {
    let cost = 0;
    if (plan.kind === "recurring") {
      if (plan.frequency === "annually" && /^\d{2}-\d{2}$/.test(plan.every)) {
        const [mm, dd] = plan.every.split("-").map(Number);
        const year = Number(month.slice(0, 4));
        const due = [year - 1, year, year + 1].some((y) => keyOf(activeMonth(new Date(y, mm - 1, dd), startDay)) === month);
        cost = due ? plan.amount : 0;
      } else {
        cost = plan.amount * (PER_MONTH[plan.frequency] ?? 1);
      }
    } else if (plan.kind === "once") {
      const date = dayOf(plan.date);
      const status = plan.payments?.[0]?.status;
      if (!date || status === "paid" || status === "skipped") {continue;}
      // Still unpaid from the current month: it lands in the first projected one.
      const due = keyOf(activeMonth(date, startDay));
      const current = keyOf(new Date(Number(firstMonth.slice(0, 4)), Number(firstMonth.slice(5)) - 2, 1));
      if (due !== month && !(month === firstMonth && due === current)) {continue;}
      cost = plan.amount;
      oneOffs.push({ name: plan.name, amount: cost });
    }
    if (!cost) {continue;}
    const home = (plan.personId && envelopes.find((e) => e.plan.kind === "allowance" && e.plan.personId === plan.personId))
      || envelopes.find((e) => e.plan.kind === "budget" && e.plan.categoryL2 && covers(e.plan, plan))
      || envelopes.find((e) => e.plan.kind === "budget" && covers(e.plan, plan));
    if (home) {home.bills += cost;}
    else {loose += cost;}
  }
  // A subcategory budget sits inside its category budget.
  const parentOf = (e) => e.plan.kind === "budget" && e.plan.categoryL2
    ? envelopes.find((p) => p.plan.kind === "budget" && !p.plan.categoryL2 && p.plan.category === e.plan.category)
    : undefined;
  for (const envelope of envelopes) {
    const parent = parentOf(envelope);
    if (parent) {parent.bills += Math.max(envelope.limit, envelope.bills);}
  }
  const total = envelopes.reduce((sum, e) => sum + (parentOf(e) ? 0 : Math.max(e.limit, e.bills)), loose);
  return { total, oneOffs };
}

/** Actual spending no plan or budget explains, per month. */
function unplannedSpend(rows, settled, plans, windows) {
  const linked = new Set(plans.flatMap((plan) => (plan.payments ?? []).map((item) => item.transactionId)).filter(Boolean));
  const budgets = plans.filter((plan) => plan.kind === "budget" && plan.active !== false);
  const bills = plans.filter((plan) => plan.kind === "recurring" && plan.categoryL2);
  const people = new Set(plans.filter((plan) => plan.kind === "allowance").map((plan) => plan.name.trim().toLowerCase()));
  return windows.map(({ start, end }) => rows.reduce((sum, row, index) => {
    if (settled.type[index] !== "EXPENSE") {return sum;}
    const day = utcDay(row.date);
    if (day < start || day > end) {return sum;}
    const item = { category: row.category_l1, categoryL2: row.category_l2 };
    if (linked.has(row.transaction_id)
      || people.has(String(row.beneficiary || "").trim().toLowerCase())
      || budgets.some((budget) => covers(budget, item))
      || bills.some((bill) => covers(bill, item))) {return sum;}
    return sum + settled.spend[index];
  }, 0));
}

/** Twelve payday months ahead of `today`, starting from `netWorth`. */
export function wealthOutlook({ transactions, plans = [], netWorth, today = new Date(), startDay = 25 }) {
  const rows = transactions.map((row) => ({ ...row, date: row.date instanceof Date ? row.date : new Date(row.date) }));
  const settled = netting(rows);
  const label = activeMonth(today, startDay);
  const earliest = rows.reduce((min, row) => Math.min(min, utcDay(row.date)), Infinity);
  const windows = [];
  for (let back = HISTORY; back >= 1; back -= 1) {
    const period = periodForMonth(label.getFullYear(), label.getMonth() - back, startDay);
    // A month the ledger only half covers would drag the median down.
    if (earliest <= utcDay(period.start) + 6 * 86_400_000) {
      windows.push({ start: utcDay(period.start), end: utcDay(period.end) });
    }
  }
  const salary = median(windows.map(({ start, end }) => rows.reduce((sum, row, index) => {
    const day = utcDay(row.date);
    const paid = settled.type[index] === "INCOME" && row.category_l1 === "Salary" && day >= start && day <= end;
    return paid ? sum + settled.spend[index] : sum;
  }, 0)));
  const other = median(unplannedSpend(rows, settled, plans, windows));
  const firstMonth = keyOf(new Date(label.getFullYear(), label.getMonth() + 1, 1));
  let worth = netWorth;
  const months = Array.from({ length: AHEAD }, (_, index) => {
    const date = new Date(label.getFullYear(), label.getMonth() + index + 1, 1);
    const planned = plannedIn(plans, keyOf(date), firstMonth, startDay);
    worth += salary - planned.total - other;
    return { date, value: worth, salary, spend: planned.total + other, planned: planned.total, oneOffs: planned.oneOffs };
  });
  const planned = months.reduce((sum, month) => sum + month.planned, 0) / AHEAD;
  return { months, salary, planned, other, history: windows.length };
}

const check = wealthOutlook({
  today: new Date(2026, 11, 10),
  netWorth: 100,
  transactions: [
    { date: new Date(2026, 8, 26), type: "INCOME", amount: 1000, signed: 1000, category_l1: "Salary" },
    { date: new Date(2026, 9, 26), type: "INCOME", amount: 1000, signed: 1000, category_l1: "Salary" },
    { date: new Date(2026, 9, 27), type: "EXPENSE", amount: 50, signed: -50, category_l1: "Fun" },
    { date: new Date(2026, 8, 27), type: "EXPENSE", amount: 50, signed: -50, category_l1: "Fun" },
  ],
  plans: [
    { kind: "budget", category: "Bills", categoryL2: "", amount: 300, frequency: "monthly" },
    { kind: "recurring", category: "Bills", categoryL2: "Net", amount: 100, frequency: "monthly", every: "1", personId: "" },
    { kind: "once", name: "Laptop", category: "Gear", categoryL2: "", amount: 200, date: "2027-02-10", personId: "" },
  ],
});
// Salary 1000, budget 300 (the 100 bill sits inside it), 50 unplanned: +650 a month.
if (check.salary !== 1000 || check.other !== 50 || check.months[0].value !== 750 || check.months[1].spend !== 550) {
  throw new Error("outlook adds salary and takes planned and unplanned spending once");
}

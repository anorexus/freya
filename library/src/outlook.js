import { plansForMonth } from "../../src/data/budgets.ts";
import { netting } from "./expense.js";
import { activeMonth, periodForMonth, utcDay } from "./period.js";
import { monthShare } from "./spendable.js";

const INCOME_MONTHS = 12;
const EXPENSE_MONTHS = 6;
const AHEAD = 12;
const MONTH_DAYS = 365 / 12;

function median(values) {
  if (!values.length) {return 0;}
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const total = (items) => items.reduce((sum, item) => sum + item.amount, 0);

function keyOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** `YYYY-MM-DD` as a local date. */
function dayOf(iso) {
  const [year, month, day] = String(iso).split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
}

const isAnnual = (plan) => plan.kind === "recurring" && plan.frequency === "annually" && /^\d{2}-\d{2}$/.test(plan.every);

/** One-time plans and yearly bills due in one payday month. */
function datedIn(plans, month, firstMonth, startDay) {
  const due = [];
  for (const plan of plans) {
    if (isAnnual(plan)) {
      const [mm, dd] = plan.every.split("-").map(Number);
      const year = Number(month.slice(0, 4));
      if ([year - 1, year, year + 1].some((y) => keyOf(activeMonth(new Date(y, mm - 1, dd), startDay)) === month)) {
        due.push(plan);
      }
    } else if (plan.kind === "once") {
      const date = dayOf(plan.date);
      const status = plan.payments?.[0]?.status;
      if (!date || status === "paid" || status === "skipped") {continue;}
      // Still unpaid from the current month: it lands in the first projected one.
      const planned = keyOf(activeMonth(date, startDay));
      const current = keyOf(new Date(Number(firstMonth.slice(0, 4)), Number(firstMonth.slice(5)) - 2, 1));
      if (planned === month || (month === firstMonth && planned === current)) {due.push(plan);}
    }
  }
  return due;
}

const envelopeOf = (plan) => plan.kind === "allowance" ? `a\0${plan.personId}` : `c\0${plan.category}`;

/**
 * One month of planned spending. `base` repeats monthly: budgets, allowances and bills, which stand apart from
 * each other. `over` is the yearly bills and one-time plans due that month.
 */
function plannedMonth(plans, due) {
  const parents = new Map();
  const subs = new Map();
  let base = 0;
  const add = (map, plan) => map.set(envelopeOf(plan), (map.get(envelopeOf(plan)) ?? 0) + monthShare(plan.amount, plan.frequency, MONTH_DAYS));
  for (const plan of plans) {
    if (plan.kind === "budget") {add(plan.categoryL2 ? subs : parents, plan);}
    else if (plan.kind === "allowance") {add(parents, plan);}
    else if (plan.kind === "recurring" && !isAnnual(plan)) {base += monthShare(plan.amount, plan.frequency, MONTH_DAYS);}
  }
  for (const key of new Set([...parents.keys(), ...subs.keys()])) {base += Math.max(parents.get(key) ?? 0, subs.get(key) ?? 0);}
  return { base, over: due.map((plan) => ({ name: plan.name, amount: plan.amount })) };
}

/**
 * Twelve payday months ahead of `today`, starting from `netWorth`. `income` is the monthly
 * salary the user typed; without it the median of the last 12 months stands in. `extras` (THR,
 * bonus) come on top of it every year, in their `month` (1-12). `expenseBasis` is a typed monthly amount, "planned" (the
 * planner's budgets, allowances and bills), or "6" or "12" for the average of that many past months.
 * Without monthly plans, "planned" falls back to the 6-month average.
 */
export function wealthOutlook({ transactions, plans = [], netWorth, income = null, extras = [], expenseBasis = "planned", today = new Date(), startDay = 25 }) {
  const rows = transactions.map((row) => ({ ...row, date: row.date instanceof Date ? row.date : new Date(row.date) }));
  const settled = netting(rows);
  const label = activeMonth(today, startDay);
  const earliest = rows.reduce((min, row) => Math.min(min, utcDay(row.date)), Infinity);
  const windows = [];
  for (let back = INCOME_MONTHS; back >= 1; back -= 1) {
    const period = periodForMonth(label.getFullYear(), label.getMonth() - back, startDay);
    // A month the ledger only half covers would drag the figures down.
    if (earliest <= utcDay(period.start) + 6 * 86_400_000) {
      windows.push({ start: utcDay(period.start), end: utcDay(period.end) });
    }
  }
  const sumIn = ({ start, end }, counts) => rows.reduce((sum, row, index) => {
    const day = utcDay(row.date);
    return day >= start && day <= end && counts(row, settled.type[index]) ? sum + settled.spend[index] : sum;
  }, 0);
  const medianIncome = median(windows.map((window) => sumIn(window, (row, type) => type === "INCOME" && row.category_l1 === "Salary")));
  const salary = income ?? medianIncome;
  // Dated plans are added in the month they fall due, so their past payments stay out of the average.
  const dated = new Set(plans.filter((plan) => plan.kind === "once" || isAnnual(plan))
    .flatMap((plan) => (plan.payments ?? []).map((item) => item.transactionId)).filter(Boolean));
  const averageOf = (recent) => recent.reduce((sum, window) => sum + sumIn(window, (row, type) => type === "EXPENSE" && !dated.has(row.transaction_id)), 0) / Math.max(1, recent.length);
  const averages = { 6: averageOf(windows.slice(-EXPENSE_MONTHS)), 12: averageOf(windows) };
  const firstMonth = keyOf(new Date(label.getFullYear(), label.getMonth() + 1, 1));
  const ahead = Array.from({ length: AHEAD }, (_, index) => {
    const date = new Date(label.getFullYear(), label.getMonth() + index + 1, 1);
    const due = datedIn(plans, keyOf(date), firstMonth, startDay);
    return { date, due, ...plannedMonth(plansForMonth(plans, keyOf(date), keyOf(label)), due) };
  });
  const plannedExpenses = ahead.reduce((sum, month) => sum + month.base, 0) / AHEAD;
  const basis = expenseBasis === "planned" && !plannedExpenses ? "6" : expenseBasis;
  const flat = typeof basis === "number" ? basis : averages[basis];
  let worth = netWorth;
  const months = ahead.map(({ date, due, base, over }) => {
    const planned = basis === "planned" ? over : due.map((plan) => ({ name: plan.name, amount: plan.amount }));
    const expenses = basis === "planned" ? base : flat;
    const added = extras.filter((item) => item.month === date.getMonth() + 1);
    worth += salary + total(added) - total(planned) - expenses;
    return { date, value: worth, salary, extras: added, expenses, planned };
  });
  return {
    months,
    salary,
    medianIncome,
    expenses: basis === "planned" ? plannedExpenses : flat,
    expenseBasis: basis,
    plannedExpenses,
    averages,
    planned: total(months.flatMap((month) => month.planned)),
    saved: (worth - netWorth) / AHEAD,
    incomeMonths: windows.length,
    expenseMonths: basis === "6" ? Math.min(EXPENSE_MONTHS, windows.length) : windows.length,
  };
}

const pay = (month, amount) => ({ date: new Date(2026, month, 26), type: "INCOME", amount, signed: amount, category_l1: "Salary" });
const buy = (month, amount, id) => ({ date: new Date(2026, month, 27), type: "EXPENSE", amount, signed: -amount, category_l1: "Fun", transaction_id: id });
const sample = {
  today: new Date(2026, 11, 10),
  netWorth: 100,
  extras: [{ name: "THR", month: 2, amount: 700 }],
  transactions: [pay(1, 1000), pay(2, 1000), pay(3, 1000), pay(4, 1000), pay(5, 1000), pay(6, 1000), pay(7, 5000), pay(8, 1000), pay(9, 1000), buy(1, 9000, "old"), buy(8, 500, "a"), buy(9, 700, "b"), buy(9, 400, "tax")],
  plans: [
    { kind: "budget", name: "Fun", category: "Fun", amount: 300, frequency: "monthly" },
    { kind: "once", name: "Laptop", amount: 200, date: "2027-02-10" },
    { kind: "recurring", name: "Car tax", amount: 400, frequency: "annually", every: "10-27", payments: [{ transactionId: "tax" }] },
  ],
};
const check = wealthOutlook({ ...sample, expenseBasis: "6" });
// Median salary 1000. Expenses average (500 + 700) / 6 = 200: the February buy is too old, the car tax is dated.
if (check.salary !== 1000 || check.expenses !== 200 || check.months[0].value !== 900 || check.planned !== 600 || check.expenseMonths !== 6
  || check.months[1].planned[0]?.name !== "Laptop" || check.months[1].value !== 2200 || check.months.filter((month) => month.extras.length).length !== 1) {
  throw new Error("outlook adds the median salary and yearly extras, and takes average expenses and dated plans once");
}
if (wealthOutlook({ ...sample, expenseBasis: 300 }).months[0].value !== 800) {throw new Error("a typed expense replaces the average");}
if (wealthOutlook({ ...sample, expenseBasis: "6", income: 1500 }).months[0].value !== 1400) {throw new Error("a typed income replaces the median");}
{
  const plans = [
    { kind: "budget", name: "Fun", category: "Fun", amount: 300, frequency: "monthly" },
    { kind: "budget", name: "Games", category: "Fun", categoryL2: "Games", amount: 100, frequency: "monthly" },
    { kind: "recurring", name: "Cinema", category: "Fun", amount: 50, frequency: "monthly" },
    { kind: "recurring", name: "Rent", category: "Home", amount: 400, frequency: "monthly" },
    { kind: "allowance", name: "Adi", personId: "adi", amount: 1200, frequency: "annually" },
    { kind: "once", name: "Console", category: "Fun", amount: 600, date: "2027-02-10" },
    { kind: "once", name: "Ticket", category: "Fun", amount: 40, date: "2027-03-10" },
  ];
  const planned = wealthOutlook({ ...sample, plans });
  // Fun 300 holds Games, plus cinema 50, rent 400 and allowance 100. The console and the ticket come on top in full.
  if (planned.expenses !== 850 || planned.months[0].value !== 250 || planned.planned !== 640 || planned.months[1].planned[0]?.amount !== 600) {
    throw new Error("planned expenses add bills and one-time plans on top of budgets");
  }
  // 9 full months of history: 9000 + 500 + 700 + 400.
  if (wealthOutlook({ ...sample, plans: [] }).expenseBasis !== "6" || wealthOutlook({ ...sample, plans, expenseBasis: "12" }).expenses !== 10600 / wealthOutlook(sample).incomeMonths) {
    throw new Error("no monthly plans falls back to the 6-month average, and 12 averages every full month");
  }
}

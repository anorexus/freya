import { netting } from "./expense.js";
import { activeMonth, inLabeledMonth, labeledPeriod, utcDay } from "./period.js";

function money(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.abs(amount) : 0;
}

function peopleOn(row) {
  const names = String(row.beneficiary || "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  return names.length ? names : ["Self"];
}

function isSelf(name) {
  return name.toLowerCase() === "self";
}

function periodDays(today, startDay) {
  const { start, end } = labeledPeriod(today, 0, startDay);
  return Math.round((utcDay(end) - utcDay(start)) / 86_400_000) + 1;
}

function frequencyOf(value) {
  return String(value || "monthly").trim().toLowerCase();
}

/** Budget and allowance rates become this payday month’s envelope. */
export function monthShare(amount, frequency, days) {
  const value = money(amount);
  const freq = frequencyOf(frequency);
  if (freq === "daily") {return value * days;}
  if (freq === "weekly") {return value * days / 7;}
  if (freq === "annually" || freq === "annual" || freq === "yearly") {return value / 12;}
  return value;
}

function dueThisMonth(dueMonth, today, startDay) {
  const label = activeMonth(today, startDay);
  const raw = String(dueMonth ?? "").trim();
  if (!raw) {return false;}
  if (/^\d{4}-\d{2}$/.test(raw)) {
    return raw === `${label.getFullYear()}-${String(label.getMonth() + 1).padStart(2, "0")}`;
  }
  const month = Number(raw);
  return Number.isInteger(month) && month === label.getMonth() + 1;
}

/** Recurring bills reserve the cash that leaves this payday month. */
function recurringShare(item, days, today, startDay) {
  const value = money(item?.amount);
  const freq = frequencyOf(item?.frequency);
  if (freq === "daily") {return value * days;}
  if (freq === "weekly") {return value * days / 7;}
  if (freq === "annually" || freq === "annual" || freq === "yearly") {
    if (item?.due_month == null || item?.due_month === "") {return value / 12;}
    return dueThisMonth(item.due_month, today, startDay) ? value : 0;
  }
  return value;
}

export function paydayLabel(today = new Date(), startDay = 25) {
  const label = activeMonth(today, startDay);
  return `${label.getFullYear()}-${String(label.getMonth() + 1).padStart(2, "0")}`;
}

/** A recurring row is paid only for that payday month. A one-time plan stays paid. */
export function isSettled(item, today = new Date(), startDay = 25, once = false) {
  if (item?.paid === true) {return true;}
  const paid = String(item?.paid_month ?? "").trim();
  if (!paid) {return false;}
  if (once) {return true;}
  return paid === paydayLabel(today, startDay);
}

/** Scheduled payments page calls this. The sheet write is separate. */
export function markPaid(item, { today = new Date(), startDay = 25, transactionId = "" } = {}) {
  return {
    ...item,
    paid_month: paydayLabel(today, startDay),
    transaction_id: transactionId || item?.transaction_id || "",
  };
}

function unpaidTotal(items, shareOf, today, startDay, once) {
  return items.reduce((sum, item) => (isSettled(item, today, startDay, once) ? sum : sum + shareOf(item)), 0);
}

function addShare(map, key, share) {
  map.set(key, (map.get(key) || 0) + share);
}

/**
 * Spendable cash for the open month.
 * Remaining reservations stay set aside. Money already spent is subtracted once.
 * A Self share draws that category. Any other name draws that person's allowance.
 */
export function spendableCash({
  transactions = [],
  categories = [],
  recurring = [],
  plans = [],
  allowances = [],
  today = new Date(),
  startDay = 25,
} = {}) {
  const settled = netting(transactions);
  const days = periodDays(today, startDay);
  let income = 0;
  let spent = 0;
  const categorySpent = new Map();
  const allowanceSpent = new Map();

  transactions.forEach((row, index) => {
    if (!row.date || !inLabeledMonth(row.date, today, startDay)) {return;}
    const amount = settled.spend[index];
    if (!amount) {return;}
    if (settled.type[index] === "INCOME") {
      income += amount;
      return;
    }
    if (settled.type[index] !== "EXPENSE") {return;}
    spent += amount;
    const names = peopleOn(row);
    const share = amount / names.length;
    const category = row.category_l1 || "Other";
    for (const name of names) {
      if (isSelf(name)) {
        addShare(categorySpent, category, share);
        if (row.category_l2) {addShare(categorySpent, `${category}\0${row.category_l2}`, share);}
      }
      else {addShare(allowanceSpent, name.toLowerCase(), share);}
    }
  });

  let categoryRemaining = 0;
  const categoryLeft = new Map();
  const budgetUsed = new Map();
  const budgetFigures = new Map();
  for (const category of categories) {
    if (category.type !== "EXPENSE") {continue;}
    const budget = monthShare(
      category.monthlyBudget ?? category.monthly_budget,
      category.budgetFrequency ?? category.budget_frequency,
      days,
    );
    let subRemaining = 0;
    for (const sub of category.l2Budgets ?? []) {
      const subBudget = monthShare(sub.monthlyBudget, sub.budgetFrequency, days);
      if (!subBudget) {continue;}
      const key = `${category.l1}\0${sub.l2}`;
      const subUsed = categorySpent.get(key) || 0;
      budgetUsed.set(key, (subUsed / subBudget) * 100);
      budgetFigures.set(key, { spent: subUsed, limit: subBudget });
      subRemaining += Math.max(0, subBudget - subUsed);
    }
    let parentRemaining = 0;
    if (budget) {
      const used = categorySpent.get(category.l1) || 0;
      budgetUsed.set(category.l1, (used / budget) * 100);
      budgetFigures.set(category.l1, { spent: used, limit: budget });
      parentRemaining = Math.max(0, budget - used);
    }
    // A subcategory budget sits inside its parent's. Reserve the larger so the same money isn't held twice.
    categoryRemaining += Math.max(parentRemaining, subRemaining);
    categoryLeft.set(category.l1, Math.max(parentRemaining, subRemaining));
  }

  const allowanceBudget = new Map();
  for (const row of allowances) {
    const key = String(row.name || "").trim().toLowerCase();
    if (!key || key === "self") {continue;}
    addShare(allowanceBudget, key, monthShare(row.amount ?? row.monthly_allowance, row.frequency ?? row.allowance_frequency, days));
  }
  let allowanceRemaining = 0;
  const allowanceLeft = new Map();
  const allowanceUsed = new Map();
  const allowanceFigures = new Map();
  for (const [key, budget] of allowanceBudget) {
    const used = allowanceSpent.get(key) || 0;
    allowanceUsed.set(key, budget ? (used / budget) * 100 : 0);
    allowanceFigures.set(key, { spent: used, limit: budget });
    allowanceRemaining += Math.max(0, budget - used);
    allowanceLeft.set(key, Math.max(0, budget - used));
  }

  const recurringUnpaid = unpaidTotal(recurring, (item) => recurringShare(item, days, today, startDay), today, startDay, false);
  const plansUnpaid = unpaidTotal(plans, (item) => money(item?.amount), today, startDay, true);
  // A plan inside a budget is already reserved by that budget's remainder, so the budget rows shrink by what plans cover and nothing counts twice.
  const planned = new Map();
  const spread = (items, shareOf, once) => items.forEach((item) => {
    if (isSettled(item, today, startDay, once)) {return;}
    const person = String(item.person || "").trim().toLowerCase();
    const key = person && person !== "self" ? `a\0${person}` : item.category ? `c\0${item.category}` : "";
    if (key) {addShare(planned, key, shareOf(item));}
  });
  spread(recurring, (item) => recurringShare(item, days, today, startDay), false);
  spread(plans, (item) => money(item?.amount), true);
  let coveredCategory = 0;
  for (const [l1, left] of categoryLeft) {coveredCategory += Math.min(left, planned.get(`c\0${l1}`) || 0);}
  let coveredAllowance = 0;
  for (const [name, left] of allowanceLeft) {coveredAllowance += Math.min(left, planned.get(`a\0${name}`) || 0);}
  const categoryOpen = categoryRemaining - coveredCategory;
  const allowanceOpen = allowanceRemaining - coveredAllowance;
  const reserved = categoryOpen + allowanceOpen + recurringUnpaid + plansUnpaid;

  return {
    income,
    spent,
    reserved,
    spendable: income - reserved - spent,
    categoryRemaining,
    categoryOpen,
    allowanceOpen,
    budgetUsed,
    allowanceUsed,
    budgetFigures,
    allowanceFigures,
    allowanceRemaining,
    recurringUnpaid,
    plansUnpaid,
  };
}

const month = new Date(2026, 2, 18);
const food = [{ type: "EXPENSE", l1: "Food", monthlyBudget: 1_000_000 }];
const salary = { type: "INCOME", date: new Date(2026, 2, 2), amount: 10_000_000, signed: 10_000_000, category_l1: "Salary" };

const openMonth = spendableCash({
  transactions: [salary],
  categories: food,
  recurring: [{ amount: 3_000_000 }],
  today: month,
  startDay: 1,
});
if (openMonth.spendable !== 6_000_000 || openMonth.categoryRemaining !== 1_000_000 || openMonth.recurringUnpaid !== 3_000_000) {
  throw new Error("open month reserves budget and unpaid rent");
}

const foodSpend = spendableCash({
  transactions: [
    salary,
    { type: "EXPENSE", date: new Date(2026, 2, 3), amount: 200_000, signed: -200_000, category_l1: "Food", beneficiary: "Self" },
  ],
  categories: food,
  recurring: [{ amount: 3_000_000 }],
  today: month,
  startDay: 1,
});
if (foodSpend.spendable !== 6_000_000 || foodSpend.categoryRemaining !== 800_000 || foodSpend.budgetUsed.get("Food") !== 20) {
  throw new Error("budgeted spend leaves spendable unchanged");
}

const subSpend = spendableCash({
  transactions: [
    salary,
    { type: "EXPENSE", date: new Date(2026, 2, 3), amount: 100_000, signed: -100_000, category_l1: "Food", category_l2: "Coffee", beneficiary: "Self" },
    { type: "EXPENSE", date: new Date(2026, 2, 4), amount: 50_000, signed: -50_000, category_l1: "Food", category_l2: "Lunch", beneficiary: "Self" },
  ],
  categories: [{ type: "EXPENSE", l1: "Food", monthlyBudget: 0, l2Budgets: [{ l2: "Coffee", monthlyBudget: 400_000, budgetFrequency: "monthly" }] }],
  today: month,
  startDay: 1,
});
if (subSpend.categoryRemaining !== 300_000 || subSpend.budgetUsed.get("Food\0Coffee") !== 25) {
  throw new Error("a subcategory budget counts only its own spend");
}

const coffee = spendableCash({
  transactions: [
    salary,
    { type: "EXPENSE", date: new Date(2026, 2, 3), amount: 50_000, signed: -50_000, category_l1: "Coffee", beneficiary: "Self" },
  ],
  categories: food,
  today: month,
  startDay: 1,
});
if (coffee.spendable !== 8_950_000) {
  throw new Error("spend with no budget lowers spendable");
}

const paidRent = spendableCash({
  transactions: [
    salary,
    { type: "EXPENSE", date: new Date(2026, 2, 4), amount: 3_000_000, signed: -3_000_000, category_l1: "Housing", beneficiary: "Self" },
  ],
  categories: food,
  recurring: [{ amount: 3_000_000, paid: true }],
  today: month,
  startDay: 1,
});
if (paidRent.spendable !== 6_000_000 || paidRent.recurringUnpaid !== 0) {
  throw new Error("paid rent drops the reservation and counts the expense once");
}

const split = spendableCash({
  transactions: [
    salary,
    { type: "EXPENSE", date: new Date(2026, 2, 5), amount: 200_000, signed: -200_000, category_l1: "Food", beneficiary: "Self, Ari" },
  ],
  categories: food,
  allowances: [{ name: "Ari", amount: 500_000 }],
  today: month,
  startDay: 1,
});
if (split.spendable !== 8_500_000 || split.categoryRemaining !== 900_000 || split.allowanceRemaining !== 400_000) {
  throw new Error("Self share hits the category, Ari hits the allowance");
}

const overspend = spendableCash({
  transactions: [
    salary,
    { type: "EXPENSE", date: new Date(2026, 2, 6), amount: 1_200_000, signed: -1_200_000, category_l1: "Food", beneficiary: "Self" },
  ],
  categories: food,
  today: month,
  startDay: 1,
});
if (overspend.spendable !== 8_800_000 || overspend.categoryRemaining !== 0) {
  throw new Error("spend past the budget lowers spendable");
}

const dailyBudget = spendableCash({
  transactions: [salary],
  categories: [{ type: "EXPENSE", l1: "Food", monthlyBudget: 10_000, budgetFrequency: "daily" }],
  today: month,
  startDay: 1,
});
if (dailyBudget.categoryRemaining !== 310_000 || dailyBudget.spendable !== 9_690_000) {
  throw new Error("daily budget uses the days in the month");
}

const annualAllowance = spendableCash({
  transactions: [salary],
  allowances: [{ name: "Ari", amount: 1_200_000, frequency: "annually" }],
  today: month,
  startDay: 1,
});
if (split.allowanceUsed.get("ari") !== 20) {
  throw new Error("allowance usage is the person's share over the allowance");
}
if (annualAllowance.allowanceRemaining !== 100_000 || annualAllowance.spendable !== 9_900_000) {
  throw new Error("annual allowance reserves one twelfth this month");
}

const annualBill = spendableCash({
  transactions: [salary],
  recurring: [{ amount: 12_000_000, frequency: "annually", due_month: 3 }],
  today: month,
  startDay: 1,
});
const annualBillLater = spendableCash({
  transactions: [salary],
  recurring: [{ amount: 12_000_000, frequency: "annually", due_month: 4 }],
  today: month,
  startDay: 1,
});
if (annualBill.recurringUnpaid !== 12_000_000 || annualBillLater.recurringUnpaid !== 0) {
  throw new Error("annual recurring reserves the full bill in its due month");
}

const rent = { amount: 3_000_000, frequency: "monthly" };
const paidRentRow = markPaid(rent, { today: month, startDay: 1, transactionId: "fy-2026-03-18-k7mp" });
const nextMonth = new Date(2026, 3, 10);
if (
  paidRentRow.paid_month !== "2026-03"
  || paidRentRow.transaction_id !== "fy-2026-03-18-k7mp"
  || !isSettled(paidRentRow, month, 1, false)
  || isSettled(paidRentRow, nextMonth, 1, false)
) {
  throw new Error("recurring paid mark lasts one payday month");
}

const laptop = markPaid({ amount: 8_000_000 }, { today: month, startDay: 1, transactionId: "fy-2026-03-18-m4qx" });
const laterPlan = spendableCash({
  transactions: [salary],
  plans: [laptop],
  today: nextMonth,
  startDay: 1,
});
if (laterPlan.plansUnpaid !== 0 || !isSettled(laptop, nextMonth, 1, true)) {
  throw new Error("one-time plan stays paid");
}

const nested = spendableCash({
  transactions: [salary],
  categories: [{ type: "EXPENSE", l1: "Bills", monthlyBudget: 1_000_000 }],
  recurring: [{ amount: 400_000, category: "Bills" }],
  plans: [{ amount: 100_000, category: "Bills" }, { amount: 50_000, category: "Gifts" }],
  today: month,
  startDay: 1,
});
if (nested.spendable !== 8_950_000 || nested.categoryOpen !== 500_000 || nested.recurringUnpaid !== 400_000 || nested.plansUnpaid !== 150_000) {
  throw new Error("plans inside a budget are reserved once; plans outside any budget still reserve their own amount");
}

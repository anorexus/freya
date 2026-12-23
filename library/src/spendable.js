import { netting } from "./expense.js";
import { inLabeledMonth, labeledPeriod, utcDay } from "./period.js";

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

function daysThrough(from, end) {
  return Math.round((utcDay(end) - utcDay(from)) / 86_400_000) + 1;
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

/** What a budget still needs before payday. A daily or weekly rate only needs the days left; days already passed are released. */
function stillNeeded(amount, frequency, used, days, daysLeft) {
  const left = Math.max(0, monthShare(amount, frequency, days) - used);
  return ["daily", "weekly"].includes(frequencyOf(frequency)) ? Math.min(left, monthShare(amount, frequency, daysLeft)) : left;
}

function addShare(map, key, share) {
  map.set(key, (map.get(key) || 0) + share);
}

/**
 * What bills, plans, budgets and allowances still need before payday.
 * `recurring` and `plans` carry only the unpaid amount due by then (see dueBeforePayday).
 * Both stand apart from budgets: held on top of them, and `planReceipts` that paid one use up no budget or allowance.
 * A Self share draws that category. Any other name draws that person's allowance.
 */
export function spendableCash({
  transactions = [],
  categories = [],
  recurring = [],
  plans = [],
  planReceipts = new Set(),
  allowances = [],
  today = new Date(),
  startDay = 25,
} = {}) {
  const settled = netting(transactions);
  const { start, end } = labeledPeriod(today, 0, startDay);
  const days = daysThrough(start, end);
  const daysLeft = daysThrough(today, end);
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
    if (planReceipts.has(row.transaction_id)) {return;}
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
  const budgetUsed = new Map();
  const budgetFigures = new Map();
  for (const category of categories) {
    if (category.type !== "EXPENSE") {continue;}
    const budget = monthShare(
      category.monthlyBudget,
      category.budgetFrequency,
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
      subRemaining += stillNeeded(sub.monthlyBudget, sub.budgetFrequency, subUsed, days, daysLeft);
    }
    let parentRemaining = 0;
    if (budget) {
      const used = categorySpent.get(category.l1) || 0;
      budgetUsed.set(category.l1, (used / budget) * 100);
      budgetFigures.set(category.l1, { spent: used, limit: budget });
      parentRemaining = stillNeeded(category.monthlyBudget, category.budgetFrequency, used, days, daysLeft);
    }
    // A subcategory budget sits inside its parent's. Reserve the larger so the same money isn't held twice.
    categoryRemaining += Math.max(parentRemaining, subRemaining);
  }

  const allowanceBudget = new Map();
  const allowanceNeeded = new Map();
  for (const row of allowances) {
    const key = String(row.name || "").trim().toLowerCase();
    if (!key || key === "self") {continue;}
    const amount = row.amount ?? row.monthly_allowance;
    const frequency = row.frequency ?? row.allowance_frequency;
    addShare(allowanceBudget, key, monthShare(amount, frequency, days));
    addShare(allowanceNeeded, key, stillNeeded(amount, frequency, allowanceSpent.get(key) || 0, days, daysLeft));
  }
  let allowanceRemaining = 0;
  const allowanceUsed = new Map();
  const allowanceFigures = new Map();
  for (const [key, budget] of allowanceBudget) {
    const used = allowanceSpent.get(key) || 0;
    allowanceUsed.set(key, budget ? (used / budget) * 100 : 0);
    allowanceFigures.set(key, { spent: used, limit: budget });
    allowanceRemaining += allowanceNeeded.get(key);
  }

  const total = (items) => items.reduce((sum, item) => sum + money(item.amount), 0);
  const recurringUnpaid = total(recurring);
  const plansUnpaid = total(plans);
  const reserved = categoryRemaining + allowanceRemaining + recurringUnpaid + plansUnpaid;

  return {
    income,
    spent,
    reserved,
    categoryRemaining,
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
if (openMonth.reserved !== 4_000_000 || openMonth.categoryRemaining !== 1_000_000 || openMonth.recurringUnpaid !== 3_000_000) {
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
if (foodSpend.reserved !== 3_800_000 || foodSpend.categoryRemaining !== 800_000 || foodSpend.budgetUsed.get("Food") !== 20) {
  throw new Error("budgeted spend shrinks what is held by the same amount");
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
if (coffee.reserved !== 1_000_000 || coffee.spent !== 50_000) {
  throw new Error("spend with no budget releases nothing");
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
if (split.reserved !== 1_300_000 || split.categoryRemaining !== 900_000 || split.allowanceRemaining !== 400_000) {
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
if (overspend.reserved !== 0 || overspend.categoryRemaining !== 0) {
  throw new Error("an overspent budget holds nothing");
}

const dailyBudget = spendableCash({
  transactions: [salary],
  categories: [{ type: "EXPENSE", l1: "Food", monthlyBudget: 10_000, budgetFrequency: "daily" }],
  today: month,
  startDay: 1,
});
if (dailyBudget.categoryRemaining !== 140_000 || dailyBudget.budgetFigures.get("Food").limit !== 310_000) {
  throw new Error("a daily budget holds only the 14 days left, against the whole month's limit");
}

const weeklyAllowance = spendableCash({
  transactions: [{ type: "EXPENSE", date: new Date(2026, 2, 5), amount: 250_000, signed: -250_000, category_l1: "Food", beneficiary: "Ari" }],
  allowances: [{ name: "Ari", amount: 70_000, frequency: "weekly" }],
  today: month,
  startDay: 1,
});
if (Math.round(weeklyAllowance.reserved) !== 60_000) {
  throw new Error("a rate never holds more than what is left of the month's limit");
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
if (annualAllowance.allowanceRemaining !== 100_000 || annualAllowance.reserved !== 100_000) {
  throw new Error("annual allowance reserves one twelfth this month");
}

const apart = spendableCash({
  transactions: [salary],
  categories: [{ type: "EXPENSE", l1: "Bills", monthlyBudget: 1_000_000 }],
  recurring: [{ amount: 400_000 }],
  plans: [{ amount: 150_000 }],
  today: month,
  startDay: 1,
});
if (apart.reserved !== 1_550_000 || apart.categoryRemaining !== 1_000_000 || apart.recurringUnpaid !== 400_000 || apart.plansUnpaid !== 150_000) {
  throw new Error("bills and one-time plans are held on top of budgets");
}

const boughtPlan = spendableCash({
  transactions: [salary, { type: "EXPENSE", date: new Date(2026, 2, 5), amount: 5_000_000, signed: -5_000_000, category_l1: "Food", beneficiary: "Self", transaction_id: "fy-plan" }],
  categories: food,
  planReceipts: new Set(["fy-plan"]),
  today: month,
  startDay: 1,
});
if (boughtPlan.reserved !== 1_000_000 || boughtPlan.spent !== 5_000_000 || boughtPlan.budgetUsed.get("Food") !== 0) {
  throw new Error("paying a bill or plan leaves the category budget whole");
}

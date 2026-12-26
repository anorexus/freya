import { netting } from "./expense.js";
import { countsTowardRunway, creditCardDebt, netWorthOf, unpaidDebt } from "./money.js";
import { PERIOD_START_DAY, activeMonth, periodForMonth, utcDay } from "./period.js";
import { monthShare } from "./spendable.js";

export const TARGET_SAVING = 0.2;
export const RUNWAY_GOALS = [1, 3, 6];
const MONTHS = 6;
const DAY = 86_400_000;
const MONTH_DAYS = 365 / 12;

const monthName = (date) => date.toLocaleDateString("en-GB", { month: "long" });

/** Cash, savings and deposits less what is owed on cards. Investments and other assets stay out. */
export function runwayMoney(wallets) {
  return wallets.reduce((sum, wallet) => (countsTowardRunway(wallet) ? sum + (Number(wallet.balance) || 0) : sum), 0) - creditCardDebt(wallets);
}

/** What moved spending between two months, biggest first. `rest` is everything past the first three. */
function spendingChanges(month, before) {
  const all = [...new Set([...month.categories.keys(), ...before.categories.keys()])]
    .map((name) => ({ name, amount: (month.categories.get(name) ?? 0) - (before.categories.get(name) ?? 0) }))
    .filter((item) => item.amount !== 0)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return { all, top: all.slice(0, 3), rest: all.slice(3).reduce((sum, item) => sum + item.amount, 0) };
}

/**
 * Runway and savings rate from the last six finished payday months. `wallets` carry today's balances.
 * `months` runs oldest to newest; a month's `before` is the month it is compared with, when the ledger covers it.
 */
export function runwaySummary({ transactions = [], wallets = [], today = new Date(), startDay = PERIOD_START_DAY }) {
  const rows = transactions.map((row) => ({ ...row, date: row.date instanceof Date ? row.date : new Date(row.date) }));
  const settled = netting(rows);
  const label = activeMonth(today, startDay);
  const earliest = rows.reduce((min, row) => Math.min(min, utcDay(row.date)), Infinity);
  const windows = [];
  for (let back = MONTHS + 1; back >= 1; back -= 1) {
    const { start, end } = periodForMonth(label.getFullYear(), label.getMonth() - back, startDay);
    // A month the ledger only half covers would drag the figures down.
    if (earliest > utcDay(start) + 6 * DAY) {continue;}
    const date = new Date(label.getFullYear(), label.getMonth() - back, 1);
    windows.push({ date, name: monthName(date), offset: -back, start: utcDay(start), end: utcDay(end), income: 0, expense: 0, categories: new Map() });
  }
  rows.forEach((row, index) => {
    const type = settled.type[index];
    const amount = settled.spend[index];
    if (!amount || (type !== "INCOME" && type !== "EXPENSE")) {return;}
    const day = utcDay(row.date);
    const month = windows.find((item) => day >= item.start && day <= item.end);
    if (!month) {return;}
    if (type === "INCOME") {month.income += amount; return;}
    month.expense += amount;
    const category = row.category_l1 || "Other";
    month.categories.set(category, (month.categories.get(category) ?? 0) + amount);
  });
  windows.forEach((month, index) => {
    month.saved = month.income - month.expense;
    month.rate = month.income > 0 ? month.saved / month.income : null;
    month.before = windows[index - 1] ?? null;
    month.changes = month.before ? spendingChanges(month, month.before) : null;
  });

  const months = windows.slice(-MONTHS);
  const average = (key) => (months.length ? months.reduce((sum, month) => sum + month[key], 0) / months.length : 0);
  const spending = average("expense");
  const income = average("income");
  const money = runwayMoney(wallets);
  const now = utcDay(today);
  const worth = netWorthOf(wallets, unpaidDebt(rows.filter((row) => utcDay(row.date) <= now)));

  // Balances on the day before the first month shown. Without a month before it, opening balances would read as a gain.
  let since = null;
  if (windows.length > MONTHS && rows.every((row) => typeof row.signed === "number")) {
    const moved = new Map();
    for (const row of rows) {
      const day = utcDay(row.date);
      if (day >= months[0].start && day <= now) {moved.set(row.wallet_id, (moved.get(row.wallet_id) ?? 0) + row.signed);}
    }
    const past = wallets.map((wallet) => ({ ...wallet, balance: (Number(wallet.balance) || 0) - (moved.get(wallet.id) ?? 0) }));
    since = {
      name: months[0].before.name,
      money: money - runwayMoney(past),
      worth: worth - netWorthOf(past, unpaidDebt(rows.filter((row) => utcDay(row.date) < months[0].start))),
    };
  }

  return {
    months,
    spending,
    income,
    rate: income > 0 ? (income - spending) / income : null,
    money,
    debt: creditCardDebt(wallets),
    worth,
    runway: spending > 0 ? Math.max(0, money) / spending : null,
    since,
    left: wallets.filter((wallet) => !countsTowardRunway(wallet) && !creditCardDebt([wallet]) && Number(wallet.balance) > 0).map((wallet) => wallet.name),
  };
}

/** Monthly savings to pick from: categories that rose last month, and recurring costs that repeat within a month. */
export function runwayChoices(summary, plans = []) {
  const last = summary.months.at(-1);
  const rises = (last?.changes?.all ?? []).filter((item) => item.amount > 0).slice(0, 3)
    .map((item) => ({ id: `c-${item.name}`, name: item.name, detail: `If you go back to ${last.before.name}'s level`, amount: item.amount }));
  const recurring = plans
    .filter((plan) => plan.kind === "recurring" && plan.active !== false && plan.frequency !== "annually" && plan.amount > 0)
    .map((plan) => ({ id: `p-${plan.id}`, name: plan.name, detail: "If you stop paying this", amount: monthShare(plan.amount, plan.frequency, MONTH_DAYS) }))
    .sort((a, b) => b.amount - a.amount);
  return { rises, recurring };
}

/** The month a goal is reached when `save` is added every month. Null when saving never gets there within ten years. */
export function reachDate(gap, save, today) {
  const count = Math.ceil(gap / save);
  return save > 0 && count <= 120 ? new Date(today.getFullYear(), today.getMonth() + count, 1) : null;
}

const day = (month, date) => new Date(2026, month - 1, date);
const move = (month, type, amount, category_l1) => ({ date: day(month, 10), type, amount, signed: type === "INCOME" ? amount : -amount, category_l1, wallet_id: "bca" });
const check = runwaySummary({
  startDay: 1,
  today: day(9, 5),
  wallets: [
    { id: "bca", balance: 1_600, assetClass: "Cash" },
    { id: "save", balance: 500, assetClass: "Saving" },
    { id: "fund", name: "Fund", balance: 9_000, assetClass: "STOCK" },
    { id: "card", balance: -100, assetClass: "Credit Card" },
  ],
  transactions: [
    { ...move(2, "INCOME", 1_000, "Salary"), date: day(2, 1) },
    ...[3, 4, 5, 6, 7, 8].flatMap((month) => [move(month, "INCOME", 1_000, "Salary"), move(month, "EXPENSE", month === 8 ? 900 : 780, "Dining")]),
    // The month still running stays out of the averages, and a row dated after today out of the balances.
    move(9, "EXPENSE", 400, "Dining"),
  ],
});
if (
  check.months.length !== 6
  || check.spending !== 800
  || check.money !== 2_000
  || check.runway !== 2.5
  || check.left.join() !== "Fund"
  || check.months.at(-1).rate !== 0.1
  || check.months.at(-1).changes.top[0].amount !== 120
  || check.since.name !== "February"
  || check.since.money !== 1_200
  || runwayChoices(check, [{ id: "n", kind: "recurring", name: "Netflix", amount: 50, frequency: "monthly" }, { id: "t", kind: "recurring", name: "Tax", amount: 50, frequency: "annually" }]).recurring.length !== 1
  || reachDate(400, 150, day(9, 5)).getMonth() !== 11
  || reachDate(400, 0, day(9, 5)) !== null
  || runwaySummary({}).runway !== null
) {
  throw new Error("runway counts cash and savings less card debt over average spending in finished months, without investments");
}

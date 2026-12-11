import { netting } from "./expense.js";
import { availableLiquidity } from "./money.js";
import { PERIOD_START_DAY, activeMonth } from "./period.js";

const BAND = { negative: 25, warning: 50, positive: 100 };
const TARGET_SAVING = 0.2;
const TARGET_MONTHS = 6;

function monthlyAverages(transactions, startDay) {
  const settled = netting(transactions);
  const months = new Map();
  transactions.forEach((transaction, index) => {
    const type = settled.type[index];
    if (type !== "INCOME" && type !== "EXPENSE" || !transaction.date) {return;}
    const amount = settled.spend[index];
    if (!amount) {return;}
    const label = activeMonth(transaction.date, startDay);
    const key = `${label.getFullYear()}-${label.getMonth()}`;
    const row = months.get(key) || { income: 0, expense: 0 };
    row[type === "INCOME" ? "income" : "expense"] += amount;
    months.set(key, row);
  });
  let income = 0;
  let expense = 0;
  for (const row of months.values()) {
    income += row.income;
    expense += row.expense;
  }
  const count = months.size;
  return {
    income: count ? income / count : 0,
    expense: count ? expense / count : 0,
  };
}

function savingLevel(rate) {
  if (rate == null || rate < 0) {return "negative";}
  if (rate < TARGET_SAVING) {return "warning";}
  return "positive";
}

function signedLevel(amount) {
  if (amount < 0) {return "negative";}
  if (amount === 0) {return "warning";}
  return "positive";
}

function coverLevel(months) {
  if (months == null || months < 1) {return "negative";}
  if (months < TARGET_MONTHS) {return "warning";}
  return "positive";
}

export function healthLevel(score) {
  if (score >= 88) {return "positive";}
  if (score >= 40) {return "warning";}
  return "negative";
}

/** Rupiah still needed to reach a 20% saving rate. */
export function savingGap(income, expense) {
  return expense - (1 - TARGET_SAVING) * income;
}

/** Rupiah of liquidity still needed to cover six months of spending. */
export function coverGap(cash, expense) {
  return TARGET_MONTHS * expense - cash;
}

export function financialHealth({ transactions = [], wallets = [], startDay = PERIOD_START_DAY } = {}) {
  const { income, expense } = monthlyAverages(transactions, startDay);
  const net = income - expense;
  const rate = income > 0 ? net / income : null;
  const cash = availableLiquidity(wallets);
  const worth = wallets.reduce((sum, wallet) => sum + (Number(wallet.balance) || 0), 0);
  const months = expense > 0 ? cash / expense : null;
  const saveGap = savingGap(income, expense);
  const fundGap = coverGap(cash, expense);

  const indicators = [
    {
      id: "saving",
      name: "Saving habit",
      level: savingLevel(rate),
      kind: "share",
      amount: rate,
      detail: rate != null && rate < 0 ? "Expenses exceeded income." : "Share of income kept.",
      target: "At least 20%",
      gap: saveGap,
    },
    {
      id: "cashflow",
      name: "Cash flow",
      level: signedLevel(net),
      kind: "money",
      amount: net,
      detail: "Average monthly cash flow.",
      target: "Income exceeds expenses",
      gap: net < 0 ? -net : 0,
    },
    {
      id: "worth",
      name: "Net worth",
      level: signedLevel(worth),
      kind: "money",
      amount: worth,
      detail: worth > 0 ? "Assets exceed debt." : "Debt exceeds assets.",
      target: "Assets exceed debt",
      gap: worth < 0 ? -worth : 0,
    },
    {
      id: "cover",
      name: "Emergency fund",
      level: coverLevel(months),
      kind: "months",
      amount: months,
      detail: "Available liquidity divided by monthly expenses.",
      target: "6 months",
      gap: expense > 0 ? fundGap : 0,
    },
  ];

  const score = indicators.reduce((sum, item) => sum + BAND[item.level], 0) / indicators.length;
  return {
    score,
    level: healthLevel(score),
    indicators,
  };
}

if (
  healthLevel(50) !== "warning"
  || healthLevel(75) !== "warning"
  || healthLevel(100) !== "positive"
  || healthLevel(25) !== "negative"
  || Math.round(savingGap(458_650, 1_681_657)) !== 1_314_737
  || Math.round(coverGap(3_593_977, 1_681_657)) !== 6_495_965
  || financialHealth({
    transactions: [],
    wallets: [{ balance: 4_197_232 }, { balance: -1, assetClass: "Credit Card" }],
  }).score !== 50
) {
  throw new Error("financial health");
}

import { inLabeledMonth } from "./period.js";

function signedAmount(row) {
  const value = typeof row.signed === "number" ? row.signed : Number(row.amount);
  return Number.isFinite(value) ? value : 0;
}

function when(row, index) {
  const raw = row.date;
  const time = raw instanceof Date ? raw.getTime() : Date.parse(raw);
  return Number.isFinite(time) ? time : index;
}

/** What still counts. A later opposite line reduces the receipt's other lines, earliest first. Anything left over counts on that later line, as income when the money came in. */
export function netting(transactions) {
  const spend = transactions.map((row) => (
    row.type === "INCOME" || row.type === "EXPENSE" ? Math.abs(signedAmount(row)) : 0
  ));
  const type = transactions.map((row) => row.type);
  const groups = new Map();
  transactions.forEach((row, index) => {
    const id = row.transaction_id ?? row.transactionId ?? "";
    if (!id || (row.type !== "INCOME" && row.type !== "EXPENSE")) {return;}
    const list = groups.get(id);
    if (list) {list.push(index);}
    else {groups.set(id, [index]);}
  });
  for (const indexes of groups.values()) {
    if (indexes.length < 2) {continue;}
    const ordered = [...indexes].sort((a, b) => when(transactions[a], a) - when(transactions[b], b) || a - b);
    const base = ordered[0];
    const baseSign = Math.sign(signedAmount(transactions[base]));
    if (baseSign === 0) {continue;}
    const debits = ordered.filter((index) => Math.sign(signedAmount(transactions[index])) === baseSign);
    for (const index of ordered.slice(1)) {
      const sign = Math.sign(signedAmount(transactions[index]));
      if (sign === 0 || sign === baseSign) {continue;}
      let extra = Math.abs(signedAmount(transactions[index]));
      for (const debit of debits) {
        const used = Math.min(spend[debit], extra);
        spend[debit] -= used;
        extra -= used;
      }
      spend[index] = extra;
      if (extra > 0) {type[index] = sign > 0 ? "INCOME" : "EXPENSE";}
    }
  }
  return { spend, type };
}

export function netSpend(transactions) {
  return netting(transactions).spend;
}

const refundCheck = netSpend([
  { type: "EXPENSE", amount: 50, signed: -50, transaction_id: "id1", date: "2026-12-01" },
  { type: "EXPENSE", amount: 25, signed: 25, transaction_id: "id1", date: "2026-12-02" },
  { type: "EXPENSE", amount: 30, signed: -30, transaction_id: "mix", date: "2026-12-01" },
  { type: "EXPENSE", amount: 20, signed: -20, transaction_id: "mix", date: "2026-12-01" },
  { type: "EXPENSE", amount: 10, signed: 10, transaction_id: "mix", date: "2026-12-03" },
  { type: "EXPENSE", amount: 40, signed: -40, transaction_id: "over", date: "2026-12-01" },
  { type: "EXPENSE", amount: 60, signed: 60, transaction_id: "over", date: "2026-12-02" },
  { type: "INCOME", amount: 100, signed: 100, transaction_id: "int", date: "2026-12-01" },
  { type: "EXPENSE", amount: 10, signed: -10, transaction_id: "int", date: "2026-12-01" },
]);
if (refundCheck.join() !== "25,0,20,20,0,0,20,90,0") {throw new Error("refund net");}
const planCheck = netSpend([
  { type: "EXPENSE", amount: 30, signed: -30, transaction_id: "buy", date: "2026-12-01" },
  { type: "EXPENSE", amount: 20, signed: -20, transaction_id: "buy", date: "2026-12-01" },
  { type: "EXPENSE", amount: 30, signed: 30, transaction_id: "buy", date: "2026-12-01" },
  { type: "EXPENSE", amount: 20, signed: 20, transaction_id: "buy", date: "2026-12-01" },
]);
if (planCheck.join() !== "0,0,0,0") {throw new Error("installment plan nets every line of the purchase");}
const overType = netting([
  { type: "EXPENSE", amount: 40, signed: -40, transaction_id: "over", date: "2026-12-01" },
  { type: "EXPENSE", amount: 60, signed: 60, transaction_id: "over", date: "2026-12-02" },
]).type;
if (overType[1] !== "INCOME") {throw new Error("refund extra is income");}

/** Rows at their net amount, without the cancelled ones, so a later filter can't separate a refund from its purchase. Netting them again changes nothing. `source` is the untouched row. */
export function settledRows(transactions) {
  const settled = netting(transactions);
  return transactions.flatMap((row, index) => {
    if (row.type !== "INCOME" && row.type !== "EXPENSE") {return [row];}
    const amount = settled.spend[index];
    return amount > 0 ? [{ ...row, type: settled.type[index], amount, signed: Math.sign(signedAmount(row)) * amount, source: row }] : [];
  });
}

const settledCheck = settledRows([
  { type: "EXPENSE", amount: 50, signed: -50, transaction_id: "part", date: "2026-12-01" },
  { type: "INCOME", amount: 45, signed: 45, transaction_id: "part", date: "2026-12-02" },
  { type: "EXPENSE", amount: 40, signed: -40, transaction_id: "over", date: "2026-12-01" },
  { type: "EXPENSE", amount: 60, signed: 60, transaction_id: "over", date: "2026-12-02" },
  { type: "TRANSFER", amount: 8, signed: -8, transaction_id: "move", date: "2026-12-01" },
]);
if (settledCheck.map((row) => `${row.type}:${row.signed}`).join() !== "EXPENSE:-5,INCOME:20,TRANSFER:-8" || netSpend(settledCheck).join() !== "5,20,0" || settledCheck[0].source.amount !== 50) {
  throw new Error("settled rows keep the net amount");
}

/** One receipt's amounts, positive in the direction the money went overall and negative against it. A receipt that nets to zero follows its earliest line. */
export function receiptAmounts(lines) {
  const amounts = lines.map(signedAmount);
  const net = Math.round(amounts.reduce((sum, amount) => sum + amount, 0) * 100);
  const first = lines.map((_, index) => index).sort((a, b) => when(lines[a], a) - when(lines[b], b) || a - b)[0];
  const direction = Math.sign(net || amounts[first]) || 1;
  return amounts.map((amount) => amount * direction);
}

const buy = { signed: -1_605_500, date: "2026-12-01" };
const refund = (signed) => ({ signed, date: "2026-12-02" });
for (const [lines, expected] of [
  [[buy, refund(1_600_000)], "1605500,-1600000"],
  [[refund(1_605_500), buy], "-1605500,1605500"],
  [[buy, refund(1_700_000)], "-1605500,1700000"],
  [[{ signed: 1000 }, { signed: -100 }], "1000,-100"],
  [[{ signed: -30 }, { signed: -20 }], "30,20"],
  [[{ amount: 30 }, { amount: 20 }], "30,20"],
]) {
  if (receiptAmounts(lines).join() !== expected) {throw new Error("receipt line signs");}
}

export function expenseBreakdown(transactions, categories, today = new Date(), startDay = 25, type = "EXPENSE") {
  const colors = new Map(
    categories.filter((category) => category.type === type).map((category) => [category.l1, category.color]),
  );
  const totals = new Map();
  const settled = netting(transactions);

  transactions.forEach((transaction, index) => {
    if (settled.type[index] !== type || !inLabeledMonth(transaction.date, today, startDay)) {return;}
    const amount = settled.spend[index];
    if (!amount) {return;}
    const name = transaction.category_l1 || "Other";
    totals.set(name, (totals.get(name) || 0) + amount);
  });

  const slices = [...totals.entries()]
    .map(([name, amount]) => ({
      name,
      amount,
      color: colors.get(name) || "#9e9e9e",
    }))
    .sort((a, b) => b.amount - a.amount);

  const total = slices.reduce((sum, slice) => sum + slice.amount, 0);
  const top = slices[0] ?? null;

  return {
    total,
    slices,
    top,
    topShare: top && total > 0 ? top.amount / total : 0,
  };
}

const incomeBreakdownCheck = expenseBreakdown(
  [
    { type: "INCOME", date: new Date(2026, 11, 2), amount: 20, category_l1: "Salary" },
    { type: "EXPENSE", date: new Date(2026, 11, 2), amount: 5, category_l1: "Food" },
  ],
  [{ type: "INCOME", l1: "Salary", color: "#00BCD4" }],
  new Date(2026, 11, 9),
  1,
  "INCOME",
);
if (incomeBreakdownCheck.total !== 20 || incomeBreakdownCheck.slices.length !== 1 || incomeBreakdownCheck.slices[0].name !== "Salary") {
  throw new Error("income breakdown");
}

function mixHex(hex, toward, amount) {
  const channels = (value) => {
    const raw = value.replace("#", "");
    const full = raw.length === 3 ? raw.split("").map((char) => char + char).join("") : raw;
    const parsed = Number.parseInt(full, 16);
    return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
  };
  const [red, green, blue] = channels(hex);
  const [towardRed, towardGreen, towardBlue] = channels(toward);
  const mix = (from, to) => Math.round(from + (to - from) * amount).toString(16).padStart(2, "0");
  return `#${mix(red, towardRed)}${mix(green, towardGreen)}${mix(blue, towardBlue)}`;
}

function subcategoryColor(hex, index, count) {
  if (count <= 1) {return hex;}
  const step = index / (count - 1);
  return mixHex(hex, step < 0.5 ? "#FFFFFF" : "#141416", Math.min(0.62, Math.abs(step - 0.28) * 0.9));
}

/** Blank category_l2 keeps the parent category name. */
export function subcategoryName(parent, categoryL2) {
  return categoryL2?.trim() || parent;
}

export function subcategoryBreakdown(transactions, categories, parent, today = new Date(), startDay = 25) {
  const parentCategory = categories.find((category) => category.type === "EXPENSE" && category.l1 === parent);
  const base = parentCategory?.color || "#9e9e9e";
  const totals = new Map();

  const settled = netting(transactions);
  transactions.forEach((transaction, index) => {
    if (settled.type[index] !== "EXPENSE" || !settled.spend[index] || !inLabeledMonth(transaction.date, today, startDay)) {return;}
    if ((transaction.category_l1 || "Other") !== parent) {return;}
    const name = subcategoryName(parent, transaction.category_l2);
    totals.set(name, (totals.get(name) || 0) + settled.spend[index]);
  });

  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const slices = ranked.map(([name, amount], index) => ({
    name,
    amount,
    color: subcategoryColor(base, index, ranked.length),
  }));
  const total = slices.reduce((sum, slice) => sum + slice.amount, 0);
  return { total, slices };
}

const subcategoryCheck = subcategoryBreakdown(
  [
    { type: "EXPENSE", date: new Date(2026, 11, 2), amount: 10, category_l1: "Food", category_l2: "Cafe" },
    { type: "EXPENSE", date: new Date(2026, 11, 3), amount: 30, category_l1: "Food", category_l2: "Groceries" },
    { type: "EXPENSE", date: new Date(2026, 11, 4), amount: 7, category_l1: "Food", category_l2: "" },
    { type: "EXPENSE", date: new Date(2026, 11, 3), amount: 5, category_l1: "Rent", category_l2: "" },
  ],
  [{ type: "EXPENSE", l1: "Food", color: "#3F51B5" }],
  "Food",
  new Date(2026, 11, 9),
  1,
);
if (subcategoryCheck.total !== 47 || subcategoryCheck.slices.length !== 3 || subcategoryCheck.slices[0].name !== "Groceries" || !subcategoryCheck.slices.some((slice) => slice.name === "Food")) {
  throw new Error("subcategory breakdown");
}

/** Money that arrived in one wallet. Transfer out stays out. */
export function transferInBreakdown(transactions, categories, today = new Date(), startDay = 25) {
  const colors = new Map(
    categories.filter((category) => category.type === "TRANSFER").map((category) => [category.l1, category.color]),
  );
  const totals = new Map();
  transactions.forEach((row) => {
    if (row.type !== "TRANSFER") {return;}
    const signed = typeof row.signed === "number" ? row.signed : Number(row.amount);
    if (!(signed > 0) || !inLabeledMonth(row.date, today, startDay)) {return;}
    const name = row.category_l1 || "Transfer In";
    totals.set(name, (totals.get(name) || 0) + signed);
  });
  const slices = [...totals.entries()]
    .map(([name, amount]) => ({ name, amount, color: colors.get(name) || "#607D8B" }))
    .sort((left, right) => right.amount - left.amount);
  return { total: slices.reduce((sum, slice) => sum + slice.amount, 0), slices };
}

const transferInCheck = transferInBreakdown(
  [
    { type: "TRANSFER", date: new Date(2026, 11, 2), amount: 8, signed: 8, category_l1: "Transfer In" },
    { type: "TRANSFER", date: new Date(2026, 11, 2), amount: 8, signed: -8, category_l1: "Transfer Out" },
    { type: "INCOME", date: new Date(2026, 11, 2), amount: 3, signed: 3, category_l1: "Salary" },
  ],
  [],
  new Date(2026, 11, 9),
  1,
);
if (transferInCheck.total !== 8 || transferInCheck.slices.length !== 1 || transferInCheck.slices[0].name !== "Transfer In") {
  throw new Error("transfer in only");
}

export function formatShare(share) {
  return `${(share * 100).toFixed(1)}%`;
}

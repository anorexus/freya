import { netting } from "../../library/src/expense.js";
import { monthEnd, shiftMonth } from "./money";
import type { ParsedRow, Receipt } from "./types";

export type MonthPoint = {
  key: string;
  label: string;
  income: number;
  expense: number;
};

export type DayPoint = {
  key: string;
  label: string;
  amount: number;
  isToday: boolean;
};

export type CategorySlice = {
  categoryL1: string;
  categoryL2: string;
  amount: number;
  share: number;
};

export function groupReceipts(rows: Array<ParsedRow>): Array<Receipt> {
  const groups = new Map<string, Array<ParsedRow>>();
  for (const row of rows) {
    const list = groups.get(row.transactionId);
    if (list) {list.push(row);}
    else {groups.set(row.transactionId, [row]);}
  }

  const receipts: Array<Receipt> = [];
  for (const [transactionId, lines] of groups) {
    lines.sort((a, b) => a.rowNumber - b.rowNumber);
    const first = lines[0];
    const categories = [...new Set(lines.map((line) => line.categoryL1))];
    receipts.push({
      transactionId,
      date: first.date,
      time: first.time,
      type: first.type,
      notes: first.notes,
      lines,
      total: receiptTotal(lines),
      categories,
    });
  }

  receipts.sort((a, b) => b.date.localeCompare(a.date) || b.lines[0].rowNumber - a.lines[0].rowNumber);
  return receipts;
}

export function groupByMonth(receipts: Array<Receipt>): Array<{ key: string; receipts: Receipt[] }> {
  const groups: Array<{ key: string; receipts: Receipt[] }> = [];
  for (const receipt of receipts) {
    const key = receipt.date.slice(0, 7);
    const current = groups.at(-1);
    if (current?.key === key) {current.receipts.push(receipt);}
    else {groups.push({ key, receipts: [receipt] });}
  }
  return groups;
}

export function receiptMatches(receipt: Receipt, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) {return true;}
  const haystack = [
    receipt.notes,
    receipt.type,
    receipt.categories.join(" "),
    ...receipt.lines.flatMap((line) => [line.categoryL1, line.categoryL2, line.itemName, line.notes]),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

export function monthTotals(rows: Array<ParsedRow>, month: string) {
  const inMonth = rows.filter((row) => row.date.startsWith(month) && row.type !== "TRANSFER");
  const settled = netting(rows);
  const income = rows.reduce((total, row, index) => (
    row.date.startsWith(month) && settled.type[index] === "INCOME" ? total + settled.spend[index] : total
  ), 0);
  const expense = rows.reduce((total, row, index) => (
    row.date.startsWith(month) && settled.type[index] === "EXPENSE" ? total + settled.spend[index] : total
  ), 0);
  return {
    income,
    expense,
    net: income - expense,
    receipts: new Set(inMonth.map((row) => row.transactionId)).size,
    skus: inMonth.length,
  };
}

export function trailingMonthSeries(rows: Array<ParsedRow>, anchor: string, count = 6): Array<MonthPoint> {
  const current = anchor.slice(0, 7);
  const points: Array<MonthPoint> = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const key = shiftMonth(`${current}-01`, -offset);
    const totals = monthTotals(rows, key);
    points.push({
      key,
      label: new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(
        new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1)),
      ),
      income: totals.income,
      expense: totals.expense,
    });
  }
  return points;
}

export function trailingExpenseDays(rows: Array<ParsedRow>, anchor: string, count = 7): Array<DayPoint> {
  const points: Array<DayPoint> = [];
  const settled = netting(rows);
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const key = addUtcDays(anchor, -offset);
    const amount = rows.reduce((total, row, index) => (
      row.date === key && settled.type[index] === "EXPENSE" ? total + settled.spend[index] : total
    ), 0);
    points.push({
      key,
      label: String(Number(key.slice(8, 10))),
      amount,
      isToday: key === anchor,
    });
  }
  return points;
}

export function categoryBreakdown(rows: Array<ParsedRow>, from: string, to: string): Array<CategorySlice> {
  const buckets = new Map<string, CategorySlice>();
  const settled = netting(rows);
  rows.forEach((row, index) => {
    const amount = settled.spend[index];
    if (settled.type[index] !== "EXPENSE" || amount <= 0 || row.date < from || row.date > to) {return;}
    const categoryL2 = row.categoryL2 || "—";
    const key = `${row.categoryL1}\u0000${categoryL2}`;
    const current = buckets.get(key);
    if (current) {current.amount += amount;}
    else {buckets.set(key, { categoryL1: row.categoryL1, categoryL2, amount, share: 0 });}
  });
  const total = [...buckets.values()].reduce((sum, slice) => sum + slice.amount, 0);
  return [...buckets.values()]
    .map((slice) => ({ ...slice, share: total === 0 ? 0 : slice.amount / total }))
    .sort((a, b) => b.amount - a.amount || a.categoryL1.localeCompare(b.categoryL1));
}

export function rangeForPreset(preset: "month" | "six" | "all", anchor: string): { from: string; to: string } {
  const month = anchor.slice(0, 7);
  if (preset === "all") {return { from: "0000-01-01", to: "9999-12-31" };}
  if (preset === "six") {return { from: `${shiftMonth(`${month}-01`, -5)}-01`, to: monthEnd(month) };}
  return { from: `${month}-01`, to: monthEnd(month) };
}

function receiptTotal(lines: Array<ParsedRow>): number {
  return netting(lines).spend.reduce((sum: number, amount: number) => sum + amount, 0);
}

function addUtcDays(iso: string, delta: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

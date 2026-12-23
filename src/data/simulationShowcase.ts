import { installmentMonths, monthlyDate } from "../../library/src/installment.js";
import { paydayDate } from "../../library/src/period.js";
import type { StoredRow } from "../domain/types";
import { parseLedgerStamp, todayISO } from "../domain/money";
import { RECURRING_HEADERS, plansFromSheet, PLAN_HEADERS, recurringFromSheet } from "./plans";
import type { PlanRecord } from "./plans";

/*
 * Sample rows and plans that use every Freya feature: payday salary, bills tied to plans, allowances,
 * installments, refunds, transfers, savings and credit cards.
 * Generated ids are `sim-YYYY-MM-DD-name`; the date is the day the row first shows.
 */
const FIRST = "2025-12-01";
const LAST = "2027-12-31";
const MONTHS = Array.from({ length: 25 }, (_, index) => monthlyDate(FIRST, index).slice(0, 7));
const PEOPLE = [{ id: "Adi", name: "Adi" }, { id: "Sari", name: "Sari" }];

const RECURRING = recurringFromSheet([...RECURRING_HEADERS], [
  ["rp-rent", "Monthly rent", "4500000", "monthly", "1", "Other Expenses", "", "", ""],
  ["rp-scho", "School fee", "2150000", "monthly", "25", "Family", "Education", "Adi", ""],
  ["rp-epeb", "PLN", "1000000", "monthly", "25", "Bills & Utilities", "Electricity", "", "PLN"],
  ["rp-myre", "MyRepublic", "312579", "monthly", "14", "Bills & Utilities", "Internet", "", "MyRepublic"],
  ["rp-netf", "Netflix", "186000", "monthly", "20", "Bills & Utilities", "Subscription", "", "Netflix"],
  ["rp-yutu", "YouTube", "89000", "monthly", "11", "Bills & Utilities", "Subscription", "", "YouTube"],
  ["rp-gggg", "Google AI Plus / Google One", "83250", "monthly", "14", "Bills & Utilities", "Subscription", "", "Google"],
  ["rp-cccc", "iCloud+ 200 GB", "59000", "monthly", "28", "Bills & Utilities", "Subscription", "", "Apple"],
  ["rp-cade", "Claude", "330000", "monthly", "8", "Productivity", "Workspace", "", "Claude"],
  ["rp-cean", "House cleaner", "150000", "weekly", "saturday", "Other Expenses", "", "", ""],
  ["rp-pass", "Commuter pass", "250000", "monthly", "3", "Transportation", "", "Sari", ""],
  ["rp-taxx", "Vehicle tax", "1850000", "annually", "03-14", "Tax", "Vehicle tax", "", ""],
], PEOPLE);

const ONCE = plansFromSheet([...PLAN_HEADERS], [
  ["rp-dent", "Dentist visit", "600000", "2026-12-10", "Health", "Body Care", "", ""],
  ["rp-tran", "New Year train tickets", "1400000", "2026-12-30", "Travel", "", "", ""],
  ["rp-gift", "Adi's birthday gift", "500000", "2027-01-16", "Family", "Toy and Entertainment", "Adi", ""],
  ["rp-desk", "Standing desk", "2400000", "2027-02-20", "Productivity", "Workspace", "", ""],
  ["rp-heid", "Lebaran gifts", "2500000", "2027-03-05", "Gifts & Donations", "", "", ""],
  ["rp-trex", "Family holiday", "5000000", "2027-06-19", "Travel", "", "", ""],
  ["rp-heth", "Health checkup", "1200000", "2027-08-07", "Health", "", "", ""],
  ["rp-gear", "Motorbike service", "900000", "2027-10-09", "Transportation", "Maintenance", "", ""],
  ["rp-zakt", "Year-end donation", "1000000", "2027-12-11", "Gifts & Donations", "", "", ""],
], PEOPLE);

/** Amounts by month; each carries forward until the next. An inactive budget was stopped at its zero month. */
function budget(id: string, category: string, categoryL2: string, months: Array<[string, number]>, frequency = "monthly", active = true): PlanRecord {
  return {
    id, kind: "budget", name: categoryL2 || category, category, categoryL2, frequency, active,
    amount: months[months.length - 1][1],
    history: months.map(([month, amount]) => ({ budgetId: id, month, amount, note: "" })),
    personId: "", every: "", date: "2026-11-01", paidMonth: "", transactionId: "", rowNumber: 0,
  };
}

function allowance(name: string, amount: number, frequency: string, every: string): PlanRecord {
  return { id: `allowance-${name}`, kind: "allowance", name, amount, frequency, every, personId: name, category: "", categoryL2: "", date: "2026-11-01", paidMonth: "", transactionId: "", rowNumber: 0 };
}

// Bills stand apart from budgets from 2027-01, so these drop what their bills took.
const BUDGETS: Array<PlanRecord> = [
  budget("bg-bbbb", "Bills & Utilities", "", [["2025-12", 1_650_000], ["2026-06", 1_729_829], ["2027-01", 0]]),
  budget("bg-fffd", "Food & Beverages", "", [["2025-12", 2_200_000], ["2026-07", 2_000_000]]),
  budget("bg-cafe", "Food & Beverages", "Coffee", [["2025-12", 1_500_000], ["2026-07", 1_300_000]]),
  budget("bg-shop", "Shopping", "", [["2025-12", 5_500_000], ["2026-09", 4_000_000]]),
  budget("bg-gggg", "Shopping", "Groceries", [["2025-12", 1_300_000]]),
  budget("bg-heth", "Health", "", [["2025-12", 1_200_000]]),
  budget("bg-rent", "Other Expenses", "", [["2025-12", 5_300_000], ["2027-01", 200_000]]),
  budget("bg-tran", "Transportation", "", [["2025-12", 175_000]], "weekly"),
  budget("bg-prod", "Productivity", "", [["2025-12", 5_400_000], ["2027-01", 1_440_000]], "annually"),
  budget("bg-enter", "Entertainment", "", [["2025-12", 250_000], ["2026-11", 0]], "monthly", false),
];

const PLANS = [...ONCE, ...RECURRING, ...BUDGETS, allowance("Adi", 850_000, "monthly", "25"), allowance("Sari", 190_000, "weekly", "monday")];

/** One-time plans show up 30 days ahead: later ones would crowd the planner. */
export function samplePlans(today: string): Array<PlanRecord> {
  const ahead = shiftDays(today, 30);
  return PLANS.filter((plan) => plan.kind !== "once" || plan.date <= ahead);
}

function shiftDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  return todayISO(new Date(year, month - 1, day + days));
}

function stamp(iso: string, time: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${month}/${day}/${year} ${time}:00`;
}

type Line = { amount: number; l1: string; l2?: string; name: string };

function receipt(id: string, iso: string, time: string, type: StoredRow["type"], wallet: string, lines: Array<Line>, beneficiary = "Self", notes = ""): Array<StoredRow> {
  return lines.map((line) => ({
    transaction_id: id, date: stamp(iso, time), type, amount: String(line.amount), category_l1: line.l1, category_l2: line.l2 ?? "",
    item_name: line.name, notes, wallet_id: wallet, beneficiary,
  }));
}

function transfer(iso: string, from: string, to: string, amount: number, notes: string): Array<StoredRow> {
  const id = `sim-${iso}-${from}-${to}`.replaceAll(" ", "").toLowerCase();
  return [
    ...receipt(`${id}-out`, iso, "09:15", "TRANSFER", from, [{ amount: -amount, l1: "Transfer Out", name: `Transfer from "${from}"` }], "", notes),
    ...receipt(`${id}-in`, iso, "09:15", "TRANSFER", to, [{ amount, l1: "Transfer In", name: `Transfer to "${to}"` }], "", notes),
  ];
}

function occurrences(plan: PlanRecord): Array<string> {
  if (plan.kind === "once") {return [plan.date];}
  if (plan.frequency === "monthly") {return MONTHS.map((month) => `${month}-${plan.every.padStart(2, "0")}`);}
  if (plan.frequency === "annually") {return ["2026", "2027"].map((year) => `${year}-${plan.every}`);}
  const days: Array<string> = [];
  // 6 Dec 2025 is the first Saturday.
  for (let day = "2025-12-06"; day <= LAST; day = shiftDays(day, 7)) {days.push(day);}
  return days;
}

/** The transaction that paid each plan, by due date. YouTube is left unlinked so "Mark as paid" can be tried. */
export const SAMPLE_PAYMENTS: Array<{ plan: PlanRecord; due: string; transactionId: string }> = [...ONCE, ...RECURRING]
  .flatMap((plan) => occurrences(plan).map((due) => ({ plan, due, transactionId: `sim-${due}-${plan.id}` })))
  .filter(({ plan }) => plan.id !== "rp-yutu");

const POWER = [0.92, 1.04, 0.88, 0.97, 1.08, 0.95, 0.9, 1.02, 1.1, 0.96, 0.93, 1.05];

function planRows(): Array<StoredRow> {
  return [...ONCE, ...RECURRING].flatMap((plan) => occurrences(plan).flatMap((due) => {
    const paid = plan.id === "rp-epeb" ? Math.round(plan.amount * POWER[Number(due.slice(5, 7)) - 1]) : plan.kind === "once" ? Math.round(plan.amount * 0.95) : plan.amount;
    const wallet = plan.biller && plan.biller !== "PLN" ? "Jenius 4607" : plan.id === "rp-cean" ? "Main Cash" : "BCA";
    return receipt(`sim-${due}-${plan.id}`, due, "08:30", "EXPENSE", wallet, [{ amount: -paid, l1: plan.category, l2: plan.categoryL2, name: plan.name }], plan.beneficiary || "Self");
  }));
}

function incomeRows(): Array<StoredRow> {
  return MONTHS.flatMap((month, index) => {
    const [year, number] = month.split("-").map(Number);
    const payday = todayISO(paydayDate(year, number - 1));
    const rows = receipt(`sim-${payday}-salary`, payday, "07:00", "INCOME", "BCA", [{ amount: payday < "2026-12-01" ? 30_000_000 : 34_000_000, l1: "Salary", name: "Salary" }]);
    rows.push(...receipt(`sim-${month}-28-interest`, `${month}-28`, "06:00", "INCOME", "Flexi Saver", [{ amount: 95_000 + index * 6_000, l1: "Interest Money", name: "Savings interest" }]));
    rows.push(...receipt(`sim-${month}-18-cashback`, `${month}-18`, "10:05", "INCOME", "Jenius", [{ amount: 45_000, l1: "Cashback", name: "Card cashback" }]));
    if (index % 2 === 1) {rows.push(...receipt(`sim-${month}-19-side`, `${month}-19`, "16:20", "INCOME", "Jenius", [{ amount: 1_200_000, l1: "Other income", name: "Design side work" }]));}
    if (index % 4 === 2) {rows.push(...receipt(`sim-${month}-21-claim`, `${month}-21`, "11:40", "INCOME", "BCA", [{ amount: 425_000, l1: "Reimbursement", name: "Office claim" }]));}
    return rows;
  }).concat(
    receipt("sim-2026-03-09-thr", "2026-03-09", "07:00", "INCOME", "BCA", [{ amount: 30_000_000, l1: "Other income", name: "THR" }]),
    receipt("sim-2027-02-26-thr", "2027-02-26", "07:00", "INCOME", "BCA", [{ amount: 34_000_000, l1: "Other income", name: "THR" }]),
  );
}

function lifeRows(): Array<StoredRow> {
  return MONTHS.flatMap((month, index) => {
    const on = (day: string, name: string, time: string, wallet: string, lines: Array<Line>, beneficiary?: string, notes?: string) => receipt(`sim-${month}-${day}-${name}`, `${month}-${day}`, time, "EXPENSE", wallet, lines, beneficiary, notes);
    const rows = [
      ...on("07", "pocket", "18:10", "Main Cash", [{ amount: -300_000, l1: "Family", name: "Pocket money" }], "Adi"),
      ...on("13", "dinner", "19:45", "GoPay", [{ amount: -285_000, l1: "Food & Beverages", name: "Family dinner" }], "Self, Sari, Adi", "Split three ways"),
      ...on("17", "skincare", "13:25", "GoPay", [{ amount: -220_000, l1: "Health", l2: "Body Care", name: "Skincare" }], "Sari"),
      ...on("20", "cinema", "20:15", "Jenius 4607", [{ amount: -150_000, l1: "Entertainment", name: "Cinema tickets" }], "Self"),
      ...on("27", "charity", "12:10", "BSI", [{ amount: -100_000, l1: "Gifts & Donations", name: "Monthly donation" }]),
    ];
    if (index % 3 === 0) {
      rows.push(...on("12", "refund", "14:05", "Jenius 4607", [
        { amount: -389_000, l1: "Shopping", l2: "Household", name: "Running shoes" },
        { amount: -145_000, l1: "Shopping", l2: "Household", name: "T-shirt" },
        { amount: 145_000, l1: "Shopping", l2: "Household", name: "T-shirt refund" },
      ], "Self", "T-shirt returned, wrong size"));
    }
    return rows;
  });
}

const PURCHASES = [
  { day: "2026-03-08", key: "washer", name: "Washing machine", amount: 4_800_000, count: 6, ratePct: 0, adminFee: 0 },
  { day: "2026-10-10", key: "phone", name: "Phone", amount: 7_200_000, count: 12, ratePct: 1, adminFee: 50_000 },
  { day: "2027-07-10", key: "cooler", name: "Air conditioner", amount: 5_400_000, count: 6, ratePct: 0.5, adminFee: 25_000 },
];

/** What "Convert to installment" writes: the purchase cancelled under its own id, then one receipt per month. The months show at once, as in a real ledger. */
function installmentRows(): Array<StoredRow> {
  return PURCHASES.flatMap(({ day, key, name, amount, count, ratePct, adminFee }) => {
    const id = `sim-${day}-${key}`;
    const bill = (lines: Array<Line>, iso: string, rowId: string, notes: string) => receipt(rowId, iso, "15:30", "EXPENSE", "BSI 4407", lines, "Self", notes);
    const months = installmentMonths({ date: day, lines: [{ amount, name, categoryL1: "Shopping", categoryL2: "" }], count, ratePct, adminFee, feeL1: "Fees & Charges" });
    return [
      ...bill([{ amount: -amount, l1: "Shopping", name }], day, id, ""),
      ...bill([{ amount, l1: "Shopping", name: "New Retail Payment Plan" }], day, id, `Installment plan · ${id}`),
      ...months.flatMap((month) => bill(
        month.lines.map((line: { amount: number; name: string; categoryL1: string; categoryL2: string }) => ({ amount: -line.amount, l1: line.categoryL1, l2: line.categoryL2, name: line.name })),
        month.date, `${id}-${month.label.split("/")[0]}`, `Installment ${month.label} · ${id} · bought ${day}`,
      )),
    ];
  });
}

const OPENING: Array<[string, number]> = [["BCA", 26_000_000], ["Jenius", 2_500_000], ["Jago", 1_000_000], ["BSI", 1_500_000], ["Flexi Saver", 24_000_000], ["Simpanan", 2_000_000], ["Deposito", 15_000_000]];

/** Transfers sized from the rows around them, so no wallet runs dry and each card is paid off monthly. */
function transferRows(rows: Array<StoredRow>): Array<StoredRow> {
  const moves = OPENING.flatMap(([wallet, amount]) => receipt(`sim-${FIRST}-open-${wallet.replaceAll(" ", "").toLowerCase()}`, FIRST, "00:05", "TRANSFER", wallet, [{ amount, l1: "Transfer In", name: "Opening balance" }], ""));
  const dated = rows.map((row) => ({ wallet: row.wallet_id, amount: Number(row.amount), date: parseLedgerStamp(row.date).date }));
  const sum = (wallet: string, from: string, before: string) => dated.reduce((total, row) => (row.wallet === wallet && row.date >= from && row.date < before ? total + row.amount : total), 0);
  const roundUp = (amount: number) => Math.ceil(amount / 50_000) * 50_000;
  const refills = [FIRST, ...MONTHS.map((month) => `${month}-26`)];
  for (const wallet of ["GoPay", "Main Cash"]) {
    let balance = 0;
    refills.forEach((day, index) => {
      const change = sum(wallet, day, refills[index + 1] ?? "2028-01-01");
      const need = roundUp(Math.max(0, 500_000 - change - balance));
      if (need) {moves.push(...transfer(day, "BCA", wallet, need, wallet === "GoPay" ? "Monthly top-up" : "Cash withdrawal"));}
      balance += need + change;
    });
  }
  let from = FIRST;
  for (const month of MONTHS.slice(1)) {
    const day = `${month}-05`;
    for (const card of ["Jenius 4607", "BSI 4407"]) {
      const owed = Math.round(-sum(card, from, day));
      if (owed > 0) {moves.push(...transfer(day, "BCA", card, owed, "Card statement paid in full"));}
    }
    from = day;
  }
  MONTHS.forEach((month, index) => {
    moves.push(...transfer(`${month}-27`, "BCA", "Flexi Saver", 10_000_000, "Emergency fund"));
    moves.push(...transfer(`${month}-26`, "BCA", "BSI", 100_000, "For the monthly donation"));
    if (index % 3 === 2) {moves.push(...transfer(`${month}-28`, "BCA", "Deposito", 4_000_000, "Quarterly deposit"));}
    if (index % 2 === 0) {
      moves.push(...transfer(`${month}-28`, "BCA", "Simpanan", 500_000, "Holiday fund"));
      moves.push(...transfer(`${month}-28`, "BCA", "Jago", 200_000, "Gift fund"));
    }
  });
  return moves;
}

/** Adds the showcase rows to the everyday ones, oldest first. */
export function showcaseRows(everyday: Array<StoredRow>): Array<StoredRow> {
  const rows = [...everyday, ...planRows(), ...incomeRows(), ...lifeRows(), ...installmentRows()];
  return [...rows, ...transferRows(rows)]
    .map((row) => ({ row, date: parseLedgerStamp(row.date).date }))
    .filter(({ row, date }) => date <= LAST || row.notes.startsWith("Installment"))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ row }) => row);
}

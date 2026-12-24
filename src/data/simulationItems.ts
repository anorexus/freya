import type { StoredRow } from "../domain/types";

/** Companion products per category, so one sample row can read as a basket. */
const EXTRAS: Record<string, Array<string>> = {
  Coffee: ["Butter croissant", "Oat milk add-on", "Banana bread"],
  "Food delivery": ["Iced sweet tea", "Prawn crackers", "Delivery fee"],
  "Food & Beverages": ["Mineral water", "Fried tempeh", "Iced sweet tea"],
  Groceries: ["Eggs 10pcs", "Fresh Milk 1L", "Spinach"],
  Household: ["Tissue pack", "Dish soap", "Laundry refill"],
  "Body Care": ["Face wash 100ml", "Sunscreen SPF50", "Body lotion"],
  Suplement: ["Vitamin D3", "Zinc tablets", "Fish oil"],
};

/** Earnings and deductions as percentages of take-home pay; basic salary takes the rest. */
const PAYSLIP: Array<[string, number]> = [
  ["Transport allowance", 4], ["Meal allowance", 3],
  ["Income tax PPh 21", -7], ["BPJS Kesehatan", -1], ["BPJS Ketenagakerjaan", -3],
];

function payslip(row: StoredRow): Array<StoredRow> {
  const net = Number(row.amount);
  const lines = PAYSLIP.map(([name, percent]) => ({ name, amount: Math.round(net * percent / 100) }));
  const basic = net - lines.reduce((sum, line) => sum + line.amount, 0);
  return [{ name: "Basic salary", amount: basic }, ...lines].map((line) => ({ ...row, item_name: line.name, amount: String(line.amount) }));
}

/** A priced line that still adds up to `paid`: the unit price rounds up to Rp500 and the discount takes the difference. */
function priced(row: StoredRow, name: string, paid: number, quantity: number): StoredRow {
  const unit = Math.ceil(paid / quantity / 500) * 500;
  const discount = unit * quantity - paid;
  return { ...row, item_name: name, amount: String(-paid), quantity: String(quantity), unit_price: String(unit), discount: discount ? String(discount) : "" };
}

function basket(row: StoredRow, seed: number): Array<StoredRow> {
  const total = -Number(row.amount);
  const extras = (EXTRAS[row.category_l2] ?? EXTRAS[row.category_l1]).filter((name) => name !== row.item_name);
  const count = total < 30_000 ? 0 : total < 100_000 ? 1 : 2;
  const names = Array.from({ length: count }, (_, index) => extras[(seed + index) % extras.length]);
  const share = Math.round(total / (count + 2) / 500) * 500;
  const rest = names.map((name) => priced(row, name, share, 1));
  return [priced(row, row.item_name, total - share * count, 1 + (seed % 3)), ...rest];
}

/**
 * Gives every salary its payslip lines, and SKU lines (product, quantity, unit price) to half of the
 * other receipts. Transfers have no items. Receipt totals do not change.
 */
export function itemizeRows(rows: Array<StoredRow>, skip: Set<string>): Array<StoredRow> {
  const receipts = new Map<string, Array<StoredRow>>();
  for (const row of rows) {receipts.set(row.transaction_id, [...(receipts.get(row.transaction_id) ?? []), row]);}
  const spending = [...receipts].filter(([, lines]) => lines[0].type !== "TRANSFER" && lines[0].category_l1 !== "Salary");
  const eligible = spending.filter(([id, lines]) => !skip.has(id) && lines.every((line) =>
    line.type === "EXPENSE" && Number(line.amount) < 0 && !line.notes.startsWith("Installment") && (EXTRAS[line.category_l2] ?? EXTRAS[line.category_l1])));
  const wanted = Math.min(eligible.length, Math.round(spending.length / 2));
  // Spread evenly over the whole history rather than filling the oldest months first.
  const chosen = new Set(Array.from({ length: wanted }, (_, index) => eligible[Math.floor(index * eligible.length / wanted)][0]));
  let seed = 0;
  return rows.flatMap((row) => {
    if (row.type === "INCOME" && row.category_l1 === "Salary") {return payslip(row);}
    if (!chosen.has(row.transaction_id)) {return [row];}
    seed += 1;
    return basket(row, seed);
  });
}

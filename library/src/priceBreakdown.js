const num = (value) => Number(value) || 0;
const cents = (value) => Math.round(value * 100) / 100;

/** The separate rows that hold a receipt's tax and service charge. */
export const TAX_NAME = "Tax";
export const SERVICE_NAME = "Service fee";
/** Older receipts saved both as one row. It reads as tax. */
export const LEGACY_TAX_NAME = "Tax & service";

/** What one item costs: quantity (1 when blank) x unit price - discount. */
export function itemTotal(item) {
  return cents(num(item.quantity || 1) * num(item.unitPrice) - num(item.discount));
}

/** Payslip deductions count against the total. */
export function receiptSum(items, tax) {
  return cents(items.reduce((sum, item) => sum + (item.deduction ? -itemTotal(item) : itemTotal(item)), num(tax)));
}

export const FEE_NAME = "Transfer fee";

/** Salary reads as a payslip: earnings and deductions instead of priced items. */
export function isPayslip({ type, categoryL1 }) {
  return type === "INCOME" && categoryL1 === "Salary";
}

/** The items a draft actually saves. Payslip deductions don't follow a draft to another category. */
/** @param {{ type: string, categoryL1: string, items?: Array<any> }} draft */
export function draftItems({ type, categoryL1, items = [] }) {
  if (type === "EXPENSE" || isPayslip({ type, categoryL1 })) {return items;}
  return type === "INCOME" ? items.filter((item) => !item.deduction) : [];
}

/** Tax and service only exists on an expense receipt. */
export function draftTax({ type, tax = "" }) {
  return type === "EXPENSE" ? tax : "";
}

/** Where a transfer fee is booked: the sheet's admin fee category. */
export function feeCategory(categories) {
  const expense = categories.filter((category) => category.type === "EXPENSE");
  const parent = expense.find((category) => category.l2?.includes("Admin fee"));
  return parent ? { categoryL1: parent.l1, categoryL2: "Admin fee" } : { categoryL1: "Admin fee", categoryL2: "" };
}

export function draftService({ type, service = "" }) {
  return type === "EXPENSE" ? service : "";
}

/** Tax plus service fee. */
export function draftCharges(draft) {
  return cents(num(draftTax(draft)) + num(draftService(draft)));
}

/** Tax and service are always booked here, whatever the receipt's category. */
export const CHARGE_CATEGORY = { categoryL1: "Tax", categoryL2: "" };

/** Why the receipt cannot be saved against the amount paid, or empty when it adds up. */
export function receiptProblem(items, tax, amount) {
  if (items.some((item) => !(itemTotal(item) > 0))) {return "Each line needs an amount above zero.";}
  const left = cents(num(amount) - receiptSum(items, tax));
  if (!left) {return "";}
  return `${left > 0 ? "Left to assign" : "Over the total by"} Rp${Math.abs(left).toLocaleString("en-US")}`;
}

/** The ledger rows of an itemized receipt. The rows always sum to the receipt. */
export function receiptLines({ type, items, tax, service, charge, categoryL1, categoryL2 }) {
  if (isPayslip({ type, categoryL1 })) {
    // Earnings first: netting takes each deduction out of the lines before it.
    return [...items].sort((a, b) => Number(Boolean(a.deduction)) - Number(Boolean(b.deduction))).map((item) => ({
      name: item.name.trim() || (item.deduction ? "Deduction" : "Earning"),
      categoryL1, categoryL2,
      amount: item.deduction ? -itemTotal(item) : itemTotal(item),
      quantity: "", unitPrice: "", discount: "", people: [],
    }));
  }
  // Only expense items carry their own category and people.
  const spend = type !== "INCOME";
  const lines = items.map((item, index) => ({
    name: item.name.trim() || `Item ${index + 1}`,
    categoryL1: (spend && item.categoryL1) || categoryL1,
    categoryL2: spend && item.categoryL1 ? item.categoryL2 : categoryL2,
    amount: itemTotal(item),
    quantity: String(num(item.quantity || 1)),
    unitPrice: String(item.unitPrice),
    discount: item.discount || "",
    people: spend ? item.people : [],
  }));
  for (const [name, value] of [[SERVICE_NAME, service], [TAX_NAME, tax]]) {
    if (num(value) > 0) {
      lines.push({ name, categoryL1: charge?.categoryL1 ?? categoryL1, categoryL2: charge ? charge.categoryL2 : categoryL2, amount: num(value), quantity: "", unitPrice: "", discount: "", people: [...new Set(items.flatMap((item) => item.people))] });
    }
  }
  return lines;
}

/** True when quantity, unit price and discount add up to the amount paid. */
export function breakdownMatches({ quantity, unit_price: unitPrice, discount, amount }) {
  return num(quantity) > 0 && String(unitPrice ?? "") !== "" && Math.abs(num(quantity) * num(unitPrice) - num(discount) - Math.abs(num(amount))) <= 1;
}

/** `2 × 15.000 − 5.000`, or empty when there is nothing to add to the amount or it does not add up. */
export function breakdownText(line) {
  if (!breakdownMatches(line) || (num(line.quantity) === 1 && !num(line.discount))) {return "";}
  const show = (value) => num(value).toLocaleString("id-ID");
  return `${show(line.quantity)} × ${show(line.unit_price)}${num(line.discount) ? ` − ${show(line.discount)}` : ""}`;
}

if (breakdownText({ quantity: 2, unit_price: 15000, discount: 5000, amount: -25000 }) !== "2 × 15.000 − 5.000" || breakdownText({ quantity: 2, unit_price: 15000, amount: 25000 }) !== "" || breakdownText({ quantity: 1, unit_price: 5, amount: 5 }) !== "") {
  throw new Error("price breakdown shows only when it adds up");
}
const bill = [{ name: "", quantity: "2", unitPrice: "15000", discount: "5000", categoryL1: "", categoryL2: "", people: ["Ari"] }];
if (receiptProblem(bill, "2500", 27500) !== "" || receiptProblem(bill, "", 27500) !== "Left to assign Rp2,500" || receiptLines({ items: bill, tax: "2500", categoryL1: "Food", categoryL2: "" }).reduce((sum, line) => sum + line.amount, 0) !== 27500) {
  throw new Error("receipt rows add up to the total");
}
const charged = receiptLines({ type: "EXPENSE", items: bill, tax: "10", service: "5", charge: { categoryL1: "Tax", categoryL2: "" }, categoryL1: "Food", categoryL2: "" });
if (charged.map((line) => `${line.name}:${line.categoryL1}:${line.amount}`).join() !== "Item 1:Food:25000,Service fee:Tax:5,Tax:Tax:10" || draftCharges({ type: "EXPENSE", tax: "10", service: "5" }) !== 15) {
  throw new Error("tax and service save as their own rows");
}
const slip = [{ name: "Tax", unitPrice: "100", deduction: true, people: [] }, { name: "Basic", unitPrice: "1000", people: [] }];
if (receiptProblem(slip, "", 900) !== "" || receiptLines({ type: "INCOME", items: slip, categoryL1: "Salary", categoryL2: "" }).map((line) => line.amount).join() !== "1000,-100") {
  throw new Error("payslip deductions subtract and come last");
}

const sold = receiptLines({ type: "INCOME", items: bill, categoryL1: "Sales", categoryL2: "" })[0];
if (sold.quantity !== "2" || sold.categoryL1 !== "Sales" || sold.amount !== 25000 || draftTax({ type: "INCOME", tax: "5" }) !== "") {
  throw new Error("income items keep their price and the receipt's category");
}

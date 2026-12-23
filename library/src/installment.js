export const TENORS = [3, 6, 12, 24];
const INTEREST_NAME = "Installment interest";
const FEE_NAME = "Installment admin fee";

/** The open ledger's own fee category: the sheet says "Fees", the built-in list says "Fees & Charges". */
export function feeCategory(categories) {
  return categories.find((option) => option.type === "EXPENSE" && /^fees\b/i.test(option.l1))?.l1 ?? "Fees";
}

/** Same day each month, clamped to the month's last day. Always counted from the original date, so 31 Jan gives 28 Feb then 31 Mar. */
export function monthlyDate(iso, step) {
  const [year, month, day] = iso.split("-").map(Number);
  const last = new Date(year, month - 1 + step + 1, 0).getDate();
  const when = new Date(year, month - 1 + step, Math.min(day, last));
  return `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, "0")}-${String(when.getDate()).padStart(2, "0")}`;
}

/**
 * One entry per month, the first on `date`. `lines` are the original receipt lines ({ amount, name, categoryL1, categoryL2 }, amount positive for spend).
 * The running total is rounded down to the cent and each month is the difference, which is how the bank bills it.
 * Running over the lines too keeps every month's total on the bank's figure. Interest is a flat monthly rate on the full amount; the admin fee is its own entry on the first date, as on the statement.
 */
export function installmentMonths({ date, lines, count, ratePct = 0, adminFee = 0, feeL1 = "Fees" }) {
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  const ends = [0];
  for (const line of lines) {ends.push(ends.at(-1) + Math.round(line.amount * 100));}
  const billed = (end, months) => Math.floor((ends[end] * months) / count);
  const interest = Math.round((total * ratePct) / 100);
  const months = Array.from({ length: count }, (_, index) => {
    const split = lines.map((line, at) => {
      const upTo = (months) => billed(at + 1, months) - billed(at, months);
      return { ...line, amount: (upTo(index + 1) - upTo(index)) / 100 };
    });
    if (interest > 0) {split.push({ amount: interest, name: INTEREST_NAME, categoryL1: feeL1, categoryL2: "" });}
    return { label: `${index + 1}/${count}`, date: monthlyDate(date, index), lines: split };
  });
  if (adminFee > 0) {months.splice(1, 0, { label: "fee", date, lines: [{ amount: adminFee, name: FEE_NAME, categoryL1: feeL1, categoryL2: "" }] });}
  return months;
}

const signedOf = (row) => (typeof row.signed === "number" ? row.signed : -Math.abs(Number(row.amount) || 0));

function parseNote(note) {
  const match = /^Installment (fee|(\d+)\/(\d+)) · (\S+)(?: · bought (\d{4})-(\d{2})-(\d{2}))?(?: · ([\s\S]*))?$/.exec(note || "");
  if (!match) {return null;}
  const [, label, , count, purchaseId, year, month, day, rest] = match;
  return { label, count: Number(count) || 0, purchaseId, bought: year ? new Date(Number(year), Number(month) - 1, Number(day)) : null, rest: rest || "" };
}

/** The shortest percentage that gives this monthly interest back. */
function rateFor(interest, total) {
  if (!interest || !total) {return "";}
  const exact = (interest * 100) / total;
  for (let digits = 0; digits <= 6; digits += 1) {
    const rate = Number(exact.toFixed(digits));
    if (Math.round((total * rate) / 100) === interest) {return String(rate);}
  }
  return String(exact);
}

/**
 * Rebuilds the plan a payment belongs to from the notes. Null when the note is not an installment.
 * `broken` when a payment is missing, doubled, or has different lines, because the purchase total can't be known then.
 */
export function installmentPlan(note, transactions) {
  const own = parseNote(note);
  if (!own) {return null;}
  const receipts = new Map();
  for (const row of transactions) {
    const parsed = parseNote(row.note);
    if (parsed?.purchaseId !== own.purchaseId) {continue;}
    const receipt = receipts.get(row.transaction_id) ?? { ...parsed, id: row.transaction_id, rows: [] };
    receipt.rows.push(row);
    receipts.set(row.transaction_id, receipt);
  }
  const found = [...receipts.values()];
  const byLabel = new Map(found.map((receipt) => [receipt.label, receipt]));
  const count = found.find((receipt) => receipt.count)?.count ?? 0;
  const payments = Array.from({ length: count }, (_, index) => byLabel.get(`${index + 1}/${count}`));
  if (!count || payments.some((payment) => !payment) || found.length !== count + (byLabel.has("fee") ? 1 : 0)) {return { broken: true };}
  const goods = payments.map((payment) => payment.rows.filter((row) => row.name !== INTEREST_NAME && row.name !== FEE_NAME));
  if (!goods[0].length || goods.some((rows) => rows.length !== goods[0].length)) {return { broken: true };}
  const lines = goods[0].map((row, at) => {
    const cents = goods.reduce((sum, rows) => sum + Math.round(signedOf(rows[at]) * 100), 0);
    return { ...row, signed: cents / 100, amount: Math.abs(cents) / 100 };
  });
  const sumNamed = (rows, name) => rows.filter((row) => row.name === name).reduce((sum, row) => sum - signedOf(row), 0);
  const start = goods[0][0];
  return {
    ids: found.map((receipt) => receipt.id),
    count,
    first: start.date,
    rate: rateFor(sumNamed(payments[0].rows, INTEREST_NAME), -lines.reduce((sum, line) => sum + line.signed, 0)),
    fee: String(Math.round(sumNamed(found.flatMap((receipt) => receipt.rows), FEE_NAME)) || ""),
    lines,
    // Plans made before the note kept the date started on the purchase date.
    row: { ...start, transaction_id: own.purchaseId, date: payments[0].bought ?? start.date, note: payments[0].rest },
  };
}

const sample = installmentMonths({ date: "2026-01-31", lines: [{ amount: 1000, name: "TV", categoryL1: "Shopping", categoryL2: "" }], count: 3, ratePct: 1, adminFee: 50 });
if (
  sample.map((month) => month.date).join() !== "2026-01-31,2026-01-31,2026-02-28,2026-03-31" ||
  sample.map((month) => month.lines[0].amount).join() !== "333.33,50,333.33,333.34" ||
  sample.map((month) => month.label).join() !== "1/3,fee,2/3,3/3" || sample[0].lines.length !== 2 || sample[2].lines[1].amount !== 10 ||
  monthlyDate("2026-12-31", 1) !== "2027-01-31" || monthlyDate("2026-03-31", 1) !== "2026-04-30"
) {
  throw new Error("installment split");
}

// A real Jenius statement: 1/3 was 2,544,031.56 and 2/3 was 2,544,031.57.
const line = (amount) => ({ amount, name: "", categoryL1: "", categoryL2: "" });
const statement = installmentMonths({ date: "2026-01-27", lines: [line(7632094.7)], count: 3 });
const receipt = installmentMonths({ date: "2026-01-27", lines: [line(100), line(100)], count: 3 });
if (
  statement.map((month) => month.lines[0].amount).join() !== "2544031.56,2544031.57,2544031.57" ||
  receipt.map((month) => Math.round((month.lines[0].amount + month.lines[1].amount) * 100)).join() !== "6666,6667,6667" ||
  Math.round(receipt.reduce((sum, month) => sum + month.lines[0].amount, 0) * 100) !== 10000
) {
  throw new Error("installment cents");
}

const planRows = installmentMonths({ date: "2026-01-27", lines: [line(7632094.7)], count: 3, ratePct: 1.25, adminFee: 20000 }).flatMap((month) => month.lines.map((item) => ({
  transaction_id: `fy-${month.label}`, date: new Date(`${month.date}T00:00:00`), signed: -item.amount, name: item.name, note: `Installment ${month.label} · fy-buy · bought 2026-01-24 · gift · red`,
})));
const plan = installmentPlan(planRows[0].note, planRows);
if (
  plan.count !== 3 || plan.rate !== "1.25" || plan.fee !== "20000" || plan.ids.length !== 4 || plan.lines.length !== 1 || plan.lines[0].signed !== -7632094.7 ||
  plan.row.transaction_id !== "fy-buy" || plan.row.date.getDate() !== 24 || plan.first.getDate() !== 27 || plan.row.note !== "gift · red" ||
  !installmentPlan(planRows[0].note, planRows.filter((row) => row.transaction_id !== "fy-2/3")).broken ||
  !installmentPlan(planRows[0].note, [...planRows, { ...planRows[0], transaction_id: "fy-again" }]).broken ||
  installmentPlan("Lunch", planRows) !== null
) {
  throw new Error("installment plan");
}

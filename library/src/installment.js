export const FEE_CATEGORY = "Fees & Charges";
export const TENORS = [3, 6, 12, 24];

/** Same day each month, clamped to the month's last day. Always counted from the original date, so 31 Jan gives 28 Feb then 31 Mar. */
export function monthlyDate(iso, step) {
  const [year, month, day] = iso.split("-").map(Number);
  const last = new Date(year, month - 1 + step + 1, 0).getDate();
  const when = new Date(year, month - 1 + step, Math.min(day, last));
  return `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, "0")}-${String(when.getDate()).padStart(2, "0")}`;
}

/**
 * One entry per month. `lines` are the original receipt lines ({ amount, name, categoryL1, categoryL2 }, amount positive for spend).
 * Each line splits evenly and the last month takes the remainder. Interest is a flat monthly rate on the full amount; the admin fee lands in month 1.
 */
export function installmentMonths({ date, lines, count, ratePct = 0, adminFee = 0 }) {
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  const interest = Math.round((total * ratePct) / 100);
  return Array.from({ length: count }, (_, index) => {
    const split = lines.map((line) => {
      const share = Math.trunc(line.amount / count);
      return { ...line, amount: index === count - 1 ? line.amount - share * (count - 1) : share };
    });
    if (interest > 0) {split.push({ amount: interest, name: "Installment interest", categoryL1: FEE_CATEGORY, categoryL2: "" });}
    if (index === 0 && adminFee > 0) {split.push({ amount: adminFee, name: "Installment admin fee", categoryL1: FEE_CATEGORY, categoryL2: "" });}
    return { date: monthlyDate(date, index), lines: split };
  });
}

const sample = installmentMonths({ date: "2026-01-31", lines: [{ amount: 1000, name: "TV", categoryL1: "Shopping", categoryL2: "" }], count: 3, ratePct: 1, adminFee: 50 });
if (
  sample.map((month) => month.date).join() !== "2026-01-31,2026-02-28,2026-03-31" ||
  sample.map((month) => month.lines[0].amount).join() !== "333,333,334" ||
  sample[0].lines.length !== 3 || sample[1].lines.length !== 2 || sample[1].lines[1].amount !== 10 ||
  monthlyDate("2026-12-31", 1) !== "2027-01-31" || monthlyDate("2026-03-31", 1) !== "2026-04-30"
) {
  throw new Error("installment split");
}

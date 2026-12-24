import { parseAmount } from "./parse";
import type { ParsedRow } from "./types";

export type PayslipLine = { name: string; amount: number };

/**
 * Pairs each salary row with its lines in `Transaction_Lines`. Older line ids differ from the ledger's,
 * so the date inside the id is the fallback. Lines that don't add up to the take-home are never shown.
 */
export function matchPayslips(rows: Array<ParsedRow>, grid: Array<Array<string>>): Map<string, Array<PayslipLine>> {
  const headers = (grid[0] ?? []).map((cell) => cell.trim().toLowerCase());
  const [id, name, amount] = ["transaction_id", "item_name", "line_amount"].map((header) => headers.indexOf(header));
  const groups = new Map<string, Array<PayslipLine>>();
  for (const cells of grid.slice(1)) {
    const value = parseAmount(cells[amount] ?? "");
    if (!cells[id] || !Number.isFinite(value)) {continue;}
    groups.set(cells[id], [...(groups.get(cells[id]) ?? []), { name: cells[name] ?? "", amount: value }]);
  }
  const found = new Map<string, Array<PayslipLine>>();
  for (const row of rows) {
    if (row.type !== "INCOME" || row.categoryL1 !== "Salary") {continue;}
    const adds = (lines?: Array<PayslipLine>) => lines && Math.round(lines.reduce((sum, line) => sum + line.amount, 0)) === Math.round(row.amount);
    const same = groups.get(row.transactionId);
    const lines = adds(same) ? same : [...groups].find(([key, value]) => key.startsWith(`fy-${row.date}-`) && adds(value))?.[1];
    if (lines) {found.set(row.transactionId, lines);}
  }
  return found;
}

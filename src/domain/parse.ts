import { isISODate, parseLedgerStamp } from "./money";
import { TX_TYPES } from './types';
import type { ParsedRow, RawRow, RowIssue, StoredRow, TxType } from './types';

export function withRowNumbers(rows: Array<StoredRow>, rowNumbers: Array<number> = []): Array<RawRow> {
  return rows.map((row, index) => ({ ...row, rowNumber: rowNumbers[index] ?? index + 2 }));
}

export function parseLedger(rows: Array<RawRow>): { rows: Array<ParsedRow>; issues: Array<RowIssue> } {
  const parsed: Array<ParsedRow> = [];
  const issues: Array<RowIssue> = [];

  for (const row of rows) {
    const reasons: Array<string> = [];
    const stamp = parseLedgerStamp(row.date);
    const normalizedDate = stamp.date;
    if (!row.transaction_id.trim()) {reasons.push("missing transaction id");}
    if (!isISODate(normalizedDate)) {reasons.push("invalid date");}
    if (!isTxType(row.type)) {reasons.push("invalid type");}
    const amount = parseAmount(row.amount);
    if (!Number.isFinite(amount) || amount === 0) {reasons.push("invalid amount");}
    if (!row.category_l1.trim()) {reasons.push("missing category");}

    if (reasons.length > 0 || !isTxType(row.type)) {
      issues.push({ rowNumber: row.rowNumber, reasons: reasons.length > 0 ? reasons : ["invalid row"] });
      continue;
    }

    parsed.push({
      rowNumber: row.rowNumber,
      transactionId: row.transaction_id,
      date: normalizedDate,
      time: stamp.time,
      type: row.type.trim() as TxType,
      amount,
      categoryL1: row.category_l1,
      categoryL2: row.category_l2,
      itemName: row.item_name,
      notes: row.notes,
      walletId: row.wallet_id,
      beneficiary: row.beneficiary,
      quantity: optionalNumber(row.quantity),
      unitPrice: optionalNumber(row.unit_price),
      discount: optionalNumber(row.discount),
    });
  }

  return { rows: parsed, issues };
}

function optionalNumber(raw: string | undefined): number | undefined {
  const value = parseAmount(raw ?? "");
  return Number.isFinite(value) ? Math.abs(value) : undefined;
}

function isTxType(value: string): value is TxType {
  return (TX_TYPES as ReadonlyArray<string>).includes(value.trim());
}

/**
 * Sheets store the direction in the cell (`-IDR 16,549,975` or `9.000.000`).
 * The sign stays. Cashflow reads the type column and uses the absolute value.
 */
export function parseAmount(raw: string): number {
  const text = raw
    .trim()
    .replaceAll(/\s/g, "")
    .replaceAll(/[()]/g, "")
    .replaceAll(/[^\d.,+−–-]/g, "")
    .replace(/[-−–]+$/, "");
  if (!text || text === "-" || text === "+") {return Number.NaN;}
  const lastDot = text.lastIndexOf(".");
  const lastComma = text.lastIndexOf(",");
  let normalized = text;
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    normalized = text.split(thousands).join("");
    if (decimal === ",") {normalized = normalized.replace(",", ".");}
  } else if (lastComma >= 0) {
    const tail = text.length - lastComma - 1;
    normalized = tail === 3 ? text.split(",").join("") : text.replace(",", ".");
  } else if (lastDot >= 0) {
    const tail = text.length - lastDot - 1;
    normalized = tail === 3 ? text.split(".").join("") : text;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : Number.NaN;
}

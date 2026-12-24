/** Parsed statements → editable ledger rows. */
import type { CategoryOption } from "../data/categories";
import type { WalletOption } from "../data/wallets";
import { TRANSACTION_HEADERS } from "../domain/contract";
import { newTransactionId } from "../domain/money";
import type { StoredRow } from "../domain/types";
import type { Entry, Statement } from "./parsers";

export type Draft = StoredRow & {
  key: string; // stable across rebuilds, so edits survive the GoPay toggle
  source: string; // file name
  flag: string; // why the row needs a look, empty when clean
  include: boolean;
};

export type Known = { date: string; amount: number; walletId: string; itemName: string; type: string; categoryL1: string; categoryL2: string };

const key = (value: string) => value.trim().toLowerCase();
const dayNumber = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / 86400000;

export function walletId(hint: string, wallets: Array<WalletOption>): string {
  const wanted = key(hint);
  const found = wallets.find((wallet) => key(wallet.id) === wanted || key(wallet.name) === wanted)
    // The Jenius credit card has no fixed id in the sheet.
    ?? (hint === "Jenius CC" ? wallets.find((wallet) => /jenius.*(cc|credit|2724)/i.test(`${wallet.id} ${wallet.name}`)) : undefined);
  return found?.id ?? "";
}

function category(categories: Array<CategoryOption>, type: string, ...names: Array<string>): { type: string; category_l1: string; category_l2: string } | null {
  for (const name of names) {
    for (const item of categories) {
      if (item.type !== type) {continue;}
      if (key(item.l1) === key(name)) {return { type, category_l1: item.l1, category_l2: "" };}
      const child = item.l2.find((l2) => key(l2) === key(name));
      if (child) {return { type, category_l1: item.l1, category_l2: child };}
    }
  }
  return null;
}

/** Same description as before wins; then the fixed rules in docs/gemini-pdf-import.md. */
function guess(entry: Entry, categories: Array<CategoryOption>, known: Array<Known>) {
  const name = key(entry.name);
  const past = [...known].reverse().find((row) => key(row.itemName) === name && (row.type === "TRANSFER" || (row.amount < 0 || row.type === "EXPENSE") === entry.amount < 0));
  if (past) {return { type: past.type, category_l1: past.categoryL1, category_l2: past.categoryL2 };}
  const out = entry.amount < 0;
  const transfer = () => category(categories, "TRANSFER", out ? "Transfer Out" : "Transfer In", "Internal Transfer");
  let found = null;
  if (/pajak|^tax/.test(name)) {found = category(categories, "EXPENSE", "Admin fee", "Tax");}
  else if (/bunga|interest/.test(name)) {found = category(categories, "INCOME", "Interest Money");}
  else if (/biaya adm|fee |feesible|stamp duty|biaya layanan/.test(name)) {found = category(categories, "EXPENSE", "Fees & Charges", "Fees");}
  else if (/armas|top ?up|flexi saver|savings|deposit receipt|tarikan atm|flazz|pembayaran kartu|credit card|paymenthasanah|hasanah card/.test(`${name} ${key(entry.notes)}`)) {found = transfer();}
  return found ?? { type: out ? "EXPENSE" : "INCOME", category_l1: "", category_l2: "" };
}

/** The sheet reads text that starts with these as a formula. */
const safe = (value: string) => value.replace(/^[=+@\s]+/, "");

/**
 * A coins-split GoPay row and its card charge: same card, within two days, and the card
 * charged no more than GoPay shows. shortcut: coins assumed under 10% of the bill, revisit if bigger redemptions show up.
 */
function sameCharge(split: boolean, gopay: { date: string; amount: number }, card: { date: string; amount: number }): boolean {
  if (Math.abs(dayNumber(gopay.date) - dayNumber(card.date)) > 2) {return false;}
  const full = Math.abs(gopay.amount);
  const charged = Math.abs(card.amount);
  return split ? charged <= full && charged >= full * 0.9 : charged === full;
}

export function buildDrafts(
  files: Array<{ name: string; statement: Statement }>,
  { categories, wallets, known, matchGopay }: { categories: Array<CategoryOption>; wallets: Array<WalletOption>; known: Array<Known>; matchGopay: boolean },
): Array<Draft> {
  const all = files.flatMap((file) => file.statement.entries.map((entry) => ({ entry, source: file.name, key: "", bank: file.statement.bank })));
  all.forEach((item, index) => {item.key = `${item.source}#${index}`;});
  const merged = new Map<Entry, Entry>(); // card entry → the GoPay entry that replaces it
  const charged = new Map<Entry, number>(); // GoPay entry → card amount
  const inLedger = new Set<Entry>(); // GoPay entry already covered by a card row on the sheet
  const usedKnown = new Set<Known>();
  if (matchGopay) {
    for (const { entry, bank } of all) {
      if (bank !== "GoPay" || !/4407|4607/.test(entry.wallet)) {continue;}
      const card = all.find((other) => other.bank !== "GoPay" && !merged.has(other.entry) && other.entry.wallet === entry.wallet && sameCharge(Boolean(entry.split), entry, other.entry));
      if (card) {
        merged.set(card.entry, entry);
        charged.set(entry, card.entry.amount);
        continue;
      }
      const id = walletId(entry.wallet, wallets);
      const row = known.find((item) => !usedKnown.has(item) && item.walletId === id && sameCharge(Boolean(entry.split), entry, item));
      if (row) {
        usedKnown.add(row);
        inLedger.add(entry);
      }
    }
  }
  return all.filter(({ entry }) => !merged.has(entry) && Math.round(entry.amount) !== 0).map(({ entry, source, key: rowKey }) => {
    const amount = Math.round(charged.get(entry) ?? entry.amount);
    const wallet = walletId(entry.wallet, wallets);
    const exact = known.some((row) => row.walletId === wallet && row.date === entry.date.slice(0, 10) && Math.abs(row.amount) === Math.abs(amount) && key(row.itemName) === key(entry.name));
    const flag = exact ? "Already in ledger"
      : inLedger.has(entry) ? "Card charge already in ledger"
        : charged.has(entry) ? "Matched with card charge"
          : entry.split ? "Paid partly with coins. Check the amount." : "";
    return {
      key: rowKey,
      transaction_id: newTransactionId(entry.date),
      date: entry.date,
      amount: String(amount),
      item_name: safe(entry.name),
      notes: safe(entry.notes),
      wallet_id: wallet,
      beneficiary: /pepylia ariani/i.test(entry.name) ? "Pepylia Ariani" : "",
      ...guess(entry, categories, known),
      source,
      flag,
      include: !exact && !inLedger.has(entry),
    };
  });
}

export const storedRow = (draft: Draft): StoredRow => Object.fromEntries(TRANSACTION_HEADERS.map((header) => [header, draft[header] ?? ""])) as StoredRow;

export function toCsv(rows: Array<StoredRow>): string {
  const cell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
  return [TRANSACTION_HEADERS.join(","), ...rows.map((row) => TRANSACTION_HEADERS.map((header) => cell(row[header] ?? "")).join(","))].join("\r\n");
}

if (import.meta.env?.DEV) {
  const entry = (amount: number, name: string, split?: boolean): Entry => ({ date: "2026-01-28 15:44", amount, name, notes: "", wallet: "BSI 4407", split });
  const files = [
    { name: "g", statement: { bank: "GoPay" as const, entries: [entry(-130500, "Warung", true)], problems: [] } },
    { name: "c", statement: { bank: "BSI" as const, entries: [entry(-130000, "CARD 123")], problems: [] } },
  ];
  const options = { categories: [], wallets: [], known: [], matchGopay: true };
  const on = buildDrafts(files, options);
  if (on.length !== 1 || on[0].item_name !== "Warung" || on[0].amount !== "-130000" || buildDrafts(files, { ...options, matchGopay: false }).length !== 2) {
    throw new Error("gopay card match");
  }
}

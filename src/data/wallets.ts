import { parseAmount } from "../domain/parse";

export type WalletOption = {
  id: string;
  name: string;
  assetClass: string;
  currentValue: number;
  lastUpdated: string;
  notes: string;
  logo: string;
  icon: string;
  color: string;
};

/** Parses `Assets_Wallets` rows into wallet options, skipping rows without a name or id. */
export function walletsFromSheet(headers: Array<string>, rows: Array<string>[]): Array<WalletOption> {
  const idIndex = headerIndex(headers, ["asset_id"]);
  const nameIndex = headerIndex(headers, ["name"]);
  const classIndex = headerIndex(headers, ["asset_class"]);
  const valueIndex = headerIndex(headers, ["current_value", "balance", "saldo"]);
  const updatedIndex = headerIndex(headers, ["last_updated"]);
  const notesIndex = headerIndex(headers, ["notes"]);
  const logoIndex = headerIndex(headers, ["logo"]);
  const iconIndex = headerIndex(headers, ["icon", "icon_file", "asset", "mark"]);
  const colorIndex = headerIndex(headers, ["color", "colour", "hex_color", "hex"]);
  if (nameIndex < 0 && idIndex < 0) {return [];}

  const wallets: Array<WalletOption> = [];
  for (const row of rows) {
    const name = cell(row, nameIndex);
    const id = cell(row, idIndex) || name;
    if (!id && !name) {continue;}
    const rawValue = parseAmount(cell(row, valueIndex));
    wallets.push({
      id,
      name: name || id,
      assetClass: cell(row, classIndex),
      currentValue: Number.isFinite(rawValue) ? rawValue : 0,
      lastUpdated: cell(row, updatedIndex),
      notes: cell(row, notesIndex),
      logo: cell(row, logoIndex),
      icon: cell(row, iconIndex) || cell(row, logoIndex),
      color: normalizeColor(cell(row, colorIndex)),
    });
  }
  return wallets;
}

function headerIndex(headers: Array<string>, names: Array<string>): number {
  const normalized = headers.map((header) => header.trim().toLowerCase().replaceAll(/[\s-]+/g, "_"));
  for (const name of names) {
    const index = normalized.indexOf(name);
    if (index >= 0) {return index;}
  }
  return -1;
}

function cell(row: Array<string>, index: number): string {
  if (index < 0) {return "";}
  return String(row[index] ?? "").trim();
}

function normalizeColor(value: string): string {
  const hex = value.trim().replace(/^#/, "");
  if (!/^[\da-fA-F]{6}$/.test(hex) && !/^[\da-fA-F]{3}$/.test(hex)) {return "";}
  const full = hex.length === 3 ? hex.split("").map((char) => char + char).join("") : hex;
  return `#${full.toUpperCase()}`;
}

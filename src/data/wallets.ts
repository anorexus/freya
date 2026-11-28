export type WalletOption = {
  id: string;
  name: string;
  assetClass: string;
  currentValue: number;
  lastUpdated: string;
  notes: string;
  logo: string;
};

/** Parses `Assets_Wallets` rows into wallet options, skipping rows without a name or id. */
export function walletsFromSheet(headers: string[], rows: string[][]): WalletOption[] {
  const index = (name: string) => headers.indexOf(name);
  const idIndex = index("asset_id");
  const nameIndex = index("name");
  const classIndex = index("asset_class");
  const valueIndex = index("current_value");
  const updatedIndex = index("last_updated");
  const notesIndex = index("notes");
  const logoIndex = index("logo");
  if (nameIndex < 0 && idIndex < 0) return [];

  const wallets: WalletOption[] = [];
  for (const row of rows) {
    const name = cell(row, nameIndex);
    const id = cell(row, idIndex) || name;
    if (!id && !name) continue;
    const rawValue = Number(cell(row, valueIndex).replace(/,/g, ""));
    wallets.push({
      id,
      name: name || id,
      assetClass: cell(row, classIndex),
      currentValue: Number.isFinite(rawValue) ? rawValue : 0,
      lastUpdated: cell(row, updatedIndex),
      notes: cell(row, notesIndex),
      logo: cell(row, logoIndex),
    });
  }
  return wallets;
}

function cell(row: string[], index: number): string {
  if (index < 0) return "";
  return String(row[index] ?? "").trim();
}

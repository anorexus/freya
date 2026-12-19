export type BeneficiaryOption = {
  id: string;
  name: string;
  monthlyAllowance?: number;
  allowanceFrequency?: string;
  allowanceEvery?: string;
};

/** Parses a Beneficiaries tab. Names can sit under `name` or `beneficiary`, or in the fullest text column. */
export function beneficiariesFromSheet(headers: Array<string>, rows: Array<string>[]): Array<BeneficiaryOption> {
  const normalized = headers.map((header) => header.trim().toLowerCase());
  const headerRow = normalized.some((header) => header === "name" || header === "id" || header.includes("beneficiar"));
  const data = headerRow ? rows : (headers.some((cell) => cell.trim()) ? [headers, ...rows] : rows);
  const nameIndex = headerRow ? nameColumn(normalized, data) : fullestColumn(data);
  const idIndex = headerRow ? normalized.findIndex((header) => header === "id" || header === "beneficiary_id") : -1;
  const allowanceIndex = headerRow ? normalized.findIndex((header) => header === "monthly_allowance") : -1;
  const frequencyIndex = headerRow ? normalized.findIndex((header) => header === "allowance_frequency") : -1;
  const everyIndex = headerRow ? normalized.findIndex((header) => header === "allowance_every") : -1;
  const people: Array<BeneficiaryOption> = [];
  const seen = new Set<string>();
  for (const row of data) {
    const name = cell(row, nameIndex);
    if (!name || seen.has(name.toLowerCase())) {continue;}
    seen.add(name.toLowerCase());
    const id = cell(row, idIndex) || name;
    const allowance = Number(String(cell(row, allowanceIndex)).replaceAll(",", ""));
    people.push({
      id,
      name,
      monthlyAllowance: Number.isFinite(allowance) ? Math.abs(allowance) : 0,
      allowanceFrequency: cell(row, frequencyIndex) || "monthly",
      allowanceEvery: cell(row, everyIndex),
    });
  }
  return people;
}

function nameColumn(headers: Array<string>, rows: Array<string>[]): number {
  const named = headers.findIndex((header) => header === "name" || header === "beneficiary" || header.endsWith(" name") || header.includes("beneficiar"));
  if (named >= 0) {return named;}
  return fullestColumn(rows);
}

function fullestColumn(rows: Array<string>[]): number {
  let best = 0;
  let count = -1;
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  for (let index = 0; index < Math.max(width, 1); index += 1) {
    const filled = rows.filter((row) => cell(row, index) !== "").length;
    if (filled > count) {
      count = filled;
      best = index;
    }
  }
  return best;
}

function cell(row: Array<string>, index: number): string {
  if (index < 0) {return "";}
  return String(row[index] ?? "").trim();
}

export function todayISO(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(iso: string, delta: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function shiftMonth(iso: string, delta: number): string {
  const [year, month] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

export function monthEnd(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {return false;}
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/**
 * Parses a human-readable date string into ISO format (YYYY-MM-DD).
 * Handles:
 *   - Already ISO:        "2026-11-30"          → "2026-11-30"
 *   - Short month name:   "30 Nov, 26"           → "2026-11-30"
 *   - Short month name:   "30 Nov 2026"          → "2026-11-30"
 *   - Slash separated:    "30/11/26", "30/11/2026" → "2026-11-30"
 *   - Dot separated:      "30.11.26", "30.11.2026" → "2026-11-30"
 *   - Dash (D-M-Y):       "30-11-26", "30-11-2026" → "2026-11-30"
 *   - US stamp:           "10/31/2026 18:57:00" → date via parseLedgerStamp
 * Returns the original string unchanged if it cannot be parsed.
 */
export function parseFlexDate(raw: string, monthFirst = false): string {
  const s = raw.trim();
  if (!s) {return s;}

  // Already ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {return s;}

  // "30 Nov, 26" or "30 Nov 2026" or "30-Nov-26" etc.
  const namedMonth = s.match(/^(\d{1,2})[\s\-.,/]+([a-zA-Z]{3,})[\s\-.,/,]*(\d{2,4})$/);
  if (namedMonth) {
    const day = Number(namedMonth[1]);
    const month = MONTH_NAMES[namedMonth[2].toLowerCase().slice(0, 3)];
    const rawYear = Number(namedMonth[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // Numeric: D/M/Y by default. A clock time on the cell means the ledger's M/D/Y.
  // If that reading is impossible (31 as a month), the other order is used.
  const numeric = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);
    const rawYear = Number(numeric[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const preferred = monthFirst ? isoDate(year, first, second) : isoDate(year, second, first);
    if (preferred) {return preferred;}
    const flipped = monthFirst ? isoDate(year, second, first) : isoDate(year, first, second);
    if (flipped) {return flipped;}
  }

  return s;
}

/** `10/31/2026 18:57:00` → date `2026-10-31`, time `18:57`. No clock time leaves time empty. */
export function parseLedgerStamp(raw: string): { date: string; time: string } {
  const s = raw.trim();
  const timed = s.match(/^(.*?)[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!timed) {return { date: parseFlexDate(s), time: "" };}
  const hour = Number(timed[2]);
  const minute = Number(timed[3]);
  if (hour > 23 || minute > 59) {return { date: parseFlexDate(s), time: "" };}
  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const date = parseFlexDate(timed[1].trim(), true);
  // shortcut: 00:00 is the simulation file's "no clock", revisit if a real midnight stamp must show
  if (time === "00:00") {return { date, time: "" };}
  return { date, time };
}

const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

/** `fy-2026-12-09-nxq4`. The date is the transaction date. Existing ids stay unchanged. */
/** Plan ids are never reused, so pass every id already on the sheet, including deleted plans' payments. */
export function newPlanId(taken: ReadonlySet<string>): string {
  let id = "";
  do {
    id = `rp-${Array.from({ length: 4 }, () => ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)]).join("")}`;
  } while (taken.has(id));
  return id;
}

export function newTransactionId(rawDate: string): string {
  const { date } = parseLedgerStamp(rawDate);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)];
  }
  return `fy-${day}-${suffix}`;
}

function isoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) {return null;}
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {return null;}
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

if (import.meta.env?.DEV) {
  const stamp = parseLedgerStamp("10/31/2026 18:57:00");
  const midnight = parseLedgerStamp("12/2/2025 00:00:00");
  const id = newTransactionId("12/9/2026 14:13:00");
  if (stamp.date !== "2026-10-31" || stamp.time !== "18:57" || midnight.date !== "2025-12-02" || midnight.time !== "" || parseFlexDate("30/11/26") !== "2026-11-30" || !/^fy-2026-12-09-[23456789abcdefghjkmnpqrstuvwxyz]{4}$/.test(id)) {
    throw new Error("ledger stamp parse");
  }
}

export function formatAmount(value: number): string {
  const hasFraction = Math.abs(value % 1) > 0.001;
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(value);
}

/** Expense is stored negative. Income stays positive. A transfer keeps the sign you pass: negative leaves the wallet, positive arrives. `signed` keeps the sign for every type. */
export function storedAmount(type: string, amount: number, signed = false): string {
  if (signed) {return String(amount);}
  const size = Math.abs(amount);
  if (type === "EXPENSE") {return String(-size);}
  if (type === "TRANSFER") {return String(amount < 0 ? -size : size);}
  return String(size);
}

export function formatSignedAmount(type: string, value: number): string {
  const amount = formatAmount(Math.abs(value));
  return type === "INCOME" ? `+${amount}` : amount;
}

/** Accepts 186400 or Indonesian grouping 186.400. */
export function parseAmountInput(raw: string): number | null {
  const trimmed = raw.trim().replaceAll(/\s/g, "");
  if (!trimmed) {return null;}
  if (/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    const grouped = Number(trimmed.replaceAll('.', ""));
    return Number.isFinite(grouped) && grouped > 0 ? grouped : null;
  }
  const normalized = trimmed.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) {return null;}
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function formatDelta(current: number, previous: number): string | null {
  if (previous === 0) {return null;}
  const percent = Math.round(((current - previous) / previous) * 100);
  return `${percent > 0 ? "+" : ""}${percent}%`;
}

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(utcDate(iso));
}

export function formatMonth(iso: string, month: "long" | "short" = "long"): string {
  return new Intl.DateTimeFormat("en-GB", { month, timeZone: "UTC" }).format(utcDate(iso));
}

export function formatSynced(date: Date): string {
  const day = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${day}, ${time}`;
}

function utcDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
}

import { paydayDate } from "../../library/src/period.js";
import { addDays, formatMonth } from "./money";
import type { StoredRow } from "./types";

type CatalogGroup = { l2: string; items: Array<string> };

/** Same L1/L2 names as `CATEGORIES` (the Freya Ledger sheet). */
const CATALOG: Record<string, Array<CatalogGroup>> = {
  Shopping: [
    { l2: "Groceries", items: ["Fresh Milk 1L", "Eggs 10pcs", "Yogurt", "Spinach", "Bananas", "Rice 5kg", "Cooking oil"] },
    { l2: "Household", items: ["Dish soap", "Tissue pack", "Cotton shirt", "Socks"] },
  ],
  Transportation: [
    { l2: "Gas", items: ["Pertamax"] },
    { l2: "Toll", items: ["Gojek", "GrabBike"] },
    { l2: "Maintenance", items: ["KRL commute"] },
  ],
  "Food & Beverages": [
    { l2: "Coffee", items: ["Filter coffee", "Butter croissant", "Iced latte"] },
    { l2: "Snack", items: ["Roasted peanuts", "Crackers"] },
    { l2: "Food delivery", items: ["Nasi goreng", "Soto", "Bakso", "Padang rice"] },
  ],
  "Bills & Utilities": [
    { l2: "Electricity", items: ["PLN bill"] },
    { l2: "Internet", items: ["Home internet"] },
    { l2: "Pulsa & Data Package", items: ["Mobile data"] },
    { l2: "Subscription", items: ["Streaming"] },
  ],
  Health: [
    { l2: "Body Care", items: ["Clinic visit"] },
    { l2: "Suplement", items: ["Vitamin C", "Paracetamol"] },
  ],
};

const EXTRA_CATEGORIES = ["Shopping", "Transportation", "Food & Beverages", "Bills & Utilities", "Health"] as const;

const ACCOUNTS = ["cash", "bca", "gopay"] as const;

const COFFEE_NAMES = ["Filter coffee", "Iced latte", "Espresso", "Cold brew", "Cappuccino"] as const;

const MIN_AMOUNT = 20_000;

/**
 * Deterministic sample ledger covering a full year ending on the anchor day.
 * Every day has at least one expense (coffee), amounts stay ≥ 20k, and salary lands on payday.
 * Payday is the 25th, or the Friday before when the 25th is a weekend.
 */
export function buildSeed(anchor: string): Array<StoredRow> {
  const rand = mulberry32(hashSeed(anchor));
  const start = addDays(anchor, -364);
  const rows: Array<StoredRow> = [];
  let dayIndex = 0;

  for (let date = start; date <= anchor; date = addDays(date, 1)) {
    const day = Number(date.slice(8, 10));
    const month = date.slice(0, 7);

    const payday = paydayDate(Number(date.slice(0, 4)), Number(month.slice(5, 7)) - 1).getDate();
    if (day === payday) {
      const salary = pickSalary(month, rand);
      rows.push(
        blank({
          transaction_id: `seed-salary-${month}`,
          date,
          type: "INCOME",
          amount: String(salary),
          category_l1: "Salary",
          notes: formatMonth(date),
        }),
      );
    }

    if (day === 1) {
      rows.push(
        blank({
          transaction_id: `seed-rent-${month}`,
          date,
          type: "EXPENSE",
          amount: String(jitter(4_500_000, 0.04, rand)),
        category_l1: "Other Expenses",
        category_l2: "",
          item_name: "Monthly rent",
          notes: formatMonth(date),
        }),
      );
    }

    // Coffee every day — guarantees ≥ 1 expense transaction.
    const coffeeAmount = roundToThousand(MIN_AMOUNT + Math.floor(rand() * 35_000));
    const coffeeName = COFFEE_NAMES[Math.floor(rand() * COFFEE_NAMES.length)];
    rows.push(
      blank({
        transaction_id: `seed-coffee-${date}`,
        date,
        type: "EXPENSE",
        amount: String(coffeeAmount),
        category_l1: "Food & Beverages",
        category_l2: "Coffee",
        item_name: coffeeName,
        notes: "Coffee",
      }),
    );

    // Extra receipts: 0–3 more so the day has 1–4 expense transactions total.
    const extraCount = weightedCount(rand);
    for (let i = 0; i < extraCount; i += 1) {
      const category = EXTRA_CATEGORIES[Math.floor(rand() * EXTRA_CATEGORIES.length)];
      const group = CATALOG[category][Math.floor(rand() * CATALOG[category].length)];
      const item = group.items[Math.floor(rand() * group.items.length)];
      const amount = randomExpense(category, rand);
      const lineCount = rand() < 0.25 ? 2 + Math.floor(rand() * 2) : 1;
      const id = `seed-${date}-${i + 1}`;

      if (lineCount === 1) {
        rows.push(
          blank({
            transaction_id: id,
            date,
            type: "EXPENSE",
            amount: String(amount),
            category_l1: category,
            category_l2: group.l2,
            item_name: item,
          }),
        );
      } else {
        const parts = splitTotal(amount, lineCount, rand).map((part) => Math.max(MIN_AMOUNT, part));
        parts.forEach((part, lineIndex) => {
          const lineGroup = CATALOG[category][Math.floor(rand() * CATALOG[category].length)];
          const lineItem = lineGroup.items[Math.floor(rand() * lineGroup.items.length)];
          rows.push(
            blank({
              transaction_id: id,
              date,
              type: "EXPENSE",
              amount: String(part),
              category_l1: category,
              category_l2: lineGroup.l2,
              item_name: lineItem,
              notes: lineIndex === 0 ? "" : "",
            }),
          );
        });
      }
    }

    // Occasional utilities mid-month.
    if (day === 6 || day === 12) {
      const utilGroup = CATALOG["Bills & Utilities"][day === 6 ? 1 : 0];
      rows.push(
        blank({
          transaction_id: `seed-util-${date}`,
          date,
          type: "EXPENSE",
          amount: String(jitter(day === 6 ? 389_000 : 450_000 + dayIndex * 137, 0.12, rand)),
          category_l1: "Bills & Utilities",
          category_l2: utilGroup.l2,
          item_name: utilGroup.items[0],
        }),
      );
    }

    dayIndex += 1;
  }

  // Keep newest activity near the top when browsing; stable sort by date then id.
  rows.sort((a, b) => (a.date === b.date ? a.transaction_id.localeCompare(b.transaction_id) : a.date.localeCompare(b.date)));
  return rows;
}

function pickSalary(month: string, rand: () => number): number {
  const monthNumber = Number(month.slice(5, 7));
  const base = monthNumber >= 7 ? 19_200_000 : 18_500_000;
  return jitter(base, 0.03, rand);
}

function randomExpense(category: string, rand: () => number): number {
  const ranges: Record<string, [number, number]> = {
    Shopping: [45_000, 420_000],
    Transportation: [22_000, 185_000],
    "Food & Beverages": [35_000, 280_000],
    "Bills & Utilities": [80_000, 640_000],
    Health: [25_000, 450_000],
  };
  const [min, max] = ranges[category] ?? [MIN_AMOUNT, 200_000];
  const value = min + Math.floor(rand() * (max - min + 1));
  return Math.max(MIN_AMOUNT, roundToThousand(value));
}

/** 0 extras ~45%, 1 ~30%, 2 ~18%, 3 ~7% → daily expense receipts mostly 1–2, sometimes up to 4. */
function weightedCount(rand: () => number): number {
  const roll = rand();
  if (roll < 0.45) {return 0;}
  if (roll < 0.75) {return 1;}
  if (roll < 0.93) {return 2;}
  return 3;
}

function jitter(base: number, spread: number, rand: () => number): number {
  const factor = 1 + (rand() * 2 - 1) * spread;
  return Math.max(MIN_AMOUNT, roundToThousand(Math.round(base * factor)));
}

function roundToThousand(value: number): number {
  return Math.max(MIN_AMOUNT, Math.round(value / 1000) * 1000);
}

function blank(partial: Pick<StoredRow, "transaction_id" | "date" | "type" | "amount" | "category_l1"> & Partial<StoredRow>): StoredRow {
  return {
    transaction_id: partial.transaction_id,
    date: partial.date,
    type: partial.type,
    amount: partial.type === "EXPENSE" && !partial.amount.startsWith("-") ? `-${partial.amount}` : partial.amount,
    category_l1: partial.category_l1,
    category_l2: partial.category_l2 ?? "",
    item_name: partial.item_name ?? "",
    notes: partial.notes ?? "",
    wallet_id: partial.wallet_id ?? accountFor(partial.transaction_id),
    beneficiary: partial.beneficiary ?? "Self",
  };
}

function splitTotal(total: number, parts: number, rand: () => number): Array<number> {
  if (parts <= 1) {return [total];}
  const weights = Array.from({ length: parts }, () => rand() + 0.35);
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const amounts = weights.map((weight) => Math.round((weight / weightSum) * total));
  amounts[parts - 1] = total - amounts.slice(0, -1).reduce((sum, amount) => sum + amount, 0);
  if (amounts.some((amount) => amount < MIN_AMOUNT)) {
    const base = Math.floor(total / parts);
    const even = Array<number>(parts).fill(Math.max(MIN_AMOUNT, base));
    const used = even.slice(0, -1).reduce((sum, amount) => sum + amount, 0);
    even[parts - 1] = Math.max(MIN_AMOUNT, total - used);
    return even;
  }
  return amounts;
}

function accountFor(id: string): (typeof ACCOUNTS)[number] {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {hash = (Math.imul(hash, 31) + id.charCodeAt(i)) | 0;}
  return ACCOUNTS[(hash >>> 0) % ACCOUNTS.length];
}

function hashSeed(anchor: string): number {
  let hash = 20_261_122;
  for (let i = 0; i < anchor.length; i += 1) {
    hash = (Math.imul(hash, 31) + anchor.charCodeAt(i)) | 0;
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

import type { CategoryOption } from "./categories";

export type CategoryDraft = Pick<CategoryOption, "type" | "l1" | "icon" | "color">;

/** Freya finds these by name (projection, debt ring, transfers), so they keep it and cannot be deleted. */
const LOCKED = ["Salary", "Debt", "Debt Collection", "Repayment", "Internal Transfer"];

export function isLockedCategory(name: string): boolean {
  return LOCKED.includes(name);
}

export function categoryNameError(name: string, type: CategoryOption["type"], categories: Array<CategoryOption>, previous?: string): string {
  const next = name.trim().toLowerCase();
  if (!next) {return "Enter a name.";}
  if (/^[=+]/.test(next)) {return "A name can't start with = or +.";}
  const taken = categories.some((item) => item.type === type && item.l1 !== previous && item.l1.toLowerCase() === next);
  return taken ? "A category with this name already exists." : "";
}

/** `next` null deletes, `previous` null adds. Subcategories stay with their category. */
export function applyCategory(categories: Array<CategoryOption>, previous: CategoryOption | null, next: CategoryDraft | null): Array<CategoryOption> {
  if (!previous) {return next ? [...categories, { ...next, l2: [] }] : categories;}
  const same = (item: CategoryOption) => item.type === previous.type && item.l1 === previous.l1;
  if (!next) {return categories.filter((item) => !same(item));}
  return categories.map((item) => same(item) ? { ...item, ...next } : item);
}

/** Cells (0-based column, 1-based row) that hold the old name, so a rename keeps history attached. */
export function renamedCells(grid: Array<Array<string>>, from: string, to: string, type?: string): Array<{ row: number; column: number; value: string }> {
  const headers = (grid[0] ?? []).map((cell) => String(cell ?? "").trim().toLowerCase());
  const column = headers.indexOf("category_l1");
  const typeColumn = headers.indexOf("type");
  if (column < 0 || from === to) {return [];}
  return grid.flatMap((cells, index) => {
    if (index === 0 || String(cells[column] ?? "").trim() !== from) {return [];}
    if (type && typeColumn >= 0 && String(cells[typeColumn] ?? "").trim() !== type) {return [];}
    return [{ row: index + 1, column, value: to }];
  });
}

const renameCheck = renamedCells([["type", "category_l1"], ["INCOME", "Gifts"], ["EXPENSE", "Gifts"]], "Gifts", "Presents", "EXPENSE");
if (renameCheck.length !== 1 || renameCheck[0].row !== 3 || renameCheck[0].column !== 1) {
  throw new Error("a rename touches only rows of its own type");
}
const applyCheck = applyCategory([{ type: "EXPENSE", l1: "Food", l2: ["Coffee"], icon: "a", color: "#000000" }], { type: "EXPENSE", l1: "Food", l2: [], icon: "a", color: "#000000" }, { type: "EXPENSE", l1: "Meals", icon: "b", color: "#111111" });
if (applyCheck[0].l1 !== "Meals" || applyCheck[0].l2[0] !== "Coffee") {
  throw new Error("a rename keeps the subcategories");
}

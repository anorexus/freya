type PlacedRow = { rowNumber: number; transactionId: string; type: string; amount: number };
type NextRow = { type: string; amount: number };

export type Placement = {
  /** Rows to overwrite. `index` points into the new rows. */
  updates: Array<{ rowNumber: number; index: number }>;
  added: Array<number>;
  removed: Array<number>;
};

/**
 * Decides which ledger rows an edit rewrites. With a row number only that line changes, and
 * other lines on the receipt stay. A transfer is the exception: its two sides change together.
 */
export function placeRows(rows: Array<PlacedRow>, transactionId: string, next: Array<NextRow>, rowNumber?: number): Placement {
  const receipt = rows.filter((row) => row.transactionId === transactionId);
  const edited = receipt.find((row) => row.rowNumber === rowNumber);
  if (!receipt.length || (rowNumber !== undefined && !edited)) {
    throw new Error("This transaction isn't in your ledger anymore. Sync and try again.");
  }
  let open = receipt;
  if (edited) {
    const others = edited.type === "TRANSFER" ? receipt.filter((row) => row !== edited && row.type === "TRANSFER") : [];
    const paired = others.length === 1 && others[0].amount < 0 !== edited.amount < 0;
    open = paired ? [edited, others[0]] : [edited];
  }

  const taken = new Map<number, number>();
  const take = (index: number, row: PlacedRow | undefined) => {
    if (!row) {return;}
    taken.set(index, row.rowNumber);
    open = open.filter((item) => item !== row);
  };
  // Each side of a transfer keeps its own row, so Transfer Out never lands on the Transfer In line.
  next.forEach((item, index) => {
    if (item.type !== "TRANSFER") {return;}
    take(index, open.find((row) => row.type === "TRANSFER" && row.amount < 0 === item.amount < 0));
  });
  next.forEach((_, index) => {
    if (!taken.has(index)) {take(index, open[0]);}
  });

  return {
    updates: [...taken].map(([index, number]) => ({ rowNumber: number, index })),
    added: next.map((_, index) => index).filter((index) => !taken.has(index)),
    removed: open.map((row) => row.rowNumber),
  };
}

const outRow = { rowNumber: 2, transactionId: "t", type: "TRANSFER", amount: -5 };
const inRow = { rowNumber: 3, transactionId: "t", type: "TRANSFER", amount: 5 };
const feeRow = { rowNumber: 4, transactionId: "t", type: "EXPENSE", amount: -1 };
const sides = [{ type: "TRANSFER", amount: -9 }, { type: "TRANSFER", amount: 9 }];
const shape = (value: Placement) => JSON.stringify([value.updates.map((item) => [item.index, item.rowNumber]).sort(), value.added, value.removed]);
if (shape(placeRows([inRow, outRow, feeRow], "t", sides, 3)) !== "[[[0,2],[1,3]],[],[]]") {throw new Error("transfer edit keeps both rows and the fee");}
if (shape(placeRows([inRow], "t", sides, 3)) !== "[[[1,3]],[0],[]]") {throw new Error("a lone side gains the missing one");}
if (shape(placeRows([outRow, inRow], "t", [{ type: "EXPENSE", amount: -9 }], 3)) !== "[[[0,3]],[],[2]]") {throw new Error("transfer turned expense leaves no half");}
if (shape(placeRows([feeRow, { ...feeRow, rowNumber: 5 }], "t", [{ type: "EXPENSE", amount: -9 }], 5)) !== "[[[0,5]],[],[]]") {throw new Error("line edit keeps the other line");}

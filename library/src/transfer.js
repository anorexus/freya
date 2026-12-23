function signedOf(row) {
  const value = typeof row.signed === "number" ? row.signed : Number(row.amount);
  return Number.isFinite(value) ? value : 0;
}

/** The Transfer Out and Transfer In rows of one transfer. A side is null when the ledger has no single row for it. */
export function transferSides(row, lines = []) {
  const out = signedOf(row) < 0;
  const others = lines.filter((line) => line.type === "TRANSFER" && line !== row && (row.row_number === undefined || line.row_number !== row.row_number));
  // More than one other row is not a plain pair, so no side is guessed.
  const other = others.length === 1 && signedOf(others[0]) < 0 !== out ? others[0] : null;
  return out ? { from: row, to: other } : { from: other, to: row };
}

/** Says what moved and which way, for example "Credit card payment: BSI to BSI 4407". */
export function transferName(from, to) {
  const saving = (wallet) => /^saving/i.test(wallet.assetClass ?? "");
  let kind = "Transfer";
  if (/credit/i.test(to.assetClass ?? "")) {kind = "Credit card payment";}
  else if (saving(from) && !saving(to)) {kind = "Savings withdrawal";}
  else if (saving(to) && !saving(from)) {kind = "Savings top up";}
  else if (/gopay/i.test(to.name)) {kind = "GoPay top up";}
  return `${kind}: ${from.name} to ${to.name}`;
}

const outCheck = { type: "TRANSFER", amount: 8, signed: -8, row_number: 2, wallet_id: "BCA" };
const inCheck = { type: "TRANSFER", amount: 8, signed: 8, row_number: 3, wallet_id: "GoPay" };
const pairCheck = transferSides(inCheck, [outCheck, inCheck]);
if (pairCheck.from !== outCheck || pairCheck.to !== inCheck) {throw new Error("transfer shows both sides");}
if (transferSides(inCheck, [inCheck]).from !== null) {throw new Error("a lone transfer has one side");}
if (transferSides(outCheck, [outCheck, inCheck, { ...inCheck, row_number: 4 }]).to !== null) {throw new Error("three rows are not a pair");}
if (
  transferName({ name: "BSI", assetClass: "Cash" }, { name: "BSI 4407", assetClass: "Credit Card" }) !== "Credit card payment: BSI to BSI 4407"
  || transferName({ name: "Flexi Saver", assetClass: "Saving" }, { name: "Jenius", assetClass: "Cash" }) !== "Savings withdrawal: Flexi Saver to Jenius"
  || transferName({ name: "Jago", assetClass: "Cash" }, { name: "BCA", assetClass: "Cash" }) !== "Transfer: Jago to BCA"
) {
  throw new Error("transfer name");
}

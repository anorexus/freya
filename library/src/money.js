function walletKind(wallet) {
  return String(wallet.assetClass ?? wallet.type ?? "")
    .trim()
    .toLowerCase()
    .replaceAll(/[_-]+/g, " ");
}

export function countsTowardLiquidity(wallet) {
  return walletKind(wallet) !== "credit card";
}

/** Savings, deposits and investments: anything that is not a card, cash, or unlabeled. */
export function isSavings(wallet) {
  return countsTowardLiquidity(wallet) && !["", "cash"].includes(walletKind(wallet));
}

/** Money that can pay for a month without income: cash, savings and deposits, or a wallet with no class. Never investments. */
export function countsTowardRunway(wallet) {
  return /^(cash|savings?|deposits?|deposito)?$/.test(walletKind(wallet));
}

export function availableLiquidity(wallets) {
  return wallets.reduce((sum, wallet) => (countsTowardLiquidity(wallet) ? sum + wallet.balance : sum), 0);
}

/** What is owed on credit cards, as a positive number. An overpaid card does not offset another. */
export function creditCardDebt(wallets) {
  return wallets.reduce((sum, wallet) => (countsTowardLiquidity(wallet) ? sum : sum + Math.max(0, -wallet.balance)), 0);
}

/** Borrowed under the Debt category and not yet repaid. Debt Collection is money others pay back, so it never lowers it. */
export function unpaidDebt(rows) {
  let owed = 0;
  for (const row of rows) {
    const amount = Math.abs(typeof row.signed === "number" ? row.signed : Number(row.amount)) || 0;
    if (row.category_l1 === "Debt") {owed += amount;}
    if (row.category_l1 === "Repayment") {owed -= amount;}
  }
  return Math.max(0, owed);
}

/** The one net worth: every account, less card debt and `borrowed` from `unpaidDebt`. An overpaid card adds nothing. */
export function netWorthOf(wallets, borrowed = 0) {
  return availableLiquidity(wallets) - creditCardDebt(wallets) - borrowed;
}

/** Free to spend: everyday cash, plus savings when asked, less card debt and what plans still need. */
export function freeToSpend(wallets, reserved, withSavings = false) {
  const savings = availableLiquidity(wallets.filter(isSavings));
  const cash = availableLiquidity(wallets) - savings;
  const debt = creditCardDebt(wallets);
  const base = withSavings ? cash + savings : cash;
  return { cash, savings, debt, base, free: base - debt - reserved };
}

export function formatRupiah(amount) {
  const rounded = Math.round(amount);
  const body = Math.abs(rounded).toString().replaceAll(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `Rp${rounded < 0 ? "-" : ""}${body}`;
}

export function formatSignedRupiah(amount) {
  if (amount > 0) {return `+${formatRupiah(amount)}`;}
  return formatRupiah(amount);
}

const loan = [{ category_l1: "Debt", signed: 25 }, { category_l1: "Repayment", signed: -10 }, { category_l1: "Debt Collection", signed: 7 }];
if (
  unpaidDebt(loan) !== 15
  || netWorthOf([{ type: "Cash", balance: 100 }, { type: "Cash", balance: -20 }, { type: "Credit Card", balance: -30 }, { type: "Credit Card", balance: 40 }], 15) !== 35
) {
  throw new Error("net worth is every account less card debt and unpaid debt");
}

const purse = [{ balance: 100 }, { balance: 50, assetClass: "Cash" }, { balance: 900, assetClass: "Savings" }, { balance: -30, assetClass: "Credit Card" }];
if (freeToSpend(purse, 20).free !== 100 || freeToSpend(purse, 20, true).free !== 1000) {
  throw new Error("free to spend leaves savings out unless asked");
}

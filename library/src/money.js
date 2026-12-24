function walletKind(wallet) {
  return String(wallet.assetClass ?? "")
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

const purse = [{ balance: 100 }, { balance: 50, assetClass: "Cash" }, { balance: 900, assetClass: "Savings" }, { balance: -30, assetClass: "Credit Card" }];
if (freeToSpend(purse, 20).free !== 100 || freeToSpend(purse, 20, true).free !== 1000) {
  throw new Error("free to spend leaves savings out unless asked");
}

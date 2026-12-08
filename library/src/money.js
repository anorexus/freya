export function countsTowardLiquidity(wallet) {
  const kind = String(wallet.assetClass ?? "")
    .trim()
    .toLowerCase()
    .replaceAll(/[_-]+/g, " ");
  return kind !== "credit card";
}

export function availableLiquidity(wallets) {
  return wallets.reduce((sum, wallet) => (countsTowardLiquidity(wallet) ? sum + wallet.balance : sum), 0);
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

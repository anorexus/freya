import type { WalletOption } from "./wallets";

/**
 * Maps normalized account keys/aliases to logo files in `public/logos/`.
 * Add new entries here as you add logo files to `public/logos/`.
 */
const ACCOUNT_LOGO_MAP: Record<string, string> = {
  bca: "/logos/bca.svg",
  mandiri: "/logos/mandiri.svg",
  bni: "/logos/bni.svg",
  bri: "/logos/bri.svg",
  jago: "/logos/jago.svg",
  jenius: "/logos/jenius.svg",
  gopay: "/logos/gopay.svg",
  ovo: "/logos/ovo.svg",
  dana: "/logos/dana.svg",
  shopeepay: "/logos/shopeepay.svg",
  bibit: "/logos/bibit.svg",
};

// Sort longest keys first so specific names match before shorter substrings.
const SORTED_KEYS = Object.keys(ACCOUNT_LOGO_MAP).sort((a, b) => b.length - a.length);

/**
 * Resolves a logo URL for an account/wallet using:
 * 1. Explicit `wallet.logo` (full URL, `/logos/...` path, or filename/key)
 * 2. Exact match on normalized `wallet.id`
 * 3. Substring match on normalized `wallet.name`
 * Returns `null` if no logo matches (caller should render a fallback icon/monogram).
 */
export function resolveAccountLogo(
  wallet: Pick<WalletOption, "id" | "name"> & { logo?: string },
): string | null {
  const explicit = wallet.logo?.trim();
  if (explicit) {
    if (explicit.startsWith("http://") || explicit.startsWith("https://") || explicit.startsWith("/")) {
      return explicit;
    }
    const key = explicit.toLowerCase();
    if (ACCOUNT_LOGO_MAP[key]) {return ACCOUNT_LOGO_MAP[key];}
    return `/logos/${explicit.includes(".") ? explicit : `${explicit}.svg`}`;
  }

  const normalizedId = wallet.id.trim().toLowerCase();
  if (ACCOUNT_LOGO_MAP[normalizedId]) {
    return ACCOUNT_LOGO_MAP[normalizedId];
  }

  const normalizedName = wallet.name.trim().toLowerCase();
  for (const key of SORTED_KEYS) {
    if (normalizedName.includes(key)) {
      return ACCOUNT_LOGO_MAP[key];
    }
  }

  return null;
}

/** Returns 1–2 uppercase initials for use as a fallback monogram when no logo is available. */
export function accountInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {return "?";}
  if (parts.length === 1) {return parts[0].slice(0, 2).toUpperCase();}
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

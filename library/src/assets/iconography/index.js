/** Icons for new UI. Import from here; do not add copies under assets/icon. */

/** Duotone SVGs share gradient ids. Stamp each copy before injecting it. */
export function scopeSvg(svg, rawUid) {
  // Plan ids carry spaces and "&" (budget-Food & Beverages-Coffee), which break url(#id) references.
  const uid = String(rawUid).replaceAll(/[^\w-]/g, "_");
  return svg
    .replaceAll(/\bid="([^"]+)"/g, (_, name) => `id="${name}-${uid}"`)
    .replaceAll(/url\(#([^)]+)\)/g, (_, name) => `url(#${name}-${uid})`);
}

export { default as searchBasic } from "./type=basic, variants=search.svg?raw";
export { default as addOutline } from "./type=basic, variants=add_outline.svg?raw";
export { default as user } from "./type=basic, variants=user.svg?raw";
export { default as calendar } from "./type=basic, variants=calendar.svg?raw";
export { default as time } from "./type=basic, variants=time.svg?raw";
export { default as back } from "./type=basic, variants=back.svg?raw";
export { default as transferBasic } from "./type=basic, variants=transfer.svg?raw";
export { default as expenseBasic } from "./type=basic, variants=expense.svg?raw";
export { default as incomeBasic } from "./type=basic, variants=income.svg?raw";
export { default as close } from "./type=basic, variants=close.svg?raw";
export { default as deleteBasic } from "./type=basic, variants=delete.svg?raw";
export { default as edit } from "./type=basic, variants=edit.svg?raw";
export { default as check } from "./type=basic, variants=check.svg?raw";
export { default as menu } from "./type=basic, variants=menu.svg?raw";
export { default as trendUp } from "./type=basic, variants=trend_up.svg?raw";
export { default as trendDown } from "./type=basic, variants=trend_down.svg?raw";
export { default as sync } from "./type=basic, variants=sync.svg?raw";
export { default as reset } from "./type=Folder Sync, variants=reset.svg?raw";
export { default as importStatements } from "./type=Folder Sync, variants=import.svg?raw";
export { default as arrowRight } from "./type=basic, variants=arrow_right.svg?raw";
export { default as arrowLeft } from "./type=basic, variants=arrow_left.svg?raw";
export { default as arrowUp } from "./type=basic, variants=arrow_up.svg?raw";
export { default as arrowDown } from "./type=basic, variants=arrow_down.svg?raw";
export { default as afford } from "./type=basic, variants=afford.svg?raw";
export { default as insight } from "./type=basic, variants=insight.svg?raw";
export { default as report } from "./type=basic, variants=report.svg?raw";

export { default as logout } from "./type=duotone, variants=logout.svg?raw";
export { default as ledger } from "./type=duotone, variants=ledger.svg?raw";
export { default as profile } from "./type=duotone, variants=profile.svg?raw";
export { default as add } from "./type=duotone, variants=add.svg?raw";
export { default as wallet } from "./type=duotone, variants=wallet.svg?raw";
export { default as transactions } from "./type=duotone, variants=transactions.svg?raw";
export { default as all } from "./type=duotone, variants=all.svg?raw";
export { default as settings } from "./type=duotone, variants=settings.svg?raw";
export { default as search } from "./type=duotone, variants=search.svg?raw";
export { default as hamburger } from "./type=duotone, variants=hamburger.svg?raw";
export { default as dashboard } from "./type=duotone, variants=dashboard.svg?raw";
export { default as library } from "./type=duotone, variants=library.svg?raw";
export { default as category } from "./type=duotone, variants=category.svg?raw";
export { default as calendarDuotone } from "./type=duotone, variants=calendar.svg?raw";


export { default as billerNetflix } from "./biller/variants=netflix.svg?raw";
export { default as billerGrokBuild } from "./biller/variants=grok_build.svg?raw";
export { default as billerMyRepublic } from "./biller/variants=myrepublic.svg?raw";
export { default as billerApple } from "./biller/variants=apple.svg?raw";
export { default as billerYoutube } from "./biller/variants=youtube.svg?raw";
export { default as billerClaude } from "./biller/variants=claude.svg?raw";
export { default as billerPln } from "./biller/variants=pln.svg?raw";
export { default as billerGoogle } from "./biller/variants=google.svg?raw";
export { default as billerGrab } from "./biller/variants=grab.svg?raw";
export { default as billerFigma } from "./biller/variants=figma.svg?raw";
export { default as savings } from "./type=duotone, variants=savings.svg?raw";

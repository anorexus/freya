import { useId } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { arrowRight as seeMoreIcon, scopeSvg } from "../assets/iconography/index.js";
import dotIcon from "../assets/icon/tx-dots.svg?raw";
import { user as userIcon } from "../assets/iconography/index.js";
import bcaMark from "../assets/wallets/bca.svg";
import cashMark from "../assets/wallets/cash.svg";
import gopayMark from "../assets/wallets/gopay.png";
import { netting } from "../expense.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { inLabeledMonth } from "../period.js";
import { accountMarkUrl } from "./accountMark.js";
import { ProgressBar } from "./ProgressBar.jsx";
import "./Button.css";
import "./TransactionListCard.css";

const ROW_LIMIT = 6;

const CATEGORY_SVGS = Object.fromEntries(
  Object.entries(import.meta.glob("../assets/iconography/category/*.svg", { query: "?raw", import: "default", eager: true })).map(
    ([path, svg]) => [path.match(/variants=(.+)\.svg$/)?.[1] ?? "", svg],
  ),
);

/** Names a category can pick as its icon. */
export const CATEGORY_ICONS = Object.keys(CATEGORY_SVGS).filter((key) => key !== "unknown").sort();

const ICON_ALIAS = {
  food: "consumables",
  groceries: "shopping",
  housing: "household",
  utilities: "bills",
  transport: "transportation",
  salary: "income",
  withdrawal: "cashout",
  tax: "tax_fees",
};

function iconKey(icon) {
  const raw = String(icon || "").trim().toLowerCase();
  const file = raw.match(/variants=([^./\s]+)/)?.[1];
  return (file || raw).replace(/\.svg$/, "").replaceAll(/\s+/g, "_");
}

/** Question-mark paths from variants=unknown.svg, inside the shared category container. */
function unknownCategorySvg() {
  const glyph = [...CATEGORY_SVGS.unknown.matchAll(/<path [^>]*fill="#E8E8E8"\/>/g)].map((match) => match[0]).join("");
  return CATEGORY_SVGS.expense.replace(/<path [^>]*fill="#E8E8E8"\/>/, glyph);
}

function categorySvg(icon, name) {
  if (iconKey(icon) === "unknown") {return unknownCategorySvg();}
  const keys = [iconKey(icon), ICON_ALIAS[iconKey(icon)], iconKey(name), ICON_ALIAS[iconKey(name)]];
  return keys.map((key) => CATEGORY_SVGS[key]).find(Boolean) || CATEGORY_SVGS.expense;
}

export function categoryMark(icon, name, color, id) {
  const svg = categorySvg(icon, name);
  const hex = color.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((char) => char + char).join("") : hex;
  const channel = (start) => (Number.parseInt(full.slice(start, start + 2), 16) / 255).toFixed(5);
  const shadow = `0 0 0 0 ${channel(0)} 0 0 0 0 ${channel(2)} 0 0 0 0 ${channel(4)} 0 0 0 0.24 0`;
  const glyph = iconKey(icon) === "unknown" ? svg : svg.replaceAll("#E8E8E8", color);
  return scopeSvg(
    glyph
      .replaceAll('stop-color="white"', `stop-color="${color}"`)
      .replaceAll("0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.24 0", shadow),
    id,
  );
}

const markUrls = new Map();

/** The same mark as one image shared by every row. Inline copies cost about 9 KB of markup and two filters a row. */
export function categoryMarkUrl(icon, name, color) {
  const key = `${icon}|${name}|${color}`;
  let url = markUrls.get(key);
  if (!url) {
    url = `data:image/svg+xml,${encodeURIComponent(categoryMark(icon, name, color, "mark"))}`;
    markUrls.set(key, url);
  }
  return url;
}

export function categoryPaint(name, categories, type) {
  const typed = type ? categories.find((category) => category.l1 === name && category.type === type) : null;
  const match = typed || categories.find((category) => category.l1 === name);
  if (!match) {return { color: "#FFFFFF", icon: "unknown" };}
  return { color: match.color || "#9E9E9E", icon: match.icon || "expense" };
}
if (categoryPaint("Gifts", [
  { type: "INCOME", l1: "Gifts", icon: "gift", color: "#81C784" },
  { type: "EXPENSE", l1: "Gifts", icon: "gift", color: "#EC407A" },
], "EXPENSE").color !== "#EC407A") {
  throw new Error("expense gifts keep the expense color");
}
if (categoryPaint("Nope", [{ type: "EXPENSE", l1: "Food", icon: "consumables", color: "#111111" }], "EXPENSE").icon !== "unknown") {
  throw new Error("unmatched category uses the unknown mark");
}
const unknownMark = categoryMark("unknown", "Nope", "#FFFFFF", "unknown-check");
if (!unknownMark.includes("#E8E8E8") || !unknownMark.includes('stop-color="#FFFFFF"')) {
  throw new Error("unknown category keeps the glyph on a white container");
}

function formatStamp(date, time = "") {
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const label = `${weekday}, ${day}`;
  return time ? `${label}, ${time}` : label;
}

/** `ledger` holds the rows before filtering, so a refund the filter hides still reduces its purchase. */
function rowsFor(transactions, today, limit, startDay, ledger = transactions) {
  const settled = netting(ledger);
  const shown = new Set(transactions);
  const rows = ledger
    .map((row, index) => {
      const signed = typeof row.signed === "number" ? row.signed : Number(row.amount);
      const transfer = row.type === "TRANSFER" && signed !== 0;
      return { ...row, spent: transfer ? Math.abs(signed) : settled.spend[index], shownType: transfer ? "TRANSFER" : settled.type[index] };
    })
    .filter((row, index) => shown.has(ledger[index]) && row.spent > 0)
    .filter((row) => inLabeledMonth(row.date, today, startDay))
    .filter((row) => row.type === "INCOME" || row.type === "EXPENSE" || row.type === "TRANSFER")
    .sort((a, b) => b.date - a.date || b.amount - a.amount);
  return limit ? rows.slice(0, limit) : rows;
}

function dayKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function sortedRows(rows, sort) {
  const copy = [...rows];
  if (sort === "oldest") {copy.sort((a, b) => a.date - b.date || a.amount - b.amount);}
  else if (sort === "highest") {copy.sort((a, b) => b.spent - a.spent || b.date - a.date);}
  else if (sort === "lowest") {copy.sort((a, b) => a.spent - b.spent || a.date - b.date);}
  else if (sort === "az") {copy.sort((a, b) => (a.category_l1 || "").localeCompare(b.category_l1 || "") || b.date - a.date);}
  else if (sort === "za") {copy.sort((a, b) => (b.category_l1 || "").localeCompare(a.category_l1 || "") || b.date - a.date);}
  return copy;
}

const partRefunded = [
  { type: "EXPENSE", amount: 50, signed: -50, category_l1: "Family", transaction_id: "a", date: new Date(2026, 11, 2) },
  { type: "INCOME", amount: 45, signed: 45, category_l1: "Refund", transaction_id: "a", date: new Date(2026, 11, 3) },
  { type: "EXPENSE", amount: 20, signed: -20, category_l1: "Family", transaction_id: "b", date: new Date(2026, 11, 2) },
];
if (sortedRows(rowsFor(partRefunded.filter((row) => row.category_l1 === "Family"), new Date(2026, 11, 9), 0, 1, partRefunded), "highest").map((row) => row.spent).join() !== "20,5") {
  throw new Error("a refund hidden by a filter still reduces its purchase");
}

function groupsFor(rows) {
  const groups = [];
  rows.forEach((row) => {
    const key = dayKey(row.date);
    let group = groups.find((entry) => entry.key === key);
    if (!group) {
      group = { key, date: row.date, rows: [], spent: 0, income: 0 };
      groups.push(group);
    }
    group.rows.push(row);
    const kind = row.shownType ?? row.type;
    if (kind === "EXPENSE" || (kind === "TRANSFER" && !(Number(row.signed) > 0))) {group.spent += row.spent ?? row.amount;}
    if (kind === "INCOME" || (kind === "TRANSFER" && Number(row.signed) > 0)) {group.income += row.spent ?? row.amount;}
  });
  return groups;
}

const WALLET_MARKS = { bca: bcaMark, gopay: gopayMark, cash: cashMark };

function beneficiaryLabel(value) {
  const names = String(value || "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== "self");
  if (names.length === 0) {return "";}
  if (names.length === 1) {return names[0];}
  return `${names.length} people`;
}

function AccountMark({ id, icon }) {
  const url = accountMarkUrl(icon, id);
  if (url) {return <span className="tx-account-mark is-sheet"><img src={url} alt="" draggable={false} /></span>;}
  const kind = WALLET_MARKS[id] ? id : "cash";
  return (
    <span className={`tx-account-mark is-${kind}`}>
      <img src={WALLET_MARKS[kind]} alt="" />
    </span>
  );
}

export function TransactionRow({ row, iconId, categories, wallets, onOpen, showBeneficiary = true, title, stamp, progress, logo, level = "positive", spentOf, disabled, selected, still = false }) {
  const kind = row.shownType ?? row.type;
  const paint = categoryPaint(row.category_l1, categories, kind);
  const color = paint.color;
  const credit = kind === "INCOME" || (kind === "TRANSFER" && Number(row.signed) > 0);
  const category = row.category_l1 || (paint.icon === "unknown" ? "Unknown" : "");
  const heading = title || category;
  const item = row.name && row.name !== heading ? row.name : "";
  const beneficiary = showBeneficiary ? beneficiaryLabel(row.beneficiary) : "";
  const account = wallets.find((wallet) => wallet.id === row.wallet_id);
  const accountName = account?.name || row.wallet_id || "Unknown";
  const accountIcon = account ? account.icon : "unknown";
  const accountId = account ? account.id : "unknown";
  const used = progress ?? row.progress;
  const showBar = typeof used === "number";
  const body = (
    <>
      <div className="tx-main">
        <span className="tx-mark-wrap">
          {logo ? (
            <span className="tx-mark is-logo" style={{ "--tx": "var(--typography-body)" }} dangerouslySetInnerHTML={{ __html: scopeSvg(logo, iconId) }} />
          ) : (
            <span className="tx-mark" style={{ "--tx": color }}><img src={categoryMarkUrl(paint.icon, category, color)} alt="" width="24" height="24" draggable={false} /></span>
          )}
          {/* An allowance is a person, not a category, so its mark takes no badge. */}
          {logo === userIcon ? null : logo ? (
            beneficiary ? <span className="tx-badge" style={{ "--tx": color }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: userIcon }} />
              : <span className="tx-badge" style={{ "--tx": color }} aria-hidden="true"><img src={categoryMarkUrl(paint.icon, category, color)} alt="" draggable={false} /></span>
          ) : beneficiary ? <span className="tx-person is-badge" aria-hidden="true" dangerouslySetInnerHTML={{ __html: userIcon }} /> : null}
        </span>
        <span className="tx-copy">
          <span className="tx-title">
            <span className="tx-name">{heading}</span>
            {beneficiary ? (
              <span className="tx-beneficiary">
                <span className="tx-dot" dangerouslySetInnerHTML={{ __html: dotIcon }} />
                <span className="tx-person" dangerouslySetInnerHTML={{ __html: userIcon }} />
                <span className="tx-beneficiary-name">{beneficiary}</span>
              </span>
            ) : null}
          </span>
          <span className="tx-meta">
            <span className="tx-date">{stamp || formatStamp(row.date, row.time)}</span>
            {item ? (
              <>
                <span className="tx-dot" dangerouslySetInnerHTML={{ __html: dotIcon }} />
                <span className="tx-note">{item}</span>
              </>
            ) : null}
          </span>
        </span>
      </div>
      <span className="tx-side">
        <span className="tx-figures">
          <span className={credit ? "tx-amount is-credit" : "tx-amount"}>
            {spentOf
              ? formatRupiah(spentOf.limit)
              : credit ? formatSignedRupiah(row.spent ?? row.amount) : formatRupiah(row.spent ?? row.amount)}
          </span>
          {spentOf ? (
            /* A payment within its plan is good; a budget is only neutral until used up. */
            <span className={spentOf.label ? (spentOf.spent > spentOf.limit ? "tx-used is-negative" : "tx-used is-positive") : (spentOf.spent >= spentOf.limit ? "tx-used is-negative" : "tx-used")}>{spentOf.label || "Used"} • {formatRupiah(spentOf.spent)}</span>
          ) : row.wallet_id ? (
            <span className="tx-account">
              <span className="tx-account-name">{accountName}</span>
              <AccountMark id={accountId} icon={accountIcon} />
            </span>
          ) : null}
        </span>
      </span>
    </>
  );
  // A row that only shows something is not a control.
  if (still) {return <div className="tx-row">{body}</div>;}
  return (
    <button type="button" className={showBar ? "tx-row is-progress" : "tx-row"} onClick={() => onOpen?.(row)} disabled={disabled} aria-pressed={selected}>
      {showBar ? <span className="tx-head">{body}</span> : body}
      {showBar ? (
        <span className="tx-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, used))} aria-label={`${heading} used`}>
          <ProgressBar value={used} level={level} />
        </span>
      ) : null}
    </button>
  );
}

export function TransactionListCard({ transactions, ledger = transactions, categories = CATEGORIES, wallets = [], today = new Date(), onSeeMore, onOpen, grouped = false, sort = "newest", sortLabel = "", startDay = 25 }) {
  const baseId = useId().replaceAll(':', "");
  const rows = sortedRows(rowsFor(transactions, today, grouped ? 0 : ROW_LIMIT, startDay, ledger), sort);

  if (!grouped) {
    return (
      <article className="tx-card">
        <header className="tx-card-head">
          <h2>Transactions</h2>
          <button type="button" className="fy-btn is-secondary tx-more" onClick={onSeeMore}>
            See more
            <span className="fy-glyph" dangerouslySetInnerHTML={{ __html: seeMoreIcon }} />
          </button>
        </header>
        <div className="tx-list">
          {rows.map((row, index) => (
            <TransactionRow key={`${dayKey(row.date)}-${row.category_l1}-${index}`} row={row} iconId={`${baseId}-${index}`} categories={categories} wallets={wallets} onOpen={onOpen} />
          ))}
        </div>
      </article>
    );
  }

  const groups = groupsFor(rows);

  if (sort !== "newest") {
    return (
      <article className="tx-card">
        {rows.length === 0 ? (
          <p className="tx-empty">No transactions match your search.</p>
        ) : (
          <>
            <header className="tx-day">
              <h2>{sortLabel}</h2>
            </header>
            <div className="tx-list">
              {rows.map((row, index) => (
                <TransactionRow key={`${dayKey(row.date)}-${row.category_l1}-${index}`} row={row} iconId={`${baseId}-sort-${index}`} categories={categories} wallets={wallets} onOpen={onOpen} />
              ))}
            </div>
          </>
        )}
      </article>
    );
  }

  if (groups.length === 0) {
    return (
      <article className="tx-card">
        <p className="tx-empty">No transactions match your search.</p>
      </article>
    );
  }

  return (
    <div className="tx-days">
      {groups.map((group) => (
        <article className="tx-card" key={group.key}>
          <header className="tx-day">
            <h2>{formatStamp(group.date)}</h2>
            <p>{group.spent > 0 ? `Spent ${formatRupiah(group.spent)}` : `Income ${formatSignedRupiah(group.income)}`}</p>
          </header>
          <div className="tx-list">
            {group.rows.map((row, index) => (
              <TransactionRow key={`${group.key}-${row.category_l1}-${index}`} row={row} iconId={`${baseId}-${group.key}-${index}`} categories={categories} wallets={wallets} onOpen={onOpen} />
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

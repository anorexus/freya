import { useId } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import barsIcon from "../assets/icon/tx-bars.svg?raw";
import { arrowRight as seeMoreIcon } from "../assets/iconography/index.js";
import dotIcon from "../assets/icon/tx-dots.svg?raw";
import { user as userIcon } from "../assets/iconography/index.js";
import bcaMark from "../assets/wallets/bca.svg";
import cashMark from "../assets/wallets/cash.svg";
import gopayMark from "../assets/wallets/gopay.png";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import "./Button.css";
import "./TransactionListCard.css";

const ROW_LIMIT = 6;

function tintIcon(svg, color, id) {
  const hex = color.replace("#", "");
  const channel = (start) => (Number.parseInt(hex.slice(start, start + 2), 16) / 255).toFixed(5);
  const shadow = `0 0 0 0 ${channel(0)} 0 0 0 0 ${channel(2)} 0 0 0 0 ${channel(4)} 0 0 0 0.24 0`;
  return svg
    .replaceAll("#EC407A", color)
    .replaceAll("0 0 0 0 0.92549 0 0 0 0 0.25098 0 0 0 0 0.478431 0 0 0 0.24 0", shadow)
    .replaceAll("filter0_i_0_375", `${id}-f`)
    .replaceAll("paint0_linear_0_375", `${id}-p0`)
    .replaceAll("paint1_linear_0_375", `${id}-p1`);
}

function categoryColor(name, categories) {
  return categories.find((category) => category.l1 === name)?.color ?? "#9E9E9E";
}

function formatStamp(date, time = "") {
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const label = `${weekday}, ${day}`;
  return time ? `${label}, ${time}` : label;
}

function rowsFor(transactions, today, limit) {
  const month = today.getMonth();
  const year = today.getFullYear();
  const rows = transactions
    .filter((row) => row.date.getMonth() === month && row.date.getFullYear() === year)
    .filter((row) => row.type === "INCOME" || row.type === "EXPENSE")
    .sort((a, b) => b.date - a.date || b.amount - a.amount);
  return limit ? rows.slice(0, limit) : rows;
}

function dayKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function sortedRows(rows, sort) {
  const copy = [...rows];
  if (sort === "oldest") copy.sort((a, b) => a.date - b.date || a.amount - b.amount);
  else if (sort === "highest") copy.sort((a, b) => b.amount - a.amount || b.date - a.date);
  else if (sort === "lowest") copy.sort((a, b) => a.amount - b.amount || a.date - b.date);
  else if (sort === "az") copy.sort((a, b) => (a.category_l1 || "").localeCompare(b.category_l1 || "") || b.date - a.date);
  else if (sort === "za") copy.sort((a, b) => (b.category_l1 || "").localeCompare(a.category_l1 || "") || b.date - a.date);
  return copy;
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
    if (row.type === "EXPENSE") group.spent += row.amount;
    if (row.type === "INCOME") group.income += row.amount;
  });
  return groups;
}

const WALLET_MARKS = { bca: bcaMark, gopay: gopayMark, cash: cashMark };

function beneficiaryLabel(value) {
  const names = String(value || "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== "self");
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  return `${names.length} people`;
}

function AccountMark({ id }) {
  const kind = WALLET_MARKS[id] ? id : "cash";
  return (
    <span className={`tx-account-mark is-${kind}`}>
      <img src={WALLET_MARKS[kind]} alt="" />
    </span>
  );
}

export function TransactionRow({ row, iconId, categories, wallets, onOpen }) {
  const color = categoryColor(row.category_l1, categories);
  const credit = row.type === "INCOME";
  const category = row.category_l1 || "";
  const item = row.name && row.name !== category ? row.name : "";
  const beneficiary = beneficiaryLabel(row.beneficiary);
  const account = wallets.find((wallet) => wallet.id === row.wallet_id) ?? wallets[0];
  return (
    <button type="button" className="tx-row" onClick={() => onOpen?.(row)}>
      <div className="tx-main">
        <span className="tx-mark" style={{ "--tx": color }} dangerouslySetInnerHTML={{ __html: tintIcon(barsIcon, color, iconId) }} />
        <span className="tx-copy">
          <span className="tx-title">
            <span className="tx-name">{category}</span>
            {beneficiary ? (
              <span className="tx-beneficiary">
                <span className="tx-dot" dangerouslySetInnerHTML={{ __html: dotIcon }} />
                <span className="tx-person" dangerouslySetInnerHTML={{ __html: userIcon }} />
                <span className="tx-beneficiary-name">{beneficiary}</span>
              </span>
            ) : null}
          </span>
          <span className="tx-meta">
            <span className="tx-date">{formatStamp(row.date, row.time)}</span>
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
            {credit ? formatSignedRupiah(row.amount) : formatRupiah(row.amount)}
          </span>
          {account ? (
            <span className="tx-account">
              <span className="tx-account-name">{account.name}</span>
              <AccountMark id={account.id} />
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

export function TransactionListCard({ transactions, categories = CATEGORIES, wallets = [], today = new Date(), onSeeMore, onOpen, grouped = false, sort = "newest", sortLabel = "" }) {
  const baseId = useId().replace(/:/g, "");
  const rows = sortedRows(rowsFor(transactions, today, grouped ? 0 : ROW_LIMIT), sort);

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
          <p className="tx-empty">No transactions for this search.</p>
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
        <p className="tx-empty">No transactions for this search.</p>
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

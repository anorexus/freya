import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";

/** @type {{ id: string, name: string }[]} */
const NO_PEOPLE = [];
import { all as allIcon, transactions as transactionsIcon, searchBasic as searchIcon, close as closeIcon, scopeSvg } from "../assets/iconography/index.js";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { sampleTransactions } from "../cashflow.js";
import { formatRupiah } from "../money.js";
import { AddTransactionCardV2 } from "./AddTransactionCardV2.jsx";
import { ActionToast, TransactionDetails, draftFromRow, linesFor } from "./TransactionDetails.jsx";
import { monthOffsetFor, transactionMonthSpan } from "./Dashboard.jsx";
import { settledRows, subcategoryName } from "../expense.js";
import { inLabeledMonth, labeledPeriod, useHolidayYears } from "../period.js";
import { adoptMonth, stepMonth, useViewMonth } from "../viewMonth.js";
import { Button, DropMenu, WalletDropdown, buttonIcons, useDismiss } from "./Button.jsx";
import { MonthPicker } from "./MonthPicker.jsx";
import { SpendingCardLandscape } from "./SpendingCardLandscape.jsx";
import { categoryMark, categoryPaint, TransactionListCard } from "./TransactionListCard.jsx";
import "./Dashboard.css";
import "./Transactions.css";

const WALLETS = [
  { id: "bca", name: "BCA", balance: 12_400_000 },
  { id: "cash", name: "Main Cash", balance: 4_820_000 },
  { id: "gopay", name: "GoPay", balance: 1_280_000 },
];

/** Credit-card spend is shown against the card limit, not income. */
function cardLimitOf(wallet) {
  const key = `${wallet?.id ?? ""} ${wallet?.name ?? ""}`;
  if (key.includes("4407")) {return 10_000_000;}
  if (key.includes("4607")) {return 20_000_000;}
  return 0;
}
if (cardLimitOf({ name: "BSI 4407" }) !== 10_000_000 || cardLimitOf({ id: "4607" }) !== 20_000_000 || cardLimitOf({ name: "BCA" }) !== 0) {
  throw new Error("card limit");
}

function formatRange(start, end) {
  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = start.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const endLabel = end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return sameYear ? `${startLabel} – ${endLabel}` : `${startLabel} ${start.getFullYear()} – ${endLabel}`;
}

export function matches(row, query) {
  const haystack = [row.name, row.category_l1, row.beneficiary, row.type, row.note, formatRupiah(row.amount)].filter(Boolean).join(" ").toLowerCase();
  return haystack.includes(query);
}

const SORTS = [
  ["newest", "Newest"],
  ["oldest", "Oldest"],
  ["highest", "Highest amount"],
  ["lowest", "Lowest amount"],
  ["az", "A-Z"],
  ["za", "Z-A"],
];

function SortDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const label = SORTS.find(([id]) => id === value)?.[1] ?? "Sort by";
  useDismiss(open, rootRef, () => setOpen(false));

  function choose(next) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div className="fy-drop tx-filter" ref={rootRef}>
      <Button variant="dropdown" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((current) => !current)}>
        {value === "newest" ? "Sort by" : label}
      </Button>
      <DropMenu open={open} className="tx-filter-menu">
          {SORTS.map(([id, name]) => (
            <li key={id}>
              <button type="button" role="option" aria-selected={id === value} onClick={() => choose(id)}>
                {name}
              </button>
            </li>
          ))}
      </DropMenu>
    </div>
  );
}

function rowPeople(row) {
  return String(row.beneficiary || "").split(",").map((name) => name.trim()).filter(Boolean);
}

function BeneficiaryDropdown({ names, value, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  useDismiss(open, rootRef, () => setOpen(false));

  function choose(next) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div className="fy-drop tx-filter" ref={rootRef}>
      <Button variant="dropdown" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((current) => !current)}>
        {value === "all" ? "Beneficiary" : value}
      </Button>
      <DropMenu open={open} className="tx-filter-menu">
        <li>
          <button type="button" role="option" aria-selected={value === "all"} onClick={() => choose("all")}>All beneficiaries</button>
        </li>
        {names.map((name) => (
          <li key={name}>
            <button type="button" role="option" aria-selected={name === value} onClick={() => choose(name)}>{name}</button>
          </li>
        ))}
      </DropMenu>
    </div>
  );
}

function listedRows(rows, walletId) {
  return walletId === "all" ? rows.filter((row) => row.type !== "TRANSFER") : rows;
}
if (listedRows([{ type: "TRANSFER" }, { type: "EXPENSE" }], "all").length !== 1 || listedRows([{ type: "TRANSFER" }], "bca").length !== 1) {
  throw new Error("all wallets hides transfers");
}

function rowsInCategory(rows, categoryId, subId) {
  if (categoryId === "all") {return rows;}
  const parent = rows.filter((row) => row.category_l1 === categoryId);
  if (!subId) {return parent;}
  return parent.filter((row) => subcategoryName(categoryId, row.category_l2) === subId);
}
if (rowsInCategory(
  [{ category_l1: "Food", category_l2: "Cafe" }, { category_l1: "Food", category_l2: "Snack" }],
  "Food",
  "Cafe",
).length !== 1) {
  throw new Error("subcategory filter");
}

function subcategoryNames(rows, parent) {
  const totals = new Map();
  for (const row of rows) {
    if (row.type !== "EXPENSE" || row.category_l1 !== parent) {continue;}
    const name = subcategoryName(parent, row.category_l2);
    totals.set(name, (totals.get(name) || 0) + Math.abs(Number(row.amount) || 0));
  }
  return [...totals.entries()].sort((left, right) => right[1] - left[1]).map(([name]) => name);
}

function CategoryMark({ name, categories, parent, all = false }) {
  const uid = useId().replaceAll(":", "");
  if (all) {
    return <span className="fy-wallet-mark is-all" dangerouslySetInnerHTML={{ __html: scopeSvg(allIcon, uid) }} />;
  }
  const paintName = categories.some((category) => category.l1 === name) ? name : parent;
  const paint = categoryPaint(paintName, categories);
  return (
    <span
      className="tx-filter-mark"
      style={{ "--swatch": paint.color }}
      dangerouslySetInnerHTML={{ __html: categoryMark(paint.icon, paintName, paint.color, uid) }}
    />
  );
}

export function CategoryDropdown({ categories, value, parent = null, subs = [], onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const names = parent
    ? [parent, ...subs.filter((name) => name !== parent)]
    : [...new Set(categories.map((category) => category.l1))];
  const label = value === "all" ? "Category" : value;
  useDismiss(open, rootRef, () => setOpen(false));

  function choose(next) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div className="fy-drop tx-filter" ref={rootRef}>
      <Button variant="dropdown" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((current) => !current)}>
        {label}
      </Button>
      <DropMenu open={open} className="tx-filter-menu">
          <li>
            <button type="button" role="option" aria-selected={value === "all"} onClick={() => choose("all")}>
              <CategoryMark all />
              All categories
            </button>
          </li>
          {names.map((name) => (
            <li key={name}>
              <button type="button" role="option" aria-selected={name === value} onClick={() => choose(name)}>
                <CategoryMark name={name} categories={categories} parent={parent} />
                {name}
              </button>
            </li>
          ))}
      </DropMenu>
    </div>
  );
}

// On phones the menus sit outside the scrolling row, so each one is told where its pill is.
function placeMenu(event) {
  const drop = event.target.closest(".fy-drop");
  const bar = event.currentTarget.parentElement;
  if (!drop) {return;}
  const box = bar.getBoundingClientRect();
  const room = box.width - Math.min(250, window.innerWidth - 16) - 8;
  const left = Math.max(8, Math.min(drop.getBoundingClientRect().left - box.left, room));
  event.currentTarget.style.setProperty("--menu-left", `${left}px`);
}

export function Transactions({
  onMenu = () => {},
  transactions: transactionsProp,
  wallets: walletsProp,
  syncedLabel = "Synced 22 Nov 2026, 08:33",
  onSync,
  syncDisabled = false,
  onSave,
  onDelete,
  onInstallment,
  addDisabled = false,
  loggedIn = false,
  onLogIn,
  categories = CATEGORIES,
  beneficiaries = NO_PEOPLE,
  initialWallet = "all",
  initialFilter = /** @type {{ category: string, person: string } | null} */ (null),
}) {
  const iconUid = useId().replaceAll(':', "");
  useHolidayYears();
  const { offset: monthOffset } = useViewMonth();
  const [logOpen, setLogOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editDraft, setEditDraft] = useState(null);
  const [detail, setDetail] = useState(null);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    function onAdd() {
      if (!loggedIn && onLogIn) {
        onLogIn();
        return;
      }
      setFormKey((key) => key + 1);
      setLogOpen(true);
    }
    window.addEventListener("freya-add-transaction", onAdd);
    return () => window.removeEventListener("freya-add-transaction", onAdd);
  }, [loggedIn, onLogIn]);
  useEffect(() => {
    function onRoot(event) {
      if (event.detail !== "transactions") {return;}
      setDetail(null);
    }
    window.addEventListener("freya-tab-root", onRoot);
    return () => window.removeEventListener("freya-tab-root", onRoot);
  }, []);
  const [query, setQuery] = useState("");
  const [walletId, setWalletId] = useState(initialWallet);
  useEffect(() => {
    setWalletId(initialWallet);
  }, [initialWallet]);
  const [categoryId, setCategoryId] = useState(initialFilter?.category || "all");
  const [subId, setSubId] = useState(null);
  const [sort, setSort] = useState(initialFilter ? "highest" : "newest");
  const [person, setPerson] = useState(initialFilter?.person || "all");
  const now = new Date();
  const startDay = monthStartDay();
  const transactions = useMemo(
    () => transactionsProp ?? sampleTransactions(now),
    [transactionsProp, now.getFullYear(), now.getMonth(), now.getDate()],
  );
  useEffect(() => {
    if (transactionsProp === undefined) {return;}
    adoptMonth(monthOffsetFor(transactionsProp, now, startDay));
  }, [transactionsProp, now.getFullYear(), now.getMonth(), startDay]);
  const wallets = walletsProp ?? WALLETS;
  const months = transactionMonthSpan(transactions, now, startDay);
  const { start: rangeStart, end: rangeEnd, asOf: today } = labeledPeriod(now, monthOffset, startDay);
  const view = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), 1);
  const monthRows = transactions.filter(
    (row) => inLabeledMonth(row.date, today, startDay) && (row.type === "INCOME" || row.type === "EXPENSE" || row.type === "TRANSFER"),
  );
  const monthCategoryNames = [...new Set(monthRows.map((row) => row.category_l1).filter(Boolean))];
  const monthWalletIds = new Set(monthRows.map((row) => row.wallet_id));
  const filterCategories = monthCategoryNames.map((l1) => {
    const rows = monthRows.filter((row) => row.category_l1 === l1);
    const type = rows.some((row) => row.type === "EXPENSE") ? "EXPENSE" : rows[0]?.type;
    return categories.find((category) => category.l1 === l1 && category.type === type) ?? { l1 };
  });
  const subNames = categoryId === "all" ? [] : subcategoryNames(monthRows, categoryId);
  const showSubs = subNames.length > 1;
  const filterWallets = wallets.filter((wallet) => monthWalletIds.has(wallet.id) || wallet.id === walletId);
  const needle = query.trim().toLowerCase();
  const canFilter = transactions.some((row) => row.wallet_id);
  // Fully cancelled receipts leave before the filters: a search that finds only one side would show it as real money.
  const settled = settledRows(transactions);
  const live = new Set(settled.filter((row) => row.type === "TRANSFER" || row.settled.spend > 0).map((row) => row.transaction_id));
  // One wallet nets only its own rows: a refund paid into another wallet did not come back to this one.
  const inWallet = !canFilter || walletId === "all"
    ? settled.filter((row) => live.has(row.transaction_id))
    : settledRows(transactions.filter((row) => live.has(row.transaction_id) && row.wallet_id === walletId));
  const inCategory = rowsInCategory(inWallet, categoryId, subId);
  const monthPeople = [...new Set(monthRows.flatMap(rowPeople))].sort();
  const byPerson = (rows) => (person === "all" ? rows : rows.filter((row) => rowPeople(row).includes(person)));
  const inPerson = byPerson(inCategory);
  const matched = needle ? inPerson.filter((row) => matches(row, needle)) : inPerson;
  const visible = listedRows(matched, walletId);

  const filtered = sort !== "newest" || categoryId !== "all" || walletId !== "all" || person !== "all";
  // No state until the first filter, so the exit animation does not play on mount.
  const wasFiltered = useRef(filtered);
  wasFiltered.current ||= filtered;

  function resetFilters() {
    setSort("newest");
    setCategoryId("all");
    setSubId(null);
    setWalletId("all");
    setPerson("all");
  }

  return (
    <main className="dash tx-screen">
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(transactionsIcon, iconUid) }} />
          Transactions
        </h1>
        <div className="dash-actions">
          <div className="dash-sync">
            <p>
              <span className="dash-dot" />
              {syncedLabel}
            </p>
            <Button variant="secondary" icon={buttonIcons.sync} onClick={onSync} disabled={syncDisabled}>Sync</Button>
          </div>
          {loggedIn ? (
            <Button className="dash-add" variant="primary" icon={buttonIcons.addOutline} disabled={addDisabled} onClick={() => { setEditDraft(null); setFormKey((key) => key + 1); setLogOpen(true); }}>Add transaction</Button>
          ) : (
            <Button className="dash-add is-login" variant="primary" onClick={onLogIn}>Sign in with Google</Button>
          )}
        </div>
      </header>
      <div className="dash-content">
        <div className="tx-filters">
          <label className="tx-search">
            <span className="tx-search-icon" dangerouslySetInnerHTML={{ __html: searchIcon }} />
            <input
              type="search"
              value={query}
              placeholder="Search transactions"
              aria-label="Search transactions"
              onChange={(event) => setQuery(event.target.value)}
            />
            {query ? (
              <button type="button" className="tx-search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
                <span dangerouslySetInnerHTML={{ __html: scopeSvg(closeIcon, "tx-clear") }} />
              </button>
            ) : null}
          </label>
          <div className="tx-filter-row" onClickCapture={placeMenu}>
            <Button
              className="tx-reset"
              data-state={filtered ? "open" : wasFiltered.current ? "closed" : undefined}
              iconOnly
              icon={buttonIcons.close}
              aria-label="Reset filters"
              onClick={resetFilters}
            />
            <SortDropdown value={sort} onChange={setSort} />
            <CategoryDropdown
              categories={filterCategories}
              value={subId || categoryId}
              parent={showSubs ? categoryId : null}
              subs={showSubs ? subNames : []}
              onChange={(next) => {
                if (next === "all") {
                  setCategoryId("all");
                  setSubId(null);
                  setSort("newest");
                  return;
                }
                if (next === categoryId) {
                  setSubId(null);
                  setSort("highest");
                  return;
                }
                if (showSubs && subNames.includes(next)) {
                  setSubId(next);
                  setSort("highest");
                  return;
                }
                setCategoryId(next);
                setSubId(null);
                setSort("highest");
              }}
            />
            <WalletDropdown className="tx-filter" wallets={filterWallets} value={walletId} onChange={setWalletId} emptyLabel="Accounts" />
            {monthPeople.length || person !== "all" ? (
              <BeneficiaryDropdown names={person === "all" || monthPeople.includes(person) ? monthPeople : [person, ...monthPeople]} value={person} onChange={setPerson} />
            ) : null}
          </div>
        </div>
        <div className="tx-mainscroll">
        <div className="dash-period">
          <div className="dash-period-main">
            <span className="dash-prev">
              <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" disabled={monthOffset <= months.min} onClick={() => stepMonth(-1, months.min, months.max)} />
            </span>
            <MonthPicker view={view} offset={monthOffset} min={months.min} max={months.max} range={formatRange(rangeStart, rangeEnd)} />
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" disabled={monthOffset >= months.max} onClick={() => stepMonth(1, months.min, months.max)} />
          </div>
          <WalletDropdown className="dash-wallets-period" wallets={wallets} value={walletId} onChange={setWalletId} />
        </div>
        <SpendingCardLandscape
          transactions={byPerson(inWallet)}
          incomeBase={walletId === "all" ? null : byPerson(settled)}
          shareLimit={cardLimitOf(wallets.find((wallet) => wallet.id === walletId))}
          categories={categories}
          wallets={wallets}
          today={today}
          startDay={startDay}
          transferIn={walletId !== "all"}
          selected={categoryId}
          selectedSub={subId}
          onOpen={setDetail}
          onSelect={(name, subcategory) => {
            if (subcategory) {
              setSubId((current) => (current === name ? null : name));
              setSort("highest");
              return;
            }
            const next = categoryId === name ? "all" : name;
            setCategoryId(next);
            setSubId(null);
            setSort(next === "all" ? "newest" : "highest");
          }}
        />
        <TransactionListCard transactions={visible} categories={categories} wallets={wallets} today={today} startDay={startDay} grouped sort={sort} sortLabel={SORTS.find(([id]) => id === sort)?.[1]} onOpen={setDetail} />
        </div>
      </div>
      <AddTransactionCardV2 key={formKey} open={logOpen} wallets={wallets} categories={categories} beneficiaries={beneficiaries} heading={editDraft ? "Edit transaction" : "Add transaction"} initial={editDraft} onClose={() => { setLogOpen(false); setEditDraft(null); }} onSave={(draft) => onSave?.(draft)} />
      <TransactionDetails
        row={detail}
        lines={linesFor(detail, transactions)}
        transactions={transactions}
        categories={categories}
        wallets={wallets}
        onClose={() => setDetail(null)}
        onDelete={async () => {
          if (!detail?.transaction_id || !onDelete) {return;}
          await onDelete(detail.transaction_id);
          setDetail(null);
          setToast("Deleted !");
        }}
        onEdit={() => {
          setEditDraft(draftFromRow(detail, beneficiaries, linesFor(detail, transactions)));
          setDetail(null);
          setLogOpen(true);
        }}
        onInstallment={onInstallment ? async (row, months, ids, purchase) => {
          await onInstallment(row, months, ids, purchase);
          setToast(ids ? "Updated !" : "Converted !");
        } : undefined}
      />
      {toast ? <ActionToast onDone={() => setToast(null)}>{toast}</ActionToast> : null}
    </main>
  );
}

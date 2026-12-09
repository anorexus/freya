import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CATEGORIES } from "../../../src/data/categories.ts";
import checkMark from "../assets/checkmark-stroke.svg";
import bcaMark from "../assets/wallets/bca.svg";
import cashMark from "../assets/wallets/cash.svg";
import gopayMark from "../assets/wallets/gopay.png";
import { scopeSvg } from "../assets/iconography/index.js";
import { categoryMark } from "./TransactionListCard.jsx";
import { accountMarkSvg } from "./accountMark.js";
import { Button, buttonIcons } from "./Button.jsx";
import { DatePickerCard } from "./DatePickerCard.jsx";
import "./AddTransactionCardV2.css";

const TYPES = [
  { id: "EXPENSE", label: "Expense", icon: buttonIcons.expense },
  { id: "INCOME", label: "Income", icon: buttonIcons.income },
  { id: "TRANSFER", label: "Transfer", icon: buttonIcons.transfer },
];

const PEOPLE = [
  { id: "mamoy", name: "Mamoy" },
  { id: "adi", name: "Adi" },
  { id: "rina", name: "Rina" },
];

function Glyph({ svg, className = "at2-glyph" }) {
  const uid = useId().replaceAll(':', "");
  return <span className={className} dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
}

function todayIso() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function nowTime() {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function dateWithTime(iso, time) {
  const date = dateFromIso(iso);
  const match = /^(\d{2}):(\d{2})$/.exec(time ?? "");
  if (match) {date.setHours(Number(match[1]), Number(match[2]), 0, 0);}
  else {
    const now = new Date();
    date.setHours(now.getHours(), now.getMinutes(), 0, 0);
  }
  return date;
}

function dateFromIso(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isoFromDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatDate(iso) {
  const date = new Date(`${iso}T00:00:00`);
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatAmount(digits) {
  if (!digits) {return "Rp";}
  return `Rp${Number(digits).toLocaleString("en-US")}`;
}

function WalletMark({ id, icon, color }) {
  const uid = useId().replaceAll(':', "");
  const style = { "--wallet": color || "#9E9E9E" };
  const svg = accountMarkSvg(icon, id, uid);
  if (svg) {return <span className="at2-mark is-sheet" style={style} dangerouslySetInnerHTML={{ __html: svg }} />;}
  if (id === "bca") {
    return (
      <span className="at2-mark is-bca" style={style}>
        <img src={bcaMark} alt="" />
      </span>
    );
  }
  if (id === "gopay") {
    return (
      <span className="at2-mark is-gopay" style={style}>
        <img src={gopayMark} alt="" />
      </span>
    );
  }
  return (
    <span className="at2-mark is-cash" style={style}>
      <img src={cashMark} alt="" />
    </span>
  );
}

function Radio({ state = "unselected" }) {
  return (
    <span className={`at2-radio is-${state}`} aria-hidden="true">
      {state === "selected" ? <span className="at2-radio-fill" /> : null}
      {state === "partial" ? <span className="at2-radio-partial" /> : null}
    </span>
  );
}

function Checkbox({ checked = false }) {
  return (
    <span className={`at2-check${checked ? " is-on" : ""}`} aria-hidden="true">
      {checked ? (
        <span className="at2-check-fill">
          <img className="at2-check-mark" src={checkMark} alt="" />
        </span>
      ) : null}
    </span>
  );
}

function CategorySwatch({ category, large = false, ghost = false }) {
  const uid = useId().replaceAll(":", "");
  const color = category?.color ?? "#9E9E9E";
  return (
    <span
      className={`at2-swatch${large ? " is-lg" : ""}${ghost ? " is-ghost" : ""}`}
      style={{ "--swatch": color }}
      dangerouslySetInnerHTML={ghost ? undefined : { __html: categoryMark(category?.icon, category?.l1, color, uid) }}
    />
  );
}

function PersonMark({ empty = false }) {
  return (
    <span className={`at2-person${empty ? " is-empty" : ""}`} aria-hidden="true">
      <Glyph svg={buttonIcons.user} className="at2-person-icon" />
    </span>
  );
}

function categoryForType(categories, type) {
  if (type === "TRANSFER") {
    return categories.find((category) => category.type === "TRANSFER")?.l1 ?? "Internal Transfer";
  }
  const kind = type === "INCOME" ? "INCOME" : "EXPENSE";
  return categories.find((category) => category.type === kind)?.l1 ?? "";
}

function freshDraft(wallets, categories = CATEGORIES) {
  const first = categories.find((category) => category.type === "EXPENSE");
  return {
    type: "EXPENSE",
    amount: "",
    name: "",
    categoryL1: first?.l1 ?? "",
    categoryL2: "",
    account: wallets[0]?.id ?? "bca",
    toAccount: wallets[1]?.id ?? wallets[0]?.id ?? "",
    date: todayIso(),
    time: nowTime(),
    notes: "",
    people: [],
  };
}

export function AddTransactionCardV2({ open, wallets = [], onClose, onSave, categories = CATEGORIES, beneficiaries = PEOPLE, heading = "Add transaction", initial = null }) {
  const titleId = useId();
  const dialog = typeof open === "boolean";
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const walletsRef = useRef(wallets);
  const categoriesRef = useRef(categories);
  walletsRef.current = wallets;
  categoriesRef.current = categories;
  const [page, setPage] = useState("form");
  const [dateOpen, setDateOpen] = useState(false);
  const [dateSpot, setDateSpot] = useState({ top: 0, left: 0 });
  const dateRef = useRef(null);
  const datePopRef = useRef(null);
  const amountRef = useRef(null);
  const dateOpenRef = useRef(false);
  dateOpenRef.current = dateOpen;
  const [accountTarget, setAccountTarget] = useState("from");
  const [query, setQuery] = useState("");
  const [openGroups, setOpenGroups] = useState(() => new Set());
  const [draft, setDraft] = useState(() => freshDraft(wallets));
  const initialRef = useRef(initial);
  initialRef.current = initial;

  useEffect(() => {
    if (!dialog || !open) {return undefined;}
    setPage("form");
    setDateOpen(false);
    setQuery("");
    setDraft(initialRef.current ?? freshDraft(walletsRef.current, categoriesRef.current));
    function onKey(event) {
      if (event.key !== "Escape") {return;}
      if (dateOpenRef.current) {
        setDateOpen(false);
        return;
      }
      onCloseRef.current?.();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [dialog, open]);

  useLayoutEffect(() => {
    if (!dateOpen) {return undefined;}
    function place() {
      const row = dateRef.current?.getBoundingClientRect();
      const pop = datePopRef.current?.getBoundingClientRect();
      if (!row) {return;}
      const width = pop?.width || 328;
      const height = pop?.height || 420;
      const gap = 8;
      let top = row.bottom + gap;
      if (top + height > window.innerHeight - gap) {top = Math.max(gap, row.top - height - gap);}
      let left = row.right - width;
      left = Math.max(gap, Math.min(left, window.innerWidth - width - gap));
      setDateSpot((current) => (current.top === top && current.left === left ? current : { top, left }));
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [dateOpen]);

  useEffect(() => {
    if (!dateOpen) {return undefined;}
    function onPointer(event) {
      if (dateRef.current?.contains(event.target) || datePopRef.current?.contains(event.target)) {return;}
      setDateOpen(false);
    }
    function onKey(event) {
      if (event.key === "Escape") {setDateOpen(false);}
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [dateOpen]);

  const expenseCategories = useMemo(
    () => categories.filter((category) => category.type === (draft.type === "INCOME" ? "INCOME" : "EXPENSE")),
    [categories, draft.type],
  );

  function patch(next) {
    setDraft((current) => ({ ...current, ...next }));
  }

  function openPicker(nextPage, target) {
    setQuery("");
    if (target) {setAccountTarget(target);}
    setPage(nextPage);
  }

  function back() {
    setQuery("");
    setPage("form");
  }

  const account = wallets.find((wallet) => wallet.id === draft.account) ?? wallets[0];
  const toAccount = wallets.find((wallet) => wallet.id === draft.toAccount);
  const category = expenseCategories.find((item) => item.l1 === draft.categoryL1) ?? expenseCategories[0];
  const categoryLabel = draft.categoryL2 || category?.l1 || "Uncategorized";
  const people = beneficiaries.filter((person) => draft.people.includes(person.id));
  const filteredPeople = beneficiaries.filter((person) => person.name.toLowerCase().includes(query.trim().toLowerCase()));
  const filteredWallets = wallets.filter((wallet) => wallet.name.toLowerCase().includes(query.trim().toLowerCase()));
  const filteredCategories = expenseCategories.filter((item) => {
    const needle = query.trim().toLowerCase();
    if (!needle) {return true;}
    return item.l1.toLowerCase().includes(needle) || item.l2.some((child) => child.toLowerCase().includes(needle));
  });

  const titles = {
    form: heading,
    category: "Select category",
    account: "Select accounts",
    beneficiary: "Select beneficiaries",
    receipt: "Receipt details",
  };

  function submit(event) {
    event.preventDefault();
    const picked = beneficiaries.filter((person) => draft.people.includes(person.id)).map((person) => person.name);
    const transfer = draft.type === "TRANSFER";
    onSave?.({
      ...draft,
      categoryL1: transfer ? categoryForType(categories, "TRANSFER") : draft.categoryL1,
      categoryL2: transfer ? "" : draft.categoryL2,
      fromName: account?.name ?? "",
      toName: toAccount?.name ?? "",
      people: picked,
    });
    if (dialog) {onClose?.();}
  }

  if (dialog && !open) {return null;}

  const card = (
    <form
      className="at2"
      role={dialog ? "dialog" : undefined}
      aria-modal={dialog ? "true" : undefined}
      aria-labelledby={titleId}
      onSubmit={submit}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <header className="at2-nav">
        {page === "form" ? (
          <h2 id={titleId}>{titles.form}</h2>
        ) : (
          <Button variant="secondary" iconOnly className="at2-icon at2-back" icon={buttonIcons.arrowLeft} aria-label="Back" onClick={back} />
        )}
        {page !== "form" ? <h2 id={titleId}>{titles[page]}</h2> : null}
        {page === "form" ? (
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={onClose} />
        ) : page === "receipt" ? (
          <span className="at2-nav-gap" />
        ) : (
          <Button
            variant="secondary"
            className="at2-add"
            icon={buttonIcons.addOutline}
            aria-label={page === "category" ? "Add category" : page === "account" ? "Add account" : "Add beneficiaries"}
            onClick={back}
          >
            <span className="at2-add-label">
              {page === "category" ? "Add category" : page === "account" ? "Add account" : "Add beneficiaries"}
            </span>
          </Button>
        )}
      </header>

      <div className="at2-shell">
        {page === "form" ? (
          <>
            <div className="at2-types" role="tablist" aria-label="Transaction type">
              {TYPES.map((type) => (
                <Button
                  key={type.id}
                  variant="secondary"
                  role="tab"
                  icon={type.icon}
                  aria-selected={draft.type === type.id}
                  className={draft.type === type.id ? "at2-type is-on" : "at2-type"}
                  onClick={() => {
                    patch({
                      type: type.id,
                      categoryL1: categoryForType(categories, type.id),
                      categoryL2: "",
                    });
                  }}
                >
                  {type.label}
                </Button>
              ))}
            </div>

            <div className="at2-amount">
              <span>Transaction amount</span>
              <label className={draft.amount ? "is-filled" : ""}>
                <span className="at2-amount-fit">
                  <span aria-hidden="true">{formatAmount(draft.amount)}</span>
                  <input
                    ref={amountRef}
                    inputMode="numeric"
                    aria-label="Transaction amount"
                    value={formatAmount(draft.amount)}
                    onChange={(event) => patch({ amount: event.target.value.replaceAll(/\D/g, "").replace(/^0+/, "") })}
                    onMouseDown={(event) => {
                      if (draft.amount) {return;}
                      event.preventDefault();
                      const input = event.currentTarget;
                      input.focus();
                      const end = input.value.length;
                      input.setSelectionRange(end, end);
                    }}
                    onFocus={(event) => {
                      if (draft.amount) {return;}
                      const input = event.currentTarget;
                      const end = input.value.length;
                      requestAnimationFrame(() => input.setSelectionRange(end, end));
                    }}
                  />
                </span>
                {draft.amount ? null : <span aria-hidden="true">0</span>}
              </label>
            </div>

            <div className="at2-well">
              {draft.type === "TRANSFER" ? null : (
                <>
                  <label className="at2-title-row">
                    <input
                      aria-label="Transaction name"
                      placeholder="Transaction name"
                      value={draft.name}
                      onChange={(event) => patch({ name: event.target.value })}
                    />
                  </label>
                  <div className="at2-rule" />
                </>
              )}

              {draft.type === "EXPENSE" ? (
                <>
                  <button type="button" className="at2-row" onClick={() => openPicker("category")}>
                    <span>Category</span>
                    <span className="at2-value">
                      <CategorySwatch category={category} />
                      {categoryLabel}
                      <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                    </span>
                  </button>
                  <div className="at2-rule" />
                </>
              ) : null}

              {draft.type === "TRANSFER" ? (
                <>
                  <button type="button" className="at2-row" onClick={() => openPicker("account", "from")}>
                    <span>From</span>
                    <span className="at2-value">
                      {account ? <WalletMark id={account.id} icon={account.icon} color={account.color} /> : null}
                      {account?.name}
                      <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                    </span>
                  </button>
                  <div className="at2-rule" />
                  <button type="button" className="at2-row" onClick={() => openPicker("account", "to")}>
                    <span>To</span>
                    <span className="at2-value">
                      {toAccount ? <WalletMark id={toAccount.id} icon={toAccount.icon} color={toAccount.color} /> : null}
                      {toAccount?.name}
                      <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                    </span>
                  </button>
                  <div className="at2-rule" />
                </>
              ) : (
                <>
                  {draft.type === "INCOME" ? (
                    <>
                      <button type="button" className="at2-row" onClick={() => openPicker("category")}>
                        <span>Category</span>
                        <span className="at2-value">
                          <CategorySwatch category={category} />
                          {categoryLabel}
                          <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                        </span>
                      </button>
                      <div className="at2-rule" />
                    </>
                  ) : null}
                  <button type="button" className="at2-row" onClick={() => openPicker("account", "from")}>
                    <span>Account</span>
                    <span className="at2-value">
                      {account ? <WalletMark id={account.id} icon={account.icon} color={account.color} /> : null}
                      {account?.name}
                      <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                    </span>
                  </button>
                  <div className="at2-rule" />
                </>
              )}

              <div className="at2-date" ref={dateRef}>
                <button
                  type="button"
                  className="at2-row"
                  aria-expanded={dateOpen}
                  aria-haspopup="dialog"
                  onClick={() => setDateOpen((current) => !current)}
                >
                  <span>Date</span>
                  <span className="at2-value">
                    <Glyph svg={buttonIcons.calendar} className="at2-chevron" />
                    {draft.time ? `${formatDate(draft.date)} ${draft.time}` : formatDate(draft.date)}
                    <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                  </span>
                </button>
                {dateOpen
                  ? createPortal(
                      <div className="at2-date-pop" ref={datePopRef} style={{ top: dateSpot.top, left: dateSpot.left }}>
                        <DatePickerCard
                          defaultValue={dateWithTime(draft.date, draft.time)}
                          onCancel={() => setDateOpen(false)}
                          onApply={(date) => {
                            const hours = String(date.getHours()).padStart(2, "0");
                            const minutes = String(date.getMinutes()).padStart(2, "0");
                            patch({ date: isoFromDate(date), time: `${hours}:${minutes}` });
                            setDateOpen(false);
                          }}
                        />
                      </div>,
                      document.body,
                    )
                  : null}
              </div>
              <div className="at2-rule" />

              <label className="at2-notes">
                <span>Notes*</span>
                <textarea
                  placeholder="Put note here"
                  value={draft.notes}
                  onChange={(event) => patch({ notes: event.target.value })}
                />
              </label>

              {draft.type === "EXPENSE" ? (
                <>
                  <div className="at2-rule" />
                  <button type="button" className="at2-row" onClick={() => openPicker("beneficiary")}>
                    <span>Beneficiary*</span>
                    <span className={`at2-value${people.length ? "" : " is-empty"}`}>
                      <span className="at2-people">
                        {(people.length ? people.slice(0, 2) : [{ id: "none" }]).map((person) => (
                          <PersonMark key={person.id} empty={!people.length} />
                        ))}
                      </span>
                      {people.length === 0 ? "None" : people.length === 1 ? people[0].name : `${people.length} people`}
                      <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                    </span>
                  </button>
                  <div className="at2-rule" />
                  <button type="button" className="at2-row" onClick={() => openPicker("receipt")}>
                    <span>Receipt details*</span>
                    <span className="at2-value is-empty">
                      None
                      <Glyph svg={buttonIcons.arrowRight} className="at2-chevron" />
                    </span>
                  </button>
                </>
              ) : null}
            </div>

            <div className="at2-footer">
              <Button variant="primary" icon={buttonIcons.add} className="at2-save" type="submit">
                {heading === "Edit transaction" ? "Save" : "Add transaction"}
              </Button>
            </div>
          </>
        ) : null}

        {page !== "form" && page !== "receipt" ? (
          <label className="at2-search">
            <Glyph svg={buttonIcons.searchBasic} />
            <input
              type="search"
              placeholder="Search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query ? (
              <button type="button" className="at2-search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
                <Glyph svg={buttonIcons.closeBasic} />
              </button>
            ) : null}
          </label>
        ) : null}

        {page === "category" ? (
          <div className="at2-list">
            {filteredCategories.map((item, index) => {
              const open = openGroups.has(item.l1);
              const childSelected = draft.categoryL1 === item.l1 && item.l2.includes(draft.categoryL2);
              const parentSelected = draft.categoryL1 === item.l1 && !draft.categoryL2;
              const parentState = parentSelected ? "selected" : childSelected ? "partial" : "unselected";
              return (
                <div key={item.l1}>
                  {index > 0 ? <div className="at2-rule" /> : null}
                  <div className="at2-pick is-split">
                    <button
                      type="button"
                      className="at2-pick-name"
                      aria-expanded={item.l2.length ? open : undefined}
                      onClick={() => {
                        if (!item.l2.length) {return;}
                        setOpenGroups((current) => {
                          const next = new Set(current);
                          if (next.has(item.l1)) {next.delete(item.l1);}
                          else {next.add(item.l1);}
                          return next;
                        });
                      }}
                    >
                      <CategorySwatch category={item} large />
                      <span className="at2-pick-label">
                        {item.l1}
                        {item.l2.length ? <Glyph svg={open ? buttonIcons.arrowDown : buttonIcons.arrowRight} className="at2-chevron" /> : null}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="at2-pick-radio"
                      aria-label={`Select ${item.l1}`}
                      onClick={() => {
                        patch({ categoryL1: item.l1, categoryL2: "" });
                        back();
                      }}
                    >
                      <Radio state={parentState} />
                    </button>
                  </div>
                  {open
                    ? item.l2
                        .filter((child) => !query.trim() || child.toLowerCase().includes(query.trim().toLowerCase()) || item.l1.toLowerCase().includes(query.trim().toLowerCase()))
                        .map((child) => (
                          <button
                            key={child}
                            type="button"
                            className="at2-pick is-child"
                            onClick={() => {
                              patch({ categoryL1: item.l1, categoryL2: child });
                              back();
                            }}
                          >
                            <CategorySwatch category={item} large ghost />
                            <span className="at2-pick-name">{child}</span>
                            <Radio state={draft.categoryL1 === item.l1 && draft.categoryL2 === child ? "selected" : "unselected"} />
                          </button>
                        ))
                    : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {page === "account" ? (
          <div className="at2-list">
            {filteredWallets.map((wallet, index) => {
              const selected = (accountTarget === "to" ? draft.toAccount : draft.account) === wallet.id;
              return (
                <div key={wallet.id}>
                  {index > 0 ? <div className="at2-rule" /> : null}
                  <button
                    type="button"
                    className="at2-pick"
                    onClick={() => {
                      patch(accountTarget === "to" ? { toAccount: wallet.id } : { account: wallet.id });
                      back();
                    }}
                  >
                    <WalletMark id={wallet.id} icon={wallet.icon} color={wallet.color} />
                    <span className="at2-pick-name">{wallet.name}</span>
                    <Radio state={selected ? "selected" : "unselected"} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}

        {page === "beneficiary" ? (
          <div className="at2-list">
            {filteredPeople.map((person, index) => {
              const selected = draft.people.includes(person.id);
              return (
                <div key={person.id}>
                  {index > 0 ? <div className="at2-rule" /> : null}
                  <button
                    type="button"
                    className="at2-pick"
                    aria-pressed={selected}
                    onClick={() => {
                      patch({
                        people: selected
                          ? draft.people.filter((id) => id !== person.id)
                          : [...draft.people, person.id],
                      });
                    }}
                  >
                    <PersonMark />
                    <span className="at2-pick-name">{person.name}</span>
                    <Checkbox checked={selected} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}

        {page === "beneficiary" ? (
          <div className="at2-footer">
            <Button variant="primary" className="at2-save" type="button" onClick={back}>
              Done
            </Button>
          </div>
        ) : null}

        {page === "receipt" ? (
          <div className="at2-list">
            <p className="at2-soon">Receipt details come in the next pass.</p>
          </div>
        ) : null}
      </div>
    </form>
  );

  if (!dialog) {return card;}

  return (
    <div className="at2-overlay" onMouseDown={onClose}>
      {card}
    </div>
  );
}

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { draftFromPlan, planIssue, recordFromDraft } from "../../../src/data/plans.ts";
import { monthKey, shiftMonth } from "../../../src/data/budgets.ts";
import { monthStartDay } from "../../../src/data/localLedger.ts";
import { scopeSvg, billerNetflix, billerGrokBuild, billerMyRepublic, billerApple, billerYoutube, billerClaude, billerPln, billerGoogle, billerGrab } from "../assets/iconography/index.js";
import { DistortionWave } from "distortion-waves";
import { Button, ProcessingButton, buttonIcons } from "./Button.jsx";
import { turnPage } from "./TransactionDetails.jsx";
import { DatePickerCard } from "./DatePickerCard.jsx";
import { categoryMark } from "./TransactionListCard.jsx";
import "./Odometer.css";
import "./AddTransactionCardV2.css";
import "./PlanComposer.css";

const KINDS = [
  { id: "once", label: "One time" },
  { id: "recurring", label: "Recurring" },
  { id: "budget", label: "Budget" },
  { id: "allowance", label: "Allowance" },
];
const FREQUENCIES = [
  { id: "daily", name: "Daily" },
  { id: "weekly", name: "Weekly" },
  { id: "monthly", name: "Monthly" },
  { id: "annually", name: "Annually" },
];
export const BILLERS = [
  { id: "Netflix", name: "Netflix", svg: billerNetflix },
  { id: "Grok Build", name: "Grok Build", svg: billerGrokBuild },
  { id: "MyRepublic", name: "MyRepublic", svg: billerMyRepublic },
  { id: "Apple", name: "Apple", svg: billerApple },
  { id: "YouTube", name: "YouTube", svg: billerYoutube },
  { id: "Claude", name: "Claude", svg: billerClaude },
  { id: "PLN", name: "PLN", svg: billerPln },
  { id: "Google", name: "Google", svg: billerGoogle },
  { id: "Grab", name: "Grab", svg: billerGrab },
];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PEOPLE = [];

const OWNERS = [
  { id: "budget", name: "Budget" },
  { id: "allowance", name: "Allowance" },
];

export function planFields(kind, frequency, owner = "budget") {
  const timed = kind !== "once";
  const loose = kind === "once" || kind === "recurring";
  const allowance = kind === "allowance" || (loose && owner === "allowance");
  return {
    name: loose,
    owner: loose,
    // An allowance-paid plan keeps a category for reference only; no budget counts it.
    category: kind !== "allowance",
    beneficiary: allowance,
    frequency: timed,
    weekday: kind === "recurring" && frequency === "weekly",
    date: kind === "once" || (kind === "recurring" && (frequency === "monthly" || frequency === "annually")),
  };
}

const onceFields = planFields("once", "weekly");
const weeklyFields = planFields("recurring", "weekly");
const dailyBudget = planFields("budget", "daily");
if (!onceFields.name || !onceFields.date || !onceFields.category || onceFields.frequency) {
  throw new Error("one-time plans keep a name, a date and a category");
}
if (!weeklyFields.weekday || weeklyFields.date || !weeklyFields.name || !weeklyFields.category) {
  throw new Error("weekly plans keep a weekday and a category and hide the date");
}
if (!dailyBudget.category || dailyBudget.name || dailyBudget.date || dailyBudget.weekday) {
  throw new Error("daily budgets keep a category and hide the date");
}
const allowanceOnce = planFields("once", "daily", "allowance");
if (!allowanceOnce.owner || !allowanceOnce.beneficiary || !allowanceOnce.category || planFields("allowance", "monthly").category) {
  throw new Error("one-time plans paid from an allowance keep the category and add a beneficiary");
}

function todayIso() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function isoFromDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function dateFromIso(iso) {
  const [year, month, day] = String(iso || "").split("-").map(Number);
  return Number.isFinite(year) ? new Date(year, month - 1, day) : new Date();
}

function formatDate(iso) {
  return dateFromIso(iso).toLocaleDateString("en-GB", {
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

function freshDraft(categories) {
  const date = todayIso();
  const first = categories.find((item) => item.type === "EXPENSE");
  return {
    kind: "once",
    owner: "budget",
    amount: "",
    name: "",
    biller: "",
    categoryL1: first?.l1 || "",
    categoryL2: "",
    personId: "",
    frequency: "daily",
    weekday: WEEKDAYS[dateFromIso(date).getDay()],
    date,
  };
}

if (freshDraft(CATEGORIES).categoryL1 !== "Bills & Utilities") {
  throw new Error("a new plan starts on the first expense category");
}

function monthName(key) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

function phonePicker() {
  return window.matchMedia("(width < 1024px)").matches;
}

function Glyph({ svg, className = "at2-glyph" }) {
  const uid = useId().replaceAll(":", "");
  return <span className={className} dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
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

function billerMark(biller, large = false) {
  return biller?.svg ? <Glyph svg={biller.svg} className={large ? "plan-biller is-lg" : "plan-biller"} /> : <PersonMark empty large={large} />;
}

function PersonMark({ empty = false, large = false }) {
  return (
    <span className={`at2-person${empty ? " is-empty" : ""}${large ? " is-lg" : ""}`} aria-hidden="true">
      <Glyph svg={buttonIcons.user} className="at2-person-icon" />
    </span>
  );
}

function Radio({ state = "unselected" }) {
  return (
    <span className={`at2-radio is-${state}`} aria-hidden="true">
      {state === "selected" ? <span className="at2-radio-fill" /> : null}
    </span>
  );
}

function categoryPair(choice) {
  return choice.l2 ? `${choice.l1} > ${choice.l2}` : choice.l1;
}

export function planFromDraft(draft, categories = CATEGORIES, beneficiaries = PEOPLE) {
  const fields = planFields(draft.kind, draft.frequency, draft.owner);
  const category = categories.find((item) => item.l1 === draft.categoryL1);
  const person = beneficiaries.find((item) => item.id === draft.personId);
  const kind = KINDS.find((item) => item.id === draft.kind)?.label ?? "One time";
  const name = draft.kind === "budget"
    ? (draft.categoryL2 || draft.categoryL1 || "Uncategorized")
    : fields.beneficiary
      ? (person?.name || "Allowance")
      : (draft.name.trim() || kind);
  let when = formatDate(draft.date).replace(/ \d{4}$/, "");
  if (fields.frequency && !fields.date) {when = FREQUENCIES.find((item) => item.id === draft.frequency)?.name ?? "Monthly";}
  if (fields.weekday) {when = `Every ${draft.weekday}`;}
  return {
    id: `plan-${Date.now()}`,
    name,
    when,
    kind,
    amount: Number(draft.amount) || 0,
    category: draft.categoryL1 || category?.l1 || "Shopping",
  };
}

const savedPlan = planFromDraft({
  kind: "once",
  amount: "50000",
  name: "Netflix",
  categoryL1: "",
  categoryL2: "",
  personId: "",
  frequency: "daily",
  weekday: "Thursday",
  date: "2026-11-26",
});
if (savedPlan.name !== "Netflix" || savedPlan.amount !== 50000 || savedPlan.kind !== "One time") {
  throw new Error("a saved one-time plan keeps the name and amount");
}

export function PlanComposer({
  open,
  onClose,
  onSave,
  initial = null,
  categories = CATEGORIES,
  beneficiaries = PEOPLE,
  month,
}) {
  const fromDefault = month || monthKey(new Date(), monthStartDay());
  // A year back and one month ahead of the month being viewed.
  const fromOptions = Array.from({ length: 14 }, (_, index) => {
    const id = shiftMonth(fromDefault, 1 - index);
    return { id, name: monthName(id) };
  });
  const titleId = useId();
  const dialog = typeof open === "boolean";
  const [present, setPresent] = useState(() => Boolean(open));
  if (dialog && open && !present) {setPresent(true);}
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [page, setPage] = useState("form");
  const [draft, setDraft] = useState(() => (initial ? draftFromPlan(initial) : freshDraft(categories)));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [openGroups, setOpenGroups] = useState(() => new Set());
  const [comboId, setComboId] = useState(null);
  const [comboText, setComboText] = useState("");
  const [comboIndex, setComboIndex] = useState(0);
  const [dateOpen, setDateOpen] = useState(false);
  const [dateFocus, setDateFocus] = useState(0);
  const [dateSpot, setDateSpot] = useState({ top: 0, left: 0 });
  const typesRef = useRef(null);
  const [typePill, setTypePill] = useState(null);
  const dateRef = useRef(null);
  const datePopRef = useRef(null);
  const saveRef = useRef(null);
  const wellRef = useRef(null);
  const searchRef = useRef(null);
  const expenseCategories = categories.filter((category) => category.type === "EXPENSE");
  const fields = planFields(draft.kind, draft.frequency, draft.owner);
  const category = expenseCategories.find((item) => item.l1 === draft.categoryL1);
  const person = beneficiaries.find((item) => item.id === draft.personId);
  const categoryLabel = draft.categoryL1 ? categoryPair({ l1: draft.categoryL1, l2: draft.categoryL2 }) : "Uncategorized";
  const frequencyLabel = FREQUENCIES.find((item) => item.id === draft.frequency)?.name ?? "Daily";

  useLayoutEffect(() => {
    const root = typesRef.current;
    const on = root?.querySelector(".at2-type.is-on");
    if (!root || !on) {return;}
    const next = { x: on.offsetLeft, width: on.offsetWidth };
    setTypePill((current) => (current && current.x === next.x && current.width === next.width ? current : next));
  });

  useEffect(() => {
    if (!dialog || open || !present) {return undefined;}
    const timer = window.setTimeout(() => setPresent(false), 300);
    return () => window.clearTimeout(timer);
  }, [dialog, open, present]);

  useEffect(() => {
    if (!dialog || !present) {return undefined;}
    setPage("form");
    setDateOpen(false);
    setQuery("");
    setComboId(null);
    setDraft(initial ? draftFromPlan(initial) : freshDraft(categories));
    setError("");
    setSaving(false);
    function onKey(event) {
      if (event.key !== "Escape") {return;}
      if (dateOpen) {setDateOpen(false); return;}
      if (page !== "form") {turnPage("back", () => { setPage("form"); setQuery(""); }); return;}
      onCloseRef.current?.();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [dialog, present]);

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
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [dateOpen]);

  function patch(next) {
    setError("");
    setDraft((current) => ({ ...current, ...next }));
  }

  function chooseKind(id) {
    if (id === draft.kind) {return;}
    setComboId(null);
    setDateOpen(false);
    patch({ kind: id });
  }

  function openPage(next, asPage = phonePicker()) {
    setQuery("");
    setComboId(null);
    setDateOpen(false);
    if (asPage) {
      turnPage("forward", () => setPage(next));
      return;
    }
    setComboId(next);
  }

  function leavePicker() {
    turnPage("back", () => { setQuery(""); setPage("form"); });
  }

  async function submit(event) {
    event.preventDefault();
    if (page !== "form" || saving) {return;}
    const issue = planIssue(draft);
    if (issue) {
      setError(issue);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const next = recordFromDraft({ ...draft, fromMonth: draft.fromMonth || fromDefault }, beneficiaries);
      if (initial) {
        next.paidMonth = initial.paidMonth;
        next.transactionId = initial.transactionId;
        next.rowNumber = initial.rowNumber;
        next.planId = initial.planId;
        next.payments = initial.payments;
      }
      await onSave?.(next);
      onClose?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't save the plan. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const titles = {
    biller: "Choose biller",
    owner: "Paid from",
    form: "New plan",
    category: "Choose category",
    beneficiary: "Choose beneficiary",
    frequency: "Choose frequency",
    weekday: "Choose day",
    from: "Choose month",
  };

  const filteredCategories = expenseCategories.filter((item) => {
    const needle = query.trim().toLowerCase();
    if (!needle) {return true;}
    return item.l1.toLowerCase().includes(needle) || item.l2.some((child) => child.toLowerCase().includes(needle));
  });
  const filteredPeople = beneficiaries.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()));

  function selectRow({ id, label, value, empty, mark, options, onPick, selected }) {
    const open = comboId === id;
    const needle = comboText.trim().toLowerCase();
    const list = open && options ? options.filter((item) => item.name.toLowerCase().includes(needle)) : [];
    const active = list[Math.min(comboIndex, Math.max(list.length - 1, 0))];
    const closeCombo = () => {
      setComboId(null);
      setComboText("");
      setComboIndex(0);
    };
    // On desktop, typing keeps the dropdown; the arrow slides to the full list.
    const slides = ["biller", "owner", "category", "beneficiary"].includes(id);
    const toggle = () => {
      if (open && !slides) {closeCombo(); return;}
      setComboText("");
      setComboIndex(Math.max(0, (options || []).findIndex((item) => selected?.(item))));
      openPage(id, slides || phonePicker());
    };
    return (
      <div className="at2-row at2-combo">
        <span>{label}</span>
        <label className={`at2-value${empty ? " is-empty" : ""}`}>
          {mark}
          <span className="at2-fit">
            <span aria-hidden="true">{open ? comboText || value : value}</span>
            <input
              aria-label={label}
              role="combobox"
              aria-expanded={open || page === id}
              aria-autocomplete="list"
              placeholder={value}
              value={open ? comboText : value}
              onFocus={() => {
                if (phonePicker()) {return;}
                setComboId(id);
                setComboText("");
                setComboIndex(0);
              }}
              onBlur={closeCombo}
              onChange={(event) => {
                setComboId(id);
                setComboText(event.target.value);
                setComboIndex(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setComboId(id);
                  setComboIndex((index) => Math.min(list.length - 1, index + 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setComboIndex((index) => Math.max(0, index - 1));
                } else if (event.key === "Escape" && open) {
                  event.preventDefault();
                  event.stopPropagation();
                  closeCombo();
                } else if (event.key === "Enter" && open) {
                  event.preventDefault();
                  if (comboText.trim() && active) {onPick(active);}
                  closeCombo();
                }
              }}
            />
          </span>
          <button
            type="button"
            className="at2-combo-more"
            tabIndex={-1}
            aria-label={`Browse ${label}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={toggle}
          >
            <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
          </button>
        </label>
        {open && list.length ? (
          <ul className="at2-suggest" role="listbox">
            {list.map((item) => (
              <li key={item.id || item.name}>
                <button
                  type="button"
                  role="option"
                  aria-selected={item === active}
                  className={selected?.(item) || item === active ? "is-active" : ""}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onPick(item);
                    closeCombo();
                  }}
                >
                  {item.mark}
                  {item.name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

  const cta = (
    <div className="at2-footer" ref={saveRef}>
      {saving ? <ProcessingButton className="at2-save">{initial ? "Saving plan" : "Adding plan"}</ProcessingButton> : (
        <Button variant="primary" icon={buttonIcons.addOutline} className="at2-save" type="submit">{initial ? "Save" : "Add plan"}</Button>
      )}
    </div>
  );

  const card = (
    <form
      className="at2 is-plan"
      role={dialog ? "dialog" : undefined}
      aria-modal={dialog ? "true" : undefined}
      aria-labelledby={titleId}
      onSubmit={submit}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <DistortionWave
        className="at2-wave"
        revealed={false}
        source={saveRef}
        appearance="dark"
        palette="#009688"
        overlay={page === "form" ? cta : null}
      >
        <header className="at2-nav">
          <div className="at2-handle" aria-hidden="true" />
          {page === "form" ? (
            <h2 id={titleId}>{initial ? "Edit plan" : titles.form}</h2>
          ) : (
            <Button variant="secondary" iconOnly className="at2-icon at2-back" icon={buttonIcons.arrowLeft} aria-label="Back" onClick={leavePicker} />
          )}
          {page !== "form" ? <h2 id={titleId}>{titles[page]}</h2> : null}
          {page === "form" ? (
            <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={onClose} />
          ) : (
            <span className="at2-nav-gap" />
          )}
        </header>

        <div className={page === "form" ? "at2-shell is-form" : "at2-shell"}>
          {page === "form" ? (
            <>
              <div className="at2-types" role="tablist" aria-label="Plan type" ref={typesRef}>
                {typePill ? <span className="at2-type-pill" style={{ width: typePill.width, transform: `translateX(${typePill.x}px)` }} /> : null}
                {KINDS.map((kind, index) => (
                  <Button
                    key={kind.id}
                    variant="secondary"
                    role="tab"
                    tabIndex={draft.kind === kind.id ? 0 : -1}
                    aria-selected={draft.kind === kind.id}
                    className={draft.kind === kind.id ? "at2-type is-on" : "at2-type"}
                    onKeyDown={(event) => {
                      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {return;}
                      event.preventDefault();
                      const next = (index + (event.key === "ArrowRight" ? 1 : KINDS.length - 1)) % KINDS.length;
                      chooseKind(KINDS[next].id);
                      event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
                    }}
                    onClick={() => chooseKind(kind.id)}
                  >
                    {kind.label}
                  </Button>
                ))}
              </div>

              <div className="at2-amount">
                <span>Amount</span>
                <label className={draft.amount ? "is-filled" : ""}>
                  <span className="at2-amount-fit">
                    <span className="at2-amount-ghost" aria-hidden="true">{formatAmount(draft.amount)}</span>
                    <span className="at2-amount-value" aria-hidden="true">{formatAmount(draft.amount)}</span>
                    <input
                      inputMode="numeric"
                      aria-label="Amount"
                      value={formatAmount(draft.amount)}
                      onChange={(event) => patch({ amount: event.target.value.replaceAll(/\D/g, "").replace(/^0+/, "") })}
                    />
                  </span>
                  {draft.amount ? null : <span aria-hidden="true">0</span>}
                </label>
              </div>

              {error ? <p className="plan-error" role="alert">{error}</p> : null}

              <div className="at2-well" ref={wellRef}>
                {fields.name ? (
                  <label className="at2-title-row">
                    <input
                      aria-label="Transaction name"
                      placeholder="Transaction name"
                      value={draft.name}
                      onChange={(event) => patch({ name: event.target.value })}
                    />
                  </label>
                ) : null}

                {draft.kind === "recurring" ? selectRow({
                  id: "biller",
                  label: "Biller",
                  value: draft.biller || "None",
                  empty: !draft.biller,
                  mark: billerMark(BILLERS.find((item) => item.name === draft.biller)),
                  options: [{ id: "", name: "None", mark: billerMark() }, ...BILLERS.map((item) => ({ ...item, mark: billerMark(item) }))],
                  selected: (item) => (item.id || "") === (BILLERS.find((b) => b.name === draft.biller)?.id || ""),
                  onPick: (item) => patch({ biller: item.id ? item.name : "" }),
                }) : null}

                {fields.owner ? selectRow({
                  id: "owner",
                  label: "Paid from",
                  value: draft.owner === "allowance" ? "Allowance" : "Budget",
                  options: OWNERS,
                  selected: (item) => item.id === (draft.owner || "budget"),
                  onPick: (item) => patch({ owner: item.id }),
                }) : null}

                {fields.category ? selectRow({
                  id: "category",
                  label: "Category",
                  value: categoryLabel,
                  empty: !draft.categoryL1,
                  mark: <CategorySwatch category={category} />,
                  options: expenseCategories.flatMap((item) => [
                    { id: item.l1, name: item.l1, l1: item.l1, l2: "", mark: <CategorySwatch category={item} /> },
                    ...item.l2.map((child) => ({ id: `${item.l1}/${child}`, name: `${item.l1} > ${child}`, l1: item.l1, l2: child, mark: <CategorySwatch category={item} /> })),
                  ]),
                  selected: (item) => item.l1 === draft.categoryL1 && (item.l2 || "") === (draft.categoryL2 || ""),
                  onPick: (item) => patch({ categoryL1: item.l1, categoryL2: item.l2 }),
                }) : null}

                {fields.beneficiary ? selectRow({
                  id: "beneficiary",
                  label: "Beneficiary",
                  value: person?.name || "None",
                  empty: !person,
                  mark: <PersonMark empty={!person} />,
                  options: [{ id: "", name: "None", mark: <PersonMark empty /> }, ...beneficiaries.map((item) => ({ ...item, mark: <PersonMark /> }))],
                  selected: (item) => (item.id || "") === (draft.personId || ""),
                  onPick: (item) => patch({ personId: item.id || "" }),
                }) : null}

                {fields.frequency ? selectRow({
                  id: "frequency",
                  label: "Frequency",
                  value: frequencyLabel,
                  options: FREQUENCIES,
                  selected: (item) => item.id === draft.frequency,
                  onPick: (item) => patch({ frequency: item.id }),
                }) : null}

                {draft.kind === "budget" ? selectRow({
                  id: "from",
                  label: "From month",
                  value: monthName(draft.fromMonth || fromDefault),
                  options: fromOptions,
                  selected: (item) => item.id === (draft.fromMonth || fromDefault),
                  onPick: (item) => patch({ fromMonth: item.id }),
                }) : null}

                {fields.weekday ? selectRow({
                  id: "weekday",
                  label: "Every",
                  value: draft.weekday,
                  options: WEEKDAYS.map((name) => ({ id: name, name })),
                  selected: (item) => item.name === draft.weekday,
                  onPick: (item) => patch({ weekday: item.name }),
                }) : null}

                {fields.date ? (
                  <div className="at2-date at2-row at2-combo" ref={dateRef}>
                    <span>Date</span>
                    <label className="at2-value">
                      <Glyph svg={buttonIcons.calendar} className="at2-chevron" />
                      <button
                        type="button"
                        className="plan-pick"
                        aria-label="Date"
                        aria-expanded={dateOpen}
                        onClick={() => {
                          setComboId(null);
                          setDateOpen((current) => !current);
                          setDateFocus((current) => current + 1);
                        }}
                      >
                        {formatDate(draft.date)}
                      </button>
                      <button
                        type="button"
                        className="at2-combo-more"
                        tabIndex={-1}
                        aria-hidden="true"
                        onClick={() => {
                          setComboId(null);
                          setDateOpen((current) => !current);
                          setDateFocus((current) => current + 1);
                        }}
                      >
                        <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                      </button>
                    </label>
                    {dateOpen
                      ? createPortal(
                          <div className="at2-date-pop" ref={datePopRef} style={{ top: dateSpot.top, left: dateSpot.left }}>
                            <DatePickerCard
                              defaultValue={dateFromIso(draft.date)}
                              focusToken={dateFocus}
                              onCancel={() => setDateOpen(false)}
                              onApply={(date) => {
                                patch({ date: isoFromDate(date), weekday: WEEKDAYS[date.getDay()] });
                                setDateOpen(false);
                              }}
                            />
                          </div>,
                          document.body,
                        )
                      : null}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {page === "category" || page === "beneficiary" ? (
            <label className="at2-search">
              <Glyph svg={buttonIcons.searchBasic} />
              <input
                ref={searchRef}
                type="search"
                placeholder="Search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          ) : null}

          {page === "category" ? (
            <div className="at2-list">
              {filteredCategories.map((item) => {
                const open = openGroups.has(item.l1);
                const childSelected = draft.categoryL1 === item.l1 && item.l2.includes(draft.categoryL2);
                const parentSelected = draft.categoryL1 === item.l1 && !draft.categoryL2;
                return (
                  <div key={item.l1}>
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
                          leavePicker();
                        }}
                      >
                        <Radio state={parentSelected ? "selected" : childSelected ? "partial" : "unselected"} />
                      </button>
                    </div>
                    {(open || (query.trim() && item.l2.some((child) => child.toLowerCase().includes(query.trim().toLowerCase()))))
                      ? item.l2
                          .filter((child) => !query.trim() || child.toLowerCase().includes(query.trim().toLowerCase()) || item.l1.toLowerCase().includes(query.trim().toLowerCase()))
                          .map((child) => (
                            <button
                              key={child}
                              type="button"
                              className="at2-pick is-child"
                              onClick={() => {
                                patch({ categoryL1: item.l1, categoryL2: child });
                                leavePicker();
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

          {page === "beneficiary" ? (
            <div className="at2-list">
              <button
                type="button"
                className="at2-pick"
                onClick={() => {
                  patch({ personId: "" });
                  leavePicker();
                }}
              >
                <PersonMark empty large />
                <span className="at2-pick-name">None</span>
                <Radio state={!draft.personId ? "selected" : "unselected"} />
              </button>
              {filteredPeople.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="at2-pick"
                  onClick={() => {
                    patch({ personId: item.id });
                    leavePicker();
                  }}
                >
                  <PersonMark large />
                  <span className="at2-pick-name">{item.name}</span>
                  <Radio state={draft.personId === item.id ? "selected" : "unselected"} />
                </button>
              ))}
            </div>
          ) : null}

          {page === "biller" ? (
            <div className="at2-list">
              {[{ id: "", name: "None" }, ...BILLERS].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="at2-pick"
                  onClick={() => {
                    patch({ biller: item.id ? item.name : "" });
                    leavePicker();
                  }}
                >
                  {billerMark(item, true)}
                  <span className="at2-pick-name">{item.name}</span>
                  <Radio state={(BILLERS.find((b) => b.name === draft.biller)?.id || "") === item.id ? "selected" : "unselected"} />
                </button>
              ))}
            </div>
          ) : null}

          {page === "frequency" ? (
            <div className="at2-list">
              {FREQUENCIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="at2-pick"
                  onClick={() => {
                    patch({ frequency: item.id });
                    leavePicker();
                  }}
                >
                  <span className="at2-pick-name">{item.name}</span>
                  <Radio state={draft.frequency === item.id ? "selected" : "unselected"} />
                </button>
              ))}
            </div>
          ) : null}

          {page === "owner" ? (
            <div className="at2-list">
              {OWNERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="at2-pick"
                  onClick={() => {
                    patch({ owner: item.id });
                    leavePicker();
                  }}
                >
                  <span className="at2-pick-name">{item.name}</span>
                  <Radio state={(draft.owner || "budget") === item.id ? "selected" : "unselected"} />
                </button>
              ))}
            </div>
          ) : null}

          {page === "from" ? (
            <div className="at2-list">
              {fromOptions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="at2-pick"
                  onClick={() => {
                    patch({ fromMonth: item.id });
                    leavePicker();
                  }}
                >
                  <span className="at2-pick-name">{item.name}</span>
                  <Radio state={(draft.fromMonth || fromDefault) === item.id ? "selected" : "unselected"} />
                </button>
              ))}
            </div>
          ) : null}

          {page === "weekday" ? (
            <div className="at2-list">
              {WEEKDAYS.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="at2-pick"
                  onClick={() => {
                    patch({ weekday: name });
                    leavePicker();
                  }}
                >
                  <span className="at2-pick-name">{name}</span>
                  <Radio state={draft.weekday === name ? "selected" : "unselected"} />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </DistortionWave>
    </form>
  );

  if (!dialog) {return card;}
  if (!present) {return null;}

  return createPortal(
    <div className={open ? "at2-overlay" : "at2-overlay is-out"} onMouseDown={() => { if (open) {onClose?.();} }}>
      {card}
    </div>,
    document.body,
  );
}

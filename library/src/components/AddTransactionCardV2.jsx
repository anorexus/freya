import { startSheetDrag } from "../sheetDrag.js";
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
import { DistortionWave } from "distortion-waves";
import { Button, ProcessingButton, buttonIcons } from "./Button.jsx";
import { add as addMark } from "../assets/iconography/index.js";
import { transferName } from "../transfer.js";
import { TransactionDetails } from "./TransactionDetails.jsx";
import { CHARGE_CATEGORY, FEE_NAME, draftCharges, draftItems, draftService, draftTax, feeCategory, isPayslip, itemTotal, receiptLines, receiptProblem, receiptSum } from "../priceBreakdown.js";
import { DatePickerCard } from "./DatePickerCard.jsx";
import "./AddTransactionCardV2.css";

const DETAIL_PAGES = ["receipt", "item", "tax", "service"];

const TYPES = [
  { id: "EXPENSE", label: "Expense", icon: buttonIcons.expense },
  { id: "INCOME", label: "Income", icon: buttonIcons.income },
  { id: "TRANSFER", label: "Transfer", icon: buttonIcons.transfer },
];

function TypeSlot({ open, children }) {
  return (
    <div className={open ? "at2-slot is-open" : "at2-slot"} inert={!open}>
      <div className="at2-slot-in">{children}</div>
    </div>
  );
}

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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DATE_STEPS = ["day", "month", "year", "hour", "minute"];

function recentWeekday(text, now = new Date()) {
  const needle = text.trim().toLowerCase();
  if (!needle) {return null;}
  const hits = WEEKDAYS.map((name, index) => ({ name, index })).filter((item) => item.name.toLowerCase().startsWith(needle));
  if (!hits.length) {return null;}
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let best = null;
  for (const hit of hits) {
    const delta = (today.getDay() - hit.index + 7) % 7;
    const date = new Date(today);
    date.setDate(today.getDate() - delta);
    if (!best || delta < best.delta) {best = { date, name: hit.name, delta };}
  }
  return best;
}

function seedDateEdit(iso, time) {
  const date = dateFromIso(iso);
  const [hour, minute] = (time || "00:00").split(":");
  return {
    segment: "week",
    week: "",
    weekName: WEEKDAYS[date.getDay()],
    day: String(date.getDate()),
    month: MONTHS[date.getMonth()],
    year: String(date.getFullYear()),
    hour,
    minute,
    fresh: true,
    stamp: null,
  };
}

function formatDateLabel(iso, time) {
  const datePart = formatDate(iso);
  return time ? `${datePart} ${time}` : datePart;
}

function parseDateLabel(text) {
  const match = text.trim().match(/^(?:[A-Za-z]{3},?\s+)?(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (!match) {return null;}
  const day = Number(match[1]);
  const month = MONTHS.findIndex((name) => name.toLowerCase() === match[2].toLowerCase());
  const year = Number(match[3]);
  if (month < 0) {return null;}
  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {return null;}
  let time = "";
  if (match[4] != null) {
    const hours = Number(match[4]);
    const minutes = Number(match[5]);
    if (hours > 23 || minutes > 59) {return null;}
    time = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }
  return { date: isoFromDate(date), time };
}

function categoryChoices(categories, query) {
  const needle = query.trim().toLowerCase();
  const choices = [];
  for (const item of categories) {
    if (!needle || item.l1.toLowerCase().includes(needle)) {choices.push({ l1: item.l1, l2: "" });}
    for (const child of item.l2) {
      if (!needle || child.toLowerCase().includes(needle)) {choices.push({ l1: item.l1, l2: child });}
    }
  }
  return choices;
}

function categoryPair(choice) {
  return choice.l2 ? `${choice.l1} > ${choice.l2}` : choice.l1;
}

if (categoryChoices([{ l1: "Food", l2: ["Cafe"] }], "").map(categoryPair).join(",") !== "Food,Food > Cafe") {
  throw new Error("the menu lists a category and its children");
}

if (parseDateLabel("Thu, 10 Dec 2026 09:20")?.date !== "2026-12-10" || parseDateLabel("Thu, 5 Dec 2026 09:05")?.date !== "2026-12-05" || recentWeekday("wed", new Date(2026, 11, 10))?.date.getDate() !== 9 || recentWeekday("t", new Date(2026, 11, 10))?.name !== "Thu") {
  throw new Error("wed lands on the closest Wednesday, today or earlier");
}

function formatAmount(digits) {
  if (!digits) {return "Rp";}
  return `Rp${Number(digits).toLocaleString("en-US")}`;
}

function leadIn(digit) {
  const n = Number(digit);
  return [1, 0].map((back) => String((n - back + 10) % 10));
}

function typedDigit(fromText, toText) {
  const from = fromText.replace(/\D/g, "");
  const to = toText.replace(/\D/g, "");
  if (to.length === from.length + 1 && to.startsWith(from)) {return to.at(-1);}
  return "";
}

if (leadIn("0").join("") !== "90" || leadIn("5").join("") !== "45" || typedDigit("Rp1", "Rp10") !== "0" || typedDigit("Rp10", "Rp1") !== "") {
  throw new Error("a typed digit rolls through the one before it");
}

function SubtleAmount({ text }) {
  const prev = useRef(text);
  const from = prev.current;
  useEffect(() => { prev.current = text; }, [text]);
  const digit = typedDigit(from, text);
  const rollAt = digit ? text.split("").findLastIndex((ch) => ch >= "0" && ch <= "9") : -1;
  return (
    <span className="at2-amount-figures">
      {text.split("").map((ch, index) => (
        index === rollAt ? (
          <span key={`${text}-${index}`} className="at2-digit-roll">
            <span className="at2-digit-strip">
              {leadIn(digit).map((step) => <span key={step}>{step}</span>)}
            </span>
          </span>
        ) : ch
      ))}
    </span>
  );
}

export function WalletMark({ id, icon, color, large = false }) {
  const uid = useId().replaceAll(':', "");
  const style = { "--wallet": color || "#9E9E9E" };
  const mark = `at2-mark${large ? " is-lg" : ""}`;
  const svg = accountMarkSvg(icon, id, uid);
  if (svg) {return <span className={`${mark} is-sheet`} style={style} dangerouslySetInnerHTML={{ __html: svg }} />;}
  if (id === "bca") {
    return (
      <span className={`${mark} is-bca`} style={style}>
        <img src={bcaMark} alt="" />
      </span>
    );
  }
  if (id === "gopay") {
    return (
      <span className={`${mark} is-gopay`} style={style}>
        <img src={gopayMark} alt="" />
      </span>
    );
  }
  return (
    <span className={`${mark} is-cash`} style={style}>
      <img src={cashMark} alt="" />
    </span>
  );
}

/** The large amount field. Without `onChange` it is read-only; `value` is a string of digits. */
export function BigAmount({ label, value, onChange = null, note = null }) {
  return (
    <div className="at2-amount">
      <span>{label}</span>
      <label className={value ? "is-filled" : ""}>
        <span className="at2-amount-fit">
          <span aria-hidden="true">{formatAmount(value)}</span>
          <input
            inputMode="numeric"
            aria-label={label}
            readOnly={!onChange}
            value={formatAmount(value)}
            onChange={(event) => onChange?.(event.target.value.replaceAll(/\D/g, "").replace(/^0+/, ""))}
            onKeyDown={(event) => { if (event.key === "Enter") {event.preventDefault();} }}
          />
        </span>
        {value ? null : <span aria-hidden="true">0</span>}
      </label>
      {note}
    </div>
  );
}

export function Radio({ state = "unselected" }) {
  return (
    <span className={`at2-radio is-${state}`} aria-hidden="true">
      {state === "selected" ? <span className="at2-radio-fill" /> : null}
      {state === "partial" ? <span className="at2-radio-partial" /> : null}
    </span>
  );
}

export function Checkbox({ checked = false }) {
  return (
    <span className={`at2-check${checked ? " is-on" : ""}`} aria-hidden="true">
      <span className="at2-check-fill">
        <img className="at2-check-mark" src={checkMark} alt="" />
      </span>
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

function PersonMark({ empty = false, large = false }) {
  return (
    <span className={`at2-person${empty ? " is-empty" : ""}${large ? " is-lg" : ""}`} aria-hidden="true">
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

function rowFromDraft(draft) {
  const [year, month, day] = String(draft.date || "").split("-").map(Number);
  const [hour, minute] = String(draft.time || "00:00").split(":").map(Number);
  const amount = Number(String(draft.amount ?? "").replaceAll(",", "")) || 0;
  const people = Array.isArray(draft.people) ? draft.people.filter(Boolean).join(", ") : (draft.people || "");
  return {
    date: Number.isFinite(year) ? new Date(year, (month || 1) - 1, day || 1, hour || 0, minute || 0) : new Date(),
    time: draft.time || "00:00",
    type: draft.type || "EXPENSE",
    amount,
    category_l1: draft.categoryL1 || "",
    category_l2: draft.categoryL2 || "",
    wallet_id: draft.account || "",
    name: draft.name || "",
    note: draft.notes || "",
    beneficiary: people,
    transaction_id: "added",
  };
}
const addedCheck = rowFromDraft({ date: "2026-11-26", time: "00:00", amount: "9,999,999", name: "GoFood", categoryL1: "Consumables", account: "bca", people: ["Ari"] });
if (addedCheck.name !== "GoFood" || addedCheck.beneficiary !== "Ari" || addedCheck.amount !== 9999999 || addedCheck.date.getDate() !== 26) {
  throw new Error("added receipt keeps the draft");
}

/** A saved transfer has two rows, like the ledger. */
function rowsFromDraft(draft) {
  const row = rowFromDraft(draft);
  if (draftItems(draft).length || draftCharges(draft)) {
    return receiptLines({ ...draft, items: draftItems(draft), tax: draftTax(draft), service: draftService(draft) }).map((line, index) => ({
      ...row, row_number: index + 1, amount: Math.abs(line.amount), signed: row.type === "INCOME" ? line.amount : undefined, name: line.name, category_l1: line.categoryL1, category_l2: line.categoryL2,
      beneficiary: line.people.join(", "), quantity: line.quantity, unit_price: line.unitPrice, discount: line.discount,
    }));
  }
  if (row.type !== "TRANSFER") {return [row];}
  return [
    { ...row, signed: -row.amount, category_l1: "Transfer Out", row_number: 1 },
    { ...row, signed: row.amount, category_l1: "Transfer In", wallet_id: draft.toAccount, row_number: 2 },
    ...(Number(draft.fee) > 0 ? [{ ...row, type: "EXPENSE", name: FEE_NAME, amount: Number(draft.fee), signed: -Number(draft.fee), category_l1: draft.feeCategory?.categoryL1 ?? "", row_number: 3 }] : []),
  ];
}

export function freshDraft(wallets, categories = CATEGORIES) {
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
    items: [],
    tax: "",
    service: "",
    fee: "",
  };
}

export function AddTransactionCardV2({ open, wallets = [], onClose, onSave, categories = CATEGORIES, beneficiaries = PEOPLE, heading = "Add transaction", initial = null, status = "form" }) {
  const titleId = useId();
  const dialog = typeof open === "boolean";
  const [present, setPresent] = useState(() => Boolean(open));
  if (dialog && open && !present) {setPresent(true);}
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const walletsRef = useRef(wallets);
  const categoriesRef = useRef(categories);
  walletsRef.current = wallets;
  categoriesRef.current = categories;
  const settled = status === "success";
  const [page, setPage] = useState("form");
  const cardRef = useRef(null);
  // Height of the form page, so Receipt details opens at the same size.
  const [heldHeight, setHeldHeight] = useState(0);
  const typesRef = useRef(null);
  const [typePill, setTypePill] = useState(null);
  const [phase, setPhase] = useState(settled ? "done" : "form");
  const [revealed, setRevealed] = useState(settled);
  const phaseRef = useRef(settled ? "done" : "form");
  phaseRef.current = phase;
  const saveRef = useRef(null);
  const saved = useRef(null);
  const finishTimer = useRef(0);
  const [openItem, setOpenItem] = useState("");
  // The item the category picker is choosing for. Empty means the whole transaction.
  const [itemTarget, setItemTarget] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [dateFocus, setDateFocus] = useState(0);
  const [dateSpot, setDateSpot] = useState({ top: 0, left: 0 });
  const dateRef = useRef(null);
  const datePopRef = useRef(null);
  const amountRef = useRef(null);
  const wellRef = useRef(null);
  const dateOpenRef = useRef(false);
  dateOpenRef.current = dateOpen;
  const [accountTarget, setAccountTarget] = useState("from");
  const [query, setQuery] = useState("");
  const [pickIndex, setPickIndex] = useState(0);
  const [dateEdit, setDateEdit] = useState(null);
  const [comboId, setComboId] = useState(null);
  const [comboText, setComboText] = useState("");
  const [comboIndex, setComboIndex] = useState(0);
  const [openGroups, setOpenGroups] = useState(() => new Set());
  const [draft, setDraft] = useState(() => settled ? { ...freshDraft(wallets), ...initial } : freshDraft(wallets));
  const fields = useRef({});
  const searchRef = useRef(null);
  const openerKey = useRef("category");
  const focusKey = useRef("");
  const dateEditRef = useRef(null);
  const pageRef = useRef("form");
  const backRef = useRef(null);
  pageRef.current = page;
  const initialRef = useRef(initial);
  initialRef.current = initial;

  useEffect(() => () => window.clearTimeout(finishTimer.current), []);

  useLayoutEffect(() => {
    const root = typesRef.current;
    const on = root?.querySelector(".at2-type.is-on");
    if (!root || !on) {return;}
    const next = { x: on.offsetLeft, width: on.offsetWidth };
    setTypePill((current) => (current && current.x === next.x && current.width === next.width ? current : next));
  });

  useEffect(() => {
    if (!dialog || open || !present) {return undefined;}
    // Matches the 0.3s overlay fade. The sheet fade is 0.2s.
    const timer = window.setTimeout(() => setPresent(false), 300);
    return () => window.clearTimeout(timer);
  }, [dialog, open, present]);

  useEffect(() => {
    if (!dialog || !present) {return undefined;}
    setPage("form");
    setDateOpen(false);
    setQuery("");
    setDraft(initialRef.current ?? freshDraft(walletsRef.current, categoriesRef.current));
    setOpenItem("");
    setItemTarget("");
    window.clearTimeout(finishTimer.current);
    setPhase("form");
    setRevealed(false);
    function onKey(event) {
      if (event.key !== "Escape") {return;}
      if (phaseRef.current === "done") {onCloseRef.current?.(); return;}
      if (phaseRef.current !== "form") {return;}
      if (dateOpenRef.current) {
        setDateOpen(false);
        return;
      }
      if (dateEditRef.current) {
        dateEditRef.current = null;
        setDateEdit(null);
        return;
      }
      if (["item", "tax", "service"].includes(pageRef.current) || cardRef.current?.dataset.picking) {
        backRef.current();
        return;
      }
      if (pageRef.current !== "form") {
        setQuery("");
        setPickIndex(0);
        focusKey.current = openerKey.current;
        movePage("form");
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

  useLayoutEffect(() => {
    if (page === "category" || page === "account" || page === "beneficiary") {
      const phone = window.matchMedia("(width < 1024px)").matches || Boolean(wellRef.current?.closest(".docs-phone"));
      if (phone) {return;}
      const input = searchRef.current;
      input?.focus();
      if (input) {
        const end = input.value.length;
        input.setSelectionRange(end, end);
      }
      return;
    }
    const key = focusKey.current;
    if (!key) {return;}
    focusKey.current = "";
    fields.current[key]?.focus();
  }, [page]);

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

  /** Changes items or tax. An amount that was blank or matched the items keeps matching them. */
  function patchReceipt(change) {
    setDraft((current) => {
      const next = { ...current, items: current.items ?? [], ...change(current) };
      const follows = !current.amount || Number(current.amount) === receiptSum(draftItems(current), draftCharges(current));
      const sum = receiptSum(draftItems(next), draftCharges(next));
      return follows ? { ...next, amount: sum > 0 ? String(sum) : "" } : next;
    });
  }

  function patchItem(key, next) {
    patchReceipt((current) => ({ items: current.items.map((item) => item.key === key ? { ...item, ...next } : item) }));
  }

  function openLine(key) {
    setOpenItem(key);
    movePage("item");
  }

  function addPayLine(deduction) {
    const key = `item-${Date.now()}`;
    patchReceipt((current) => ({ items: [...(current.items ?? []), { key, name: "", categoryL1: "", categoryL2: "", quantity: "1", unitPrice: "", discount: "", people: [], deduction }] }));
    openLine(key);
  }

  function addItem() {
    const key = `item-${Date.now()}`;
    const people = draft.items?.length ? [] : beneficiaries.filter((person) => draft.people.includes(person.id)).map((person) => person.name);
    patchReceipt((current) => ({ items: [...(current.items ?? []), { key, name: "", categoryL1: current.categoryL1, categoryL2: current.categoryL2, quantity: "1", unitPrice: "", discount: "", people }] }));
    openLine(key);
  }

  function removeItem(key) {
    patchReceipt((current) => ({ items: current.items.filter((item) => item.key !== key) }));
  }

  /** From an item, tax or service page. An untouched new item is dropped. */
  function leaveLine() {
    const item = page === "item" && draft.items?.find((entry) => entry.key === openItem);
    if (item && !item.name && !item.unitPrice) {removeItem(item.key);}
    movePage("receipt", "back");
  }

  function chooseType(id) {
    if (id === draft.type) {return;}
    patch({
      type: id,
      categoryL1: categoryForType(categories, id),
      categoryL2: "",
      items: [],
      tax: "",
      service: "",
    });
  }

  function bind(name) {
    return (node) => { fields.current[name] = node; };
  }

  function rememberOpener(nextPage, target) {
    if (nextPage === "account") {
      openerKey.current = target === "to" ? "to" : (draft.type === "TRANSFER" ? "from" : "account");
      return;
    }
    openerKey.current = nextPage;
  }

  function movePage(next, direction = next === "form" ? "back" : "forward") {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.dataset.at2Dir = direction;
    if (!reduce && document.startViewTransition) {
      document.startViewTransition(() => setPage(next));
      return;
    }
    setPage(next);
  }

  function openPicker(nextPage, target) {
    setQuery("");
    setPickIndex(0);
    if (target) {setAccountTarget(target);}
    rememberOpener(nextPage, target);
    if (nextPage === "receipt") {setHeldHeight(cardRef.current?.offsetHeight ?? 0);}
    movePage(nextPage);
  }

  function leavePicker(next) {
    setQuery("");
    setPickIndex(0);
    // Phones stay put: focusing the next field would open its list unasked.
    focusKey.current = window.matchMedia("(width < 1024px)").matches || wellRef.current?.closest(".docs-phone") ? "" : next || openerKey.current;
    movePage("form");
  }

  function back() {
    if (itemTarget) {
      setItemTarget("");
      setQuery("");
      movePage("item", "back");
      return;
    }
    if (page === "item" || page === "tax" || page === "service") {
      leaveLine();
      return;
    }
    leavePicker(page === "receipt" ? "receipt" : undefined);
  }

  backRef.current = back;

  function putDateEdit(next) {
    dateEditRef.current = next;
    setDateEdit(next);
  }

  function stopDate(next) {
    const edit = dateEditRef.current;
    dateEditRef.current = null;
    setDateEdit(null);
    if (edit && !edit.fresh) {
      const month = MONTHS.find((name) => name.toLowerCase().startsWith((edit.month || "").toLowerCase()));
      const parsed = month ? parseDateLabel(`${edit.day} ${month} ${edit.year} ${edit.hour}:${edit.minute}`) : null;
      if (parsed) {patch({ date: parsed.date, ...(parsed.time ? { time: parsed.time } : {}) });}
    }
    if (next) {fields.current[next]?.focus();}
  }

  function advanceDate(edit) {
    if (edit.fresh || edit.segment === "week") {
      const hit = edit.week ? recentWeekday(edit.week) : null;
      putDateEdit({
        ...edit,
        fresh: false,
        segment: "day",
        stamp: null,
        week: "",
        weekName: hit?.name || edit.weekName,
        day: hit ? String(hit.date.getDate()) : edit.day,
        month: hit ? MONTHS[hit.date.getMonth()] : edit.month,
        year: hit ? String(hit.date.getFullYear()) : edit.year,
      });
      return;
    }
    let current = edit;
    if (edit.segment === "month") {
      const month = MONTHS.find((name) => name.toLowerCase().startsWith(edit.month.toLowerCase()));
      if (month) {current = { ...edit, month };}
    }
    const index = DATE_STEPS.indexOf(current.segment);
    if (index < 0 || index === DATE_STEPS.length - 1) {
      stopDate("notes");
      return;
    }
    putDateEdit({ ...current, segment: DATE_STEPS[index + 1], stamp: null });
  }

  function typeDate(edit, key) {
    const starting = edit.fresh || (edit.segment === "week" && !edit.week);
    if (/[a-z]/i.test(key) && (edit.segment === "week" || (starting && edit.segment !== "month"))) {
      putDateEdit({ ...edit, fresh: false, segment: "week", week: `${edit.fresh ? "" : edit.week}${key.toLowerCase()}` });
      return;
    }
    const segment = starting && /\d/.test(key) ? "day" : edit.segment;
    if (segment === "week") {return;}
    const previous = edit.stamp === segment ? edit[segment] : "";
    const typed = `${previous}${key}`;
    if (segment === "month") {
      if (!/[a-z]/i.test(key)) {return;}
      putDateEdit({ ...edit, fresh: false, segment, stamp: segment, month: typed.slice(0, 3) });
      return;
    }
    if (!/\d/.test(key)) {return;}
    const limits = { day: 31, hour: 23, minute: 59, year: 9999 };
    const width = segment === "year" ? 4 : 2;
    if (typed.length > width || Number(typed) > limits[segment]) {return;}
    putDateEdit({
      ...edit,
      fresh: false,
      segment,
      stamp: segment,
      week: "",
      weekName: starting ? "" : edit.weekName,
      [segment]: typed,
    });
  }

  function focusField(name) {
    fields.current[name]?.focus();
  }

  /** Phones get the date as a card page, like category. */
  function dateAsPage() {
    if (!window.matchMedia("(width < 1024px)").matches && !wellRef.current?.closest(".docs-phone")) {return false;}
    openPicker("date");
    return true;
  }

  function openDateFromField() {
    if (dateAsPage()) {return;}
    setDateOpen(true);
    setDateFocus((current) => current + 1);
  }

  function leaveDatePop(dir) {
    const form = dateRef.current?.closest("form");
    const field = fields.current.date;
    const list = form
      ? [...form.querySelectorAll("input, textarea, select, button")].filter((node) => !node.disabled && node.tabIndex >= 0 && node.getClientRects().length > 0)
      : [];
    const index = list.indexOf(field);
    setDateOpen(false);
    (dir === "forward" ? fields.current.notes : list[index - 1])?.focus();
  }

  const account = wallets.find((wallet) => wallet.id === draft.account) ?? (draft.type === "TRANSFER" && !draft.account ? undefined : wallets[0]);
  const toAccount = wallets.find((wallet) => wallet.id === draft.toAccount);
  // A past expense can hold a category that is income now, so look past the current type before falling back.
  const category = expenseCategories.find((item) => item.l1 === draft.categoryL1) ?? categories.find((item) => item.l1 === draft.categoryL1) ?? expenseCategories[0];
  const categoryLabel = draft.categoryL2 ? `${category?.l1 || draft.categoryL1} > ${draft.categoryL2}` : (category?.l1 || "Uncategorized");
  const people = beneficiaries.filter((person) => draft.people.includes(person.id));
  const filteredPeople = beneficiaries.filter((person) => person.name.toLowerCase().includes(query.trim().toLowerCase()));
  const filteredWallets = wallets.filter((wallet) => wallet.name.toLowerCase().includes(query.trim().toLowerCase()));
  const filteredCategories = expenseCategories.filter((item) => {
    const needle = query.trim().toLowerCase();
    if (!needle) {return true;}
    return item.l1.toLowerCase().includes(needle) || item.l2.some((child) => child.toLowerCase().includes(needle));
  });

  const pickOptions = page === "category"
    ? categoryChoices(filteredCategories, query)
    : page === "account"
      ? filteredWallets
      : page === "beneficiary"
        ? filteredPeople
        : [];
  const picked = (itemTarget && draft.items?.find((item) => item.key === itemTarget)) || draft;
  const activePick = pickOptions[Math.min(pickIndex, Math.max(pickOptions.length - 1, 0))] ?? null;

  function takeCategory(choice) {
    if (itemTarget) {
      patchItem(itemTarget, { categoryL1: choice.l1, categoryL2: choice.l2 });
      back();
      return;
    }
    patch({ categoryL1: choice.l1, categoryL2: choice.l2 });
    leavePicker("account");
  }

  function takeWallet(wallet) {
    patch(accountTarget === "to" ? { toAccount: wallet.id } : { account: wallet.id });
    leavePicker(accountTarget === "to" || draft.type !== "TRANSFER" ? "date" : "to");
  }

  function togglePerson(person) {
    if (itemTarget) {
      const people = picked.people.includes(person.name) ? picked.people.filter((name) => name !== person.name) : [...picked.people, person.name];
      patchItem(itemTarget, { people });
      return;
    }
    patch({ people: draft.people.includes(person.id) ? draft.people.filter((id) => id !== person.id) : [...draft.people, person.id] });
  }

  function takePerson(person) {
    if (itemTarget) {
      if (!picked.people.includes(person.name)) {togglePerson(person);}
      back();
      return;
    }
    if (!draft.people.includes(person.id)) {patch({ people: [...draft.people, person.id] });}
    leavePicker("receipt");
  }

  function onSearchKey(event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setPickIndex((index) => Math.min(pickOptions.length - 1, index + 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setPickIndex((index) => Math.max(0, index - 1));
      return;
    }
    if (event.key !== "Enter" || !activePick) {return;}
    event.preventDefault();
    if (page === "category") {takeCategory(activePick);}
    else if (page === "account") {takeWallet(activePick);}
    else {takePerson(activePick);}
  }

  const titles = {
    date: "Select date",
    form: heading,
    category: "Choose category",
    account: "Choose accounts",
    beneficiary: "Choose beneficiaries",
    receipt: isPayslip(draft) ? "Payslip details" : "Receipt details",
    item: isPayslip(draft) ? (picked && draft.items?.find((entry) => entry.key === openItem)?.deduction ? "Deduction" : "Earning") : "Item details",
    tax: "Tax",
    service: "Service fee",
  };

  function nameForTransfer() {
    const sameSides = initial?.type === "TRANSFER" && initial.account === draft.account && initial.toAccount === draft.toAccount;
    // A typed name stays; an automatic one follows the accounts.
    if (draft.name && (sameSides || !draft.name.startsWith("Transfer: "))) {return draft.name;}
    return account && toAccount ? transferName(account, toAccount) : draft.name;
  }

  function submit(event) {
    event.preventDefault();
    const picked = beneficiaries.filter((person) => draft.people.includes(person.id)).map((person) => person.name);
    const transfer = draft.type === "TRANSFER";
    const items = draftItems(draft);
    const charges = draftCharges(draft);
    if ((items.length || charges) && receiptProblem(items, charges, draft.amount)) {
      movePage("receipt");
      return;
    }
    const payload = {
      ...draft,
      items,
      tax: draftTax(draft),
      service: draftService(draft),
      charge: CHARGE_CATEGORY,
      feeCategory: transfer ? feeCategory(categories) : undefined,
      categoryL1: transfer ? categoryForType(categories, "TRANSFER") : draft.categoryL1,
      categoryL2: transfer ? "" : draft.categoryL2,
      name: transfer ? nameForTransfer() : draft.name,
      account: transfer ? draft.account : account?.id ?? "",
      people: picked,
    };
    saved.current = payload;
    const editing = Boolean(initial?.transactionId);
    if (phaseRef.current !== "form") {return;}
    phaseRef.current = "wait";
    setPhase("wait");
    setRevealed(false);
    const started = Date.now();
    Promise.resolve(onSave?.(payload)).then((saved) => {
      if (phaseRef.current !== "wait") {return;}
      if (saved === false) {
        phaseRef.current = "form";
        setRevealed(false);
        setPhase("form");
        return;
      }
      const reveal = () => {
        if (phaseRef.current !== "wait") {return;}
        if (editing) {
          phaseRef.current = "form";
          setPhase("form");
          if (dialog) {onClose?.();}
          return;
        }
        phaseRef.current = "done";
        setRevealed(true);
        setPhase("done");
      };
      // Keep the button state readable when the sheet write is faster than a glance.
      finishTimer.current = window.setTimeout(reveal, Math.max(0, 900 - (Date.now() - started)));
    }).catch(() => {
      phaseRef.current = "form";
      setRevealed(false);
      setPhase("form");
    });
  }

  function closeCombo() {
    setComboId(null);
    setComboText("");
    setComboIndex(0);
  }

  function nameCombo({ id, label, field, placeholder, empty, matches, onPick, next, browse, onBrowse, mark, icon, selected, keepOpen }) {
    const open = comboId === id;
    const needle = comboText.trim().toLowerCase();
    const list = open ? matches.filter((item) => item.name.toLowerCase().includes(needle)) : [];
    const active = list[Math.min(comboIndex, Math.max(list.length - 1, 0))];
    const phonePicker = () => window.matchMedia("(width < 1024px)").matches || Boolean(wellRef.current?.closest(".docs-phone"));
    return (
      <>
        <div className="at2-row at2-combo">
          <span>{label}</span>
          <label className={`at2-value${empty ? " is-empty" : ""}`}>
            {mark(active)}
            <span className="at2-fit">
              <span aria-hidden="true">{open ? comboText || placeholder : placeholder || " "}</span>
            <input
              ref={bind(field)}
              aria-label={label}
              role="combobox"
              aria-expanded={open}
              aria-autocomplete="list"
              placeholder={placeholder}
              value={open ? comboText : placeholder}
              onFocus={() => {
                setComboId(id);
                setComboText("");
                setComboIndex(0);
              }}
              onBlur={() => closeCombo()}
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
                  return;
                }
                if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setComboIndex((index) => Math.max(0, index - 1));
                  return;
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  closeCombo();
                  return;
                }
                if (event.key === "Tab" && !event.shiftKey) {
                  event.preventDefault();
                  closeCombo();
                  focusField(next);
                  return;
                }
                if (event.key !== "Enter") {return;}
                event.preventDefault();
                if (open && comboText.trim() && active) {onPick(active);}
                closeCombo();
                if (phonePicker()) {event.currentTarget.blur();} else {focusField(next);}
              }}
            />
            </span>
            <button
              type="button"
              className="at2-combo-more"
              tabIndex={-1}
              aria-label={browse}
              aria-expanded={open}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (phonePicker()) {
                  closeCombo();
                  onBrowse();
                  return;
                }
                if (open) {
                  closeCombo();
                  return;
                }
                const index = matches.findIndex((item) => selected?.(item));
                setComboId(id);
                setComboText("");
                setComboIndex(index < 0 ? 0 : index);
              }}
            >
              <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
            </button>
          </label>
          {open && list.length ? (
            <ul className="at2-suggest" role="listbox">
              {list.map((item, index) => (
                <li key={item.id || item.name}>
                  <button
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={index === comboIndex}
                    className={selected?.(item) || index === comboIndex ? "is-active" : ""}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      onPick(item);
                      if (!keepOpen) {closeCombo();}
                    }}
                  >
                    {icon?.(item)}
                    {item.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </>
    );
  }

  function categoryField() {
    const matches = categoryChoices(expenseCategories, "").map((choice) => ({
      ...choice,
      name: categoryPair(choice),
      id: `${choice.l1}/${choice.l2}`,
    }));
    const typed = categoryChoices(expenseCategories, comboText).map((choice) => ({
      ...choice,
      name: categoryPair(choice),
      id: `${choice.l1}/${choice.l2}`,
    }));
    return nameCombo({
      id: "category",
      label: "Category",
      field: "category",
      placeholder: categoryLabel,
      matches: comboId === "category" && comboText.trim() ? typed : matches,
      onPick: (choice) => patch({ categoryL1: choice.l1, categoryL2: choice.l2 }),
      next: "account",
      browse: "Browse categories",
      onBrowse: () => {setItemTarget(""); openPicker("category");},
      selected: (choice) => choice.l1 === draft.categoryL1 && (choice.l2 || "") === (draft.categoryL2 || ""),
      icon: (choice) => <CategorySwatch category={expenseCategories.find((item) => item.l1 === choice.l1)} />,
      mark: (active) => {
        const shown = expenseCategories.find((item) => item.l1 === (active?.l1 || category?.l1)) ?? category;
        return <CategorySwatch category={shown} />;
      },
    });
  }

  function accountField(target) {
    const current = target === "to" ? toAccount : account;
    const id = target === "to" ? "to" : "account";
    return nameCombo({
      id,
      label: target === "to" ? "To" : draft.type === "TRANSFER" ? "From" : "Account",
      field: id === "to" ? "to" : draft.type === "TRANSFER" ? "from" : "account",
      placeholder: current?.name || "Choose account",
      empty: !current,
      matches: wallets.map((wallet) => ({ ...wallet, name: wallet.name })),
      onPick: (wallet) => patch(target === "to" ? { toAccount: wallet.id } : { account: wallet.id }),
      next: target === "to" || draft.type !== "TRANSFER" ? "date" : "to",
      browse: "Browse accounts",
      onBrowse: () => openPicker("account", target),
      selected: (wallet) => wallet.id === (target === "to" ? draft.toAccount : draft.account),
      icon: (wallet) => <WalletMark id={wallet.id} icon={wallet.icon} color={wallet.color} />,
      mark: (active) => {
        const wallet = active || current;
        return wallet ? <WalletMark id={wallet.id} icon={wallet.icon} color={wallet.color} /> : null;
      },
    });
  }

  function beneficiaryField() {
    const label = people.length === 0 ? "None" : people.length === 1 ? people[0].name : `${people.length} people`;
    return nameCombo({
      id: "beneficiary",
      label: "Beneficiary (optional)",
      field: "beneficiary",
      placeholder: label,
      empty: people.length === 0,
      matches: beneficiaries.map((person) => ({ ...person, name: person.name })),
      onPick: (person) => {
        patch({
          people: draft.people.includes(person.id)
            ? draft.people.filter((pid) => pid !== person.id)
            : [...draft.people, person.id],
        });
      },
      keepOpen: true,
      next: "",
      browse: "Browse beneficiaries",
      onBrowse: () => openPicker("beneficiary"),
      selected: (person) => draft.people.includes(person.id),
      icon: () => <PersonMark />,
      mark: () => <PersonMark empty={people.length === 0} />,
    });
  }

  function lineFooter(label, onClick) {
    return (
      <div className="at2-footer">
        <Button variant="primary" className="at2-save" type="button" icon={buttonIcons.addOutline} onClick={onClick}>{label}</Button>
      </div>
    );
  }

  function categorySwatch(name) {
    return <CategorySwatch category={expenseCategories.find((entry) => entry.l1 === name) ?? { l1: name }} />;
  }

  function lineRow({ key, mark, name, value, empty = false, onClick }) {
    return (
      <button type="button" key={key} className={`at2-line${empty ? " is-empty" : ""}`} onClick={onClick}>
        {mark}
        <span className="at2-line-name">{name}</span>
        {value ? <span>{value}</span> : <Glyph svg={buttonIcons.addOutline} className="at2-chevron" />}
      </button>
    );
  }

  function receiptPage() {
    const payslip = isPayslip(draft);
    const spend = draft.type === "EXPENSE";
    const items = draftItems(draft);
    const charges = draftCharges(draft);
    const detailed = items.length > 0 || charges > 0;
    const sum = receiptSum(items, charges);
    const problem = detailed ? receiptProblem(items, charges, draft.amount) : "";
    const tax = CHARGE_CATEGORY.categoryL1;
    const addSwatch = <Glyph svg={addMark} className="at2-swatch" />;
    return (
      <>
        <BigAmount label="Details amount" value={sum > 0 ? String(sum) : ""} note={draft.amount ? <small role="status">Out of {formatAmount(draft.amount)}{problem ? ` · ${problem}` : ""}</small> : null} />
        <div className="at2-list at2-lines">
          {items.map((item, index) => lineRow({
            key: item.key,
            mark: categorySwatch(item.categoryL1 || draft.categoryL1),
            name: item.name || (payslip ? (item.deduction ? "Deduction" : "Earning") : `Item ${index + 1}`),
            value: itemTotal(item) > 0 ? `${item.deduction ? "−" : ""}${formatAmount(String(itemTotal(item)))}` : "",
            onClick: () => openLine(item.key),
          }))}
          {payslip ? <>
            {lineRow({ key: "earning", mark: addSwatch, name: "Add earning", empty: true, onClick: () => addPayLine(false) })}
            {lineRow({ key: "deduction", mark: addSwatch, name: "Add deduction", empty: true, onClick: () => addPayLine(true) })}
          </> : lineRow({ key: "add", mark: addSwatch, name: "Add item", empty: true, onClick: addItem })}
          {spend ? <>
            {lineRow({ key: "service", mark: categorySwatch(tax), name: "Service fee", value: Number(draft.service) ? formatAmount(draft.service) : "", onClick: () => movePage("service") })}
            {lineRow({ key: "tax", mark: categorySwatch(tax), name: "Tax", value: Number(draft.tax) ? formatAmount(draft.tax) : "", onClick: () => movePage("tax") })}
          </> : null}
        </div>
        {lineFooter("Add details", back)}
      </>
    );
  }

  function itemPage() {
    const item = draft.items?.find((entry) => entry.key === openItem);
    if (!item) {return null;}
    const payslip = isPayslip(draft);
    const pick = (target) => { setItemTarget(item.key); openPicker(target); };
    // The composer takes one amount. A saved quantity or discount stays until that amount is retyped.
    const priced = Number(item.quantity || 1) !== 1 || Number(item.discount);
    const amount = priced && item.unitPrice ? String(itemTotal(item)) : item.unitPrice;
    return (
      <>
        <BigAmount label="Transaction amount" value={amount} onChange={(unitPrice) => patchItem(item.key, { unitPrice, quantity: "1", discount: "" })} />
        <div className="at2-well">
          <label className="at2-title-row">
            <input aria-label={payslip ? "Line name" : "Item name"} placeholder={payslip ? "Name" : "Item name"} value={item.name} onChange={(event) => patchItem(item.key, { name: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") {event.preventDefault();} }} />
          </label>
          {payslip ? null : <>
            <button type="button" className="at2-row at2-receipt-row" onClick={() => pick("category")}>
                <span>Category</span>
                <span className="at2-value">
                  {categorySwatch(item.categoryL1)}
                  {item.categoryL2 || item.categoryL1}
                  <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                </span>
              </button>
            <button type="button" className="at2-row at2-receipt-row" onClick={() => pick("beneficiary")}>
                <span>Beneficiary</span>
                <span className={`at2-value${item.people.length ? "" : " is-empty"}`}>
                  <PersonMark empty={!item.people.length} />
                  {item.people.length > 1 ? `${item.people.length} people` : item.people[0] ?? "None"}
                  <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                </span>
              </button>
          </>}
          <Button variant="secondary" type="button" onClick={() => { removeItem(item.key); movePage("receipt", "back"); }}>{payslip ? "Remove line" : "Remove item"}</Button>
        </div>
        {lineFooter(payslip ? "Add line" : "Add item", leaveLine)}
      </>
    );
  }

  function chargePage(field, name) {
    const tax = CHARGE_CATEGORY.categoryL1;
    return (
      <>
        <BigAmount label={name} value={draft[field] ?? ""} onChange={(value) => patchReceipt(() => ({ [field]: value }))} />
        <div className="at2-well">
          <div className="at2-title-row">{name}</div>
          <div className="at2-row">
            <span>Category</span>
            <span className="at2-value">{categorySwatch(tax)}{tax}</span>
          </div>
        </div>
        {lineFooter(field === "tax" ? "Add tax" : "Add service fee", leaveLine)}
      </>
    );
  }

  const dateLabel = formatDateLabel(draft.date, draft.time);
  const dateValue = dateEdit ? (dateEdit.fresh ? dateLabel : dateEdit.segment === "week" ? dateEdit.week : dateEdit[dateEdit.segment]) : dateLabel;
  const weekdayHit = dateEdit?.week ? recentWeekday(dateEdit.week) : null;
  const onClock = dateEdit?.segment === "hour" || dateEdit?.segment === "minute";
  const clockSuggestion = onClock ? nowTime() : "";

  if (dialog && !present) {
    window.clearTimeout(finishTimer.current);
    if (phase !== "form" || revealed) {
      phaseRef.current = "form";
      setPhase("form");
      setRevealed(false);
    }
    return null;
  }

  const record = (
    <div className="at2-record" role="status" aria-live="polite" aria-busy="true">
      <div className="at2-record-copy">
        <h2>Saving…</h2>
        <p>This stays here until it appears in your ledger.</p>
      </div>
    </div>
  );

  const cta = (
    <div className="at2-footer" ref={saveRef}>
      {phase === "wait" ? (
        <ProcessingButton className="at2-save" type="submit" />
      ) : (
        <Button variant="primary" icon={buttonIcons.addOutline} className="at2-save" type="submit">
          {heading === "Edit transaction" ? "Save" : "Add transaction"}
        </Button>
      )}
    </div>
  );

  const card = (
    <form
      ref={cardRef}
      style={DETAIL_PAGES.includes(page) && heldHeight ? { "--at2-held": `${heldHeight}px` } : undefined}
      className={`${phase === "wait" ? "at2 is-processing" : settled ? "at2 is-settled" : "at2"}${DETAIL_PAGES.includes(page) ? " is-receipt" : ""}`}
      data-picking={itemTarget || undefined}
      role={dialog ? "dialog" : undefined}
      aria-modal={dialog ? "true" : undefined}
      aria-labelledby={titleId}
      onSubmit={submit}
      aria-busy={phase !== "form"}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => { if (phaseRef.current === "form") {startSheetDrag(event, () => onCloseRef.current?.());} }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || dialog) {return;}
        if (dateOpen) {
          event.preventDefault();
          setDateOpen(false);
          fields.current.date?.focus();
          return;
        }
        if (dateEditRef.current) {
          event.preventDefault();
          stopDate();
          return;
        }
        if (page !== "form") {
          event.preventDefault();
          back();
        }
      }}
    >
      <DistortionWave
        className="at2-wave"
        revealed={revealed}
        source={saveRef}
        appearance="dark"
        palette="#009688"
        revealedContent={record}
        overlay={page === "form" ? cta : null}
      >
      <header className="at2-nav">
        <div className="at2-handle" aria-hidden="true" />
        {page === "form" ? (
          <h2 id={titleId}>{titles.form}</h2>
        ) : (
          <Button variant="secondary" iconOnly className="at2-icon at2-back" icon={buttonIcons.arrowLeft} aria-label="Back" onClick={back} />
        )}
        {page !== "form" ? <h2 id={titleId}>{titles[page]}</h2> : null}
        {page === "form" ? (
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={onClose} />
        ) : DETAIL_PAGES.includes(page) || page === "date" ? (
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

      <div className={page === "form" ? "at2-shell is-form" : "at2-shell"}>
        {page === "form" ? (
          <>
            <div className="at2-types" role="tablist" aria-label="Transaction type" ref={typesRef}>
              {typePill ? <span className="at2-type-pill" style={{ width: typePill.width, transform: `translateX(${typePill.x}px)` }} /> : null}
              {TYPES.map((type, index) => (
                <Button
                  key={type.id}
                  variant="secondary"
                  role="tab"
                  icon={type.icon}
                  tabIndex={draft.type === type.id ? 0 : -1}
                  aria-selected={draft.type === type.id}
                  className={draft.type === type.id ? "at2-type is-on" : "at2-type"}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {return;}
                    event.preventDefault();
                    const next = (index + (event.key === "ArrowRight" ? 1 : TYPES.length - 1)) % TYPES.length;
                    const chosen = TYPES[next];
                    chooseType(chosen.id);
                    event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
                  }}
                  onClick={() => chooseType(type.id)}
                >
                  {type.label}
                </Button>
              ))}
            </div>

            <div className="at2-amount">
              <span>Transaction amount</span>
              <label className={draft.amount ? "is-filled" : ""}>
                <span className="at2-amount-fit">
                  <span className="at2-amount-ghost" aria-hidden="true">{formatAmount(draft.amount)}</span>
                  <span className="at2-amount-value" aria-hidden="true">
                    <SubtleAmount text={formatAmount(draft.amount)} />
                  </span>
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
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") {return;}
                      event.preventDefault();
                      focusField("name");
                    }}
                  />
                </span>
                {draft.amount ? null : <span aria-hidden="true">0</span>}
              </label>
            </div>

            <div className="at2-well" ref={wellRef}>
              <label className="at2-title-row">
                <input
                  ref={bind("name")}
                  aria-label="Transaction name"
                  placeholder="Transaction name"
                  value={draft.name}
                  onChange={(event) => patch({ name: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") {return;}
                    event.preventDefault();
                    focusField(draft.type === "TRANSFER" ? "from" : "category");
                  }}
                />
              </label>

              <TypeSlot open={draft.type !== "TRANSFER"}>
                {categoryField()}
              </TypeSlot>

              {accountField("from")}
              <TypeSlot open={draft.type === "TRANSFER"}>
                {accountField("to")}
              </TypeSlot>
              <TypeSlot open={draft.type === "TRANSFER"}>
                <label className="at2-row">
                  <span>Fee (optional)</span>
                  <span className="at2-fee">
                    <span aria-hidden="true">Rp</span>
                    <input
                      inputMode="numeric"
                      aria-label="Fee (optional)"
                      placeholder="0"
                      value={draft.fee ? Number(draft.fee).toLocaleString("en-US") : ""}
                      onChange={(event) => patch({ fee: event.target.value.replaceAll(/\D/g, "") })}
                      onKeyDown={(event) => { if (event.key === "Enter") {event.preventDefault();} }}
                    />
                  </span>
                </label>
              </TypeSlot>

              <div className="at2-date at2-row at2-combo" ref={dateRef}>
                <span>Date</span>
                <label className="at2-value">
                  <Glyph svg={buttonIcons.calendar} className="at2-chevron" />
                  <span className="at2-date-bits">
                    {dateEdit && !dateEdit.fresh && dateEdit.segment !== "week" && !onClock && dateEdit.weekName ? <span style={{ order: 0 }}>{dateEdit.weekName},</span> : null}
                    {dateEdit && !dateEdit.fresh && dateEdit.segment !== "week"
                      ? DATE_STEPS.filter((step) => onClock ? step === "hour" || step === "minute" : true).map((step) => step === dateEdit.segment ? null : (
                        <span key={step} style={{ order: DATE_STEPS.indexOf(step) * 2 }}>
                          {step === "hour" ? `${dateEdit.hour}:` : step === "minute" && dateEdit.segment === "hour" ? `:${dateEdit.minute}` : dateEdit[step]}
                        </span>
                      ))
                      : null}
                    <span className="at2-fit" style={dateEdit && !dateEdit.fresh && dateEdit.segment !== "week" ? { order: DATE_STEPS.indexOf(dateEdit.segment) * 2 + 1 } : undefined}>
                      <span aria-hidden="true">{dateValue || dateEdit?.segment === "week" ? dateValue || "Day" : dateValue || " "}</span>
                    <input
                      ref={bind("date")}
                      readOnly
                      aria-label="Date"
                      value={dateLabel}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        openDateFromField();
                      }}
                      onFocus={openDateFromField}
                      onChange={() => {}}
                    />
                    </span>
                  </span>
                  <button type="button" className="at2-combo-more" tabIndex={-1} aria-label="Choose date" aria-expanded={dateOpen} onMouseDown={(event) => event.preventDefault()} onClick={() => { if (!dateAsPage()) {setDateOpen((current) => !current);} }}>
                    <Glyph svg={buttonIcons.arrowDown} className="at2-chevron" />
                  </button>
                </label>
                {onClock && clockSuggestion ? (
                  <ul className="at2-suggest" role="listbox">
                    <li>
                      <button
                        type="button"
                        role="option"
                        tabIndex={-1}
                        className="is-active"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          const [hour, minute] = clockSuggestion.split(":");
                          putDateEdit({ ...dateEdit, hour, minute, segment: "minute", stamp: null });
                        }}
                      >
                        {clockSuggestion}
                      </button>
                    </li>
                  </ul>
                ) : null}
                {weekdayHit ? (
                  <ul className="at2-suggest" role="listbox">
                    <li>
                      <button
                        type="button"
                        role="option"
                        tabIndex={-1}
                        className="is-active"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => advanceDate({ ...dateEdit, week: dateEdit.week })}
                      >
                        {formatDateLabel(isoFromDate(weekdayHit.date), dateEdit.minute ? `${dateEdit.hour}:${dateEdit.minute}` : draft.time)}
                      </button>
                    </li>
                  </ul>
                ) : null}
                {dateOpen
                  ? createPortal(
                      <div className="at2-date-pop" ref={datePopRef} style={{ top: dateSpot.top, left: dateSpot.left }}>
                        <DatePickerCard
                          defaultValue={dateWithTime(draft.date, draft.time)}
                          focusToken={dateFocus}
                          onTabOut={leaveDatePop}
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

              <label className="at2-notes">
                <span>Notes (optional)</span>
                <textarea
                  ref={bind("notes")}
                  rows={1}
                  placeholder="Add a note"
                  value={draft.notes}
                  onChange={(event) => patch({ notes: event.target.value })}
                />
              </label>

              <TypeSlot open={draft.type === "TRANSFER" || (draft.type === "EXPENSE" && !draft.items?.length)}>
                {beneficiaryField()}
              </TypeSlot>

              <TypeSlot open={draft.type !== "TRANSFER"}>
                <button type="button" ref={bind("receipt")} className="at2-row at2-receipt-row" onClick={() => openPicker("receipt")}>
                  <span>{isPayslip(draft) ? "Payslip details (optional)" : "Receipt details (optional)"}</span>
                  <span className={`at2-value${draftItems(draft).length ? "" : " is-empty"}`}>
                    {draftItems(draft).length ? `${draftItems(draft).length} ${isPayslip(draft) ? "line" : "item"}${draftItems(draft).length === 1 ? "" : "s"}` : "None"}
                    <Glyph svg={buttonIcons.arrowRight} className="at2-chevron" />
                  </span>
                </button>
              </TypeSlot>
            </div>

          </>
        ) : null}

        {page !== "form" && !DETAIL_PAGES.includes(page) && page !== "date" ? (
          <label className="at2-search">
            <Glyph svg={buttonIcons.searchBasic} />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPickIndex(0);
              }}
              onKeyDown={onSearchKey}
            />
            {query ? (
              <button type="button" className="at2-search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
                <Glyph svg={buttonIcons.closeBasic} />
              </button>
            ) : null}
          </label>
        ) : null}

        {page === "date" ? (
          <DatePickerCard
            page
            defaultValue={dateWithTime(draft.date, draft.time)}
            onCancel={back}
            onApply={(date) => {
              const hours = String(date.getHours()).padStart(2, "0");
              const minutes = String(date.getMinutes()).padStart(2, "0");
              patch({ date: isoFromDate(date), time: `${hours}:${minutes}` });
              back();
            }}
          />
        ) : null}

        {page === "category" ? (
          <div className="at2-list">
            {filteredCategories.map((item) => {
              const open = openGroups.has(item.l1);
              const childSelected = picked.categoryL1 === item.l1 && item.l2.includes(picked.categoryL2);
              const parentSelected = picked.categoryL1 === item.l1 && !picked.categoryL2;
              const parentState = parentSelected ? "selected" : childSelected ? "partial" : "unselected";
              return (
                <div key={item.l1}>
                  <div className={`at2-pick is-split${activePick?.l1 === item.l1 && activePick?.l2 === "" ? " is-active" : ""}`}>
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
                      onClick={() => takeCategory({ l1: item.l1, l2: "" })}
                    >
                      <Radio state={parentState} />
                    </button>
                  </div>
                  {(open || (query.trim() && item.l2.some((child) => child.toLowerCase().includes(query.trim().toLowerCase()))))
                    ? item.l2
                        .filter((child) => !query.trim() || child.toLowerCase().includes(query.trim().toLowerCase()) || item.l1.toLowerCase().includes(query.trim().toLowerCase()))
                        .map((child) => (
                          <button
                            key={child}
                            type="button"
                            className={`at2-pick is-child${activePick?.l1 === item.l1 && activePick?.l2 === child ? " is-active" : ""}`}
                            onClick={() => takeCategory({ l1: item.l1, l2: child })}
                          >
                            <CategorySwatch category={item} large ghost />
                            <span className="at2-pick-name">{child}</span>
                            <Radio state={picked.categoryL1 === item.l1 && picked.categoryL2 === child ? "selected" : "unselected"} />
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
            {filteredWallets.map((wallet) => {
              const selected = (accountTarget === "to" ? draft.toAccount : draft.account) === wallet.id;
              return (
                <div key={wallet.id}>
                  <button
                    type="button"
                    className={`at2-pick${activePick?.id === wallet.id ? " is-active" : ""}`}
                    onClick={() => takeWallet(wallet)}
                  >
                    <WalletMark id={wallet.id} icon={wallet.icon} color={wallet.color} large />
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
            {filteredPeople.map((person) => {
              const selected = itemTarget ? picked.people.includes(person.name) : draft.people.includes(person.id);
              return (
                <div key={person.id}>
                  <button
                    type="button"
                    className={`at2-pick${activePick?.id === person.id ? " is-active" : ""}`}
                    aria-pressed={selected}
                    onClick={() => togglePerson(person)}
                  >
                    <PersonMark large />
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

        {page === "receipt" ? receiptPage() : null}
        {page === "item" ? itemPage() : null}
        {page === "tax" ? chargePage("tax", "Tax") : null}
        {page === "service" ? chargePage("service", "Service fee") : null}
      </div>
      </DistortionWave>
    </form>
  );

  const savedRows = phase === "done" ? rowsFromDraft(saved.current || draft) : [];
  const shown = phase === "done" ? (
    <TransactionDetails
      embedded
      row={savedRows[0]}
      lines={savedRows}
      categories={categories}
      wallets={wallets}
      onClose={onClose}
      onDone={() => onClose?.()}
    />
  ) : card;

  if (!dialog) {return shown;}

  return createPortal(
    <div className={open ? "at2-overlay" : "at2-overlay is-out"} onMouseDown={() => { if ((phase === "form" || phase === "done") && open) {onClose?.();} }}>
      {shown}
    </div>,
    document.body,
  );
}

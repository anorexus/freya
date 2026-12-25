import { startSheetDrag } from "../sheetDrag.js";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import "./CopyAmount.css";
import { scopeSvg } from "../assets/iconography/index.js";
import bcaMark from "../assets/wallets/bca.svg";
import cashMark from "../assets/wallets/cash.svg";
import gopayMark from "../assets/wallets/gopay.png";
import { netSpend, receiptAmounts } from "../expense.js";
import { formatRupiah } from "../money.js";
import { transferSides } from "../transfer.js";
import { FEE_NAME, TAX_NAME, SERVICE_NAME, LEGACY_TAX_NAME, isPayslip, breakdownMatches, breakdownText } from "../priceBreakdown.js";
import { accountMarkSvg } from "./accountMark.js";
import { Button, ProcessingButton, buttonIcons } from "./Button.jsx";
import { InstallmentCard } from "./InstallmentCard.jsx";
import { installmentPlan } from "../installment.js";
import { ProgressBar } from "./ProgressBar.jsx";
import { SlideDelete } from "./SlideDelete.jsx";
import { categoryMark, categoryPaint } from "./TransactionListCard.jsx";
import "./AddTransactionCardV2.css";

const TYPES = [
  { id: "EXPENSE", label: "Expense", icon: buttonIcons.expense },
  { id: "INCOME", label: "Income", icon: buttonIcons.income },
  { id: "TRANSFER", label: "Transfer", icon: buttonIcons.transfer },
];

function Glyph({ svg, className = "at2-glyph" }) {
  const uid = useId().replaceAll(':', "");
  return <span className={className} dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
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

function AccountRow({ label, id, wallet }) {
  return (
    <div className="at2-row">
      <span>{label}</span>
      <span className="at2-value">
        <WalletMark id={wallet?.id ?? "unknown"} icon={wallet?.icon ?? "unknown"} color={wallet?.color ?? ""} />
        {wallet?.name || id || "Unknown"}
      </span>
    </div>
  );
}

function PersonMark({ empty = false }) {
  return (
    <span className={`at2-person${empty ? " is-empty" : ""}`} aria-hidden="true">
      <Glyph svg={buttonIcons.user} className="at2-person-icon" />
    </span>
  );
}

function formatDate(date) {
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function peopleNames(value) {
  return String(value || "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== "self");
}

export function ActionToast({ children, onDone }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 1200);
    return () => clearTimeout(timer);
    // shortcut: timer starts once per toast, parent clears it
  }, []);
  return createPortal(
    <span className="fy-copied is-banner" role="status">{children}</span>,
    document.body,
  );
}

export function draftFromRow(row, beneficiaries = [], lines = []) {
  const names = String(row?.beneficiary || "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== "self");
  const people = names
    .map((name) => beneficiaries.find((person) => person.name === name)?.id)
    .filter(Boolean);
  // The fee row opens as the transfer it belongs to.
  const transfer = lines.find((line) => line.type === "TRANSFER");
  if (transfer && row.type !== "TRANSFER") {row = transfer;}
  const fee = row.type === "TRANSFER" ? lines.find((line) => line.type === "EXPENSE" && line.name === FEE_NAME) : undefined;
  const sides = row.type === "TRANSFER" ? transferSides(row, lines) : null;
  const date = row.date;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  // A plain expense receipt is edited as a whole. Anything mixed keeps editing one row.
  const payslip = isPayslip({ type: row.type, categoryL1: row.category_l1 }) && lines.length > 1;
  const itemized = (payslip || ((row.type === "EXPENSE" || row.type === "INCOME") && (lines.length > 1 || Boolean(row.quantity))))
    && lines.every((line) => line.type === row.type && (row.type === "INCOME" || !(line.signed > 0)) && line.wallet_id === row.wallet_id && line.note === row.note);
  const charge = (...names) => itemized && !payslip ? lines.find((line) => names.includes(line.name) && !line.quantity) : undefined;
  const taxLine = charge(TAX_NAME, LEGACY_TAX_NAME);
  const serviceLine = charge(SERVICE_NAME);
  const items = itemized ? lines.filter((line) => line !== taxLine && line !== serviceLine).map((line, index) => {
    const known = breakdownMatches(line);
    return {
      key: `row-${line.row_number ?? index}`,
      name: line.name || "",
      categoryL1: line.category_l1 || "",
      categoryL2: line.category_l2 || "",
      quantity: known ? String(line.quantity) : "1",
      unitPrice: String(known ? line.unit_price : Math.abs(line.amount)),
      discount: known ? String(line.discount || "") : "",
      deduction: payslip && line.signed < 0,
      people: String(line.beneficiary || "").split(",").map((name) => name.trim()).filter(Boolean),
    };
  }) : [];
  return {
    transactionId: row.transaction_id,
    // With a fee the whole receipt is rewritten, so the fee row is updated or removed with it.
    rowNumber: itemized || fee ? undefined : row.row_number,
    fee: fee ? String(Math.abs(fee.amount)) : "",
    type: row.type === "INCOME" || row.type === "TRANSFER" ? row.type : "EXPENSE",
    amount: itemized ? String(Math.abs(Math.round(lines.reduce((sum, line) => sum + (payslip ? line.signed : Math.abs(line.amount)), 0) * 100) / 100)) : String(Math.round(Math.abs(row.amount || 0))),
    name: row.name || "",
    categoryL1: row.category_l1 || "",
    categoryL2: row.category_l2 || "",
    account: (sides ? sides.from?.wallet_id : row.wallet_id) || "",
    toAccount: sides?.to?.wallet_id || "",
    date: `${date.getFullYear()}-${month}-${day}`,
    time: row.time || "",
    notes: row.note || "",
    people,
    items,
    tax: taxLine ? String(Math.abs(taxLine.amount)) : "",
    service: serviceLine ? String(Math.abs(serviceLine.amount)) : "",
  };
}

function shownTotal(row, receipt) {
  if (row.type === "TRANSFER") {
    const signed = typeof row.signed === "number" ? row.signed : Number(row.amount);
    return Math.abs(signed) || Math.abs(Number(row.amount) || 0);
  }
  return netSpend(receipt).reduce((sum, amount) => sum + amount, 0);
}

if (shownTotal({ type: "TRANSFER", amount: 40, signed: -40 }, []) !== 40) {throw new Error("transfer detail amount");}

export function linesFor(row, transactions) {
  if (!row) {return [];}
  if (!row.transaction_id) {return [row];}
  const lines = transactions.filter((item) => item.transaction_id === row.transaction_id);
  return lines.length ? lines : [row];
}

/** Slides the card's content like the add card's pickers. */
export function turnPage(direction, update) {
  document.documentElement.dataset.at2Dir = direction;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !document.startViewTransition) {
    update();
    return;
  }
  document.startViewTransition(() => flushSync(update));
}

export function TransactionDetails({ row, lines, categories = [], wallets = [], onClose, onDelete, onEdit, onInstallment, transactions = [], onShowAll, onDone, preview = false, embedded = false, heading = "Transaction details", hideAccount = false, hideTime = false, hideDate = false, when = "", whenLabel = "Date", facts = [], paid = false, onTogglePaid, logo, breakdown, subpage = null }) {
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  // Nothing dismisses the card while it is deleting.
  const deletingRef = useRef(false);
  const [marking, setMarking] = useState(false);
  const [converting, setConverting] = useState(false);
  const convertingRef = useRef(false);
  convertingRef.current = converting;
  onCloseRef.current = onClose;
  const held = useRef(row);
  if (row) {held.current = row;}
  // Held like the row, so the leave animation keeps the page it closed from.
  const heldPage = useRef(null);
  if (row) {heldPage.current = subpage;}
  // The id of the transaction whose breakdown is open, so another one starts on its details.
  const [linesOf, setLinesOf] = useState(null);
  let page = row ? subpage : heldPage.current;
  const showLines = Boolean(row) && linesOf !== null && linesOf === row.transaction_id;
  if (showLines) {page = true;}
  const pageRef = useRef(page);
  pageRef.current = page;
  // Nothing dismisses the card while a paid mark is saving.
  const markingRef = useRef(false);
  markingRef.current = marking;
  // A subpage keeps the height the details card had.
  const cardRef = useRef(null);
  const height = useRef(0);
  useLayoutEffect(() => {
    if (!page && cardRef.current) {height.current = cardRef.current.offsetHeight;}
  });
  const [present, setPresent] = useState(Boolean(row));
  if (row && !present) {setPresent(true);}
  if (!present && linesOf !== null) {setLinesOf(null);}
  const deletingRow = useRef(row?.transaction_id);
  if (deletingRow.current !== row?.transaction_id) {
    deletingRow.current = row?.transaction_id;
    deletingRef.current = false;
  }

  useEffect(() => {
    if (preview || row || !present) {return undefined;}
    // Matches the 0.1s card leave plus the 0.2s overlay fade.
    const timer = window.setTimeout(() => setPresent(false), 300);
    return () => window.clearTimeout(timer);
  }, [row, preview, present]);

  useEffect(() => {
    if (!present || preview) {return undefined;}
    function onKey(event) {
      if (event.key === "Escape" && !deletingRef.current && !markingRef.current && !pageRef.current && !convertingRef.current) {onCloseRef.current?.();}
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [present, preview]);

  const opened = row || held.current;
  if (preview ? !row : !present || !opened) {return null;}

  const receipt = lines?.length ? lines : [opened];
  const view = receipt.find((line) => line.type === "TRANSFER") ?? opened;
  const type = TYPES.some((item) => item.id === view.type) ? view.type : "EXPENSE";
  const categoryName = view.category_l1 || "";
  const paint = categoryPaint(categoryName, categories, type);
  const title = view.name && view.name !== categoryName ? view.name : categoryName;
  const account = wallets.find((wallet) => wallet.id === view.wallet_id);
  const sides = type === "TRANSFER" ? transferSides(view, receipt) : null;
  const accountRows = sides?.from && sides.to
    ? [["From", sides.from.wallet_id], ["To", sides.to.wallet_id]]
    : [["Account", view.wallet_id]];
  const categoryLabel = categoryName || (paint.icon === "unknown" ? "Unknown" : "Transaction");
  const people = [...new Set(receipt.flatMap((line) => peopleNames(line.beneficiary)))];
  const total = shownTotal(view, receipt);
  const skus = receipt.length > 1 ? receipt : [];
  const fee = type === "TRANSFER" ? receipt.find((line) => line.type === "EXPENSE" && line.name === FEE_NAME) : undefined;
  // Only a card purchase that is not already an installment, or already on a plan, can be converted.
  const canInstall = Boolean(onInstallment) && type === "EXPENSE" && String(account?.assetClass ?? "").toLowerCase().includes("credit") && !receipt.some((line) => String(line.note || "").startsWith("Installment "));
  const plan = onInstallment && type === "EXPENSE" ? installmentPlan(view.note, transactions) : null;

  // A receipt's own rows, or the lines behind a single row such as a payslip.
  const amounts = receiptAmounts(skus);
  const breakdownLines = type === "TRANSFER" ? []
    : skus.length ? skus.map((line, index) => ({ name: line.name || line.category_l1, note: breakdownText(line), amount: amounts[index] }))
    : view.payslip ?? [];
  if (showLines) {
    page = (
      <>
        <header className="at2-nav">
          <Button variant="secondary" iconOnly className="at2-icon at2-back" icon={buttonIcons.arrowLeft} aria-label="Back" onClick={() => turnPage("back", () => setLinesOf(null))} />
          <h2 id={titleId}>Transaction breakdown</h2>
        </header>
        <div className="at2-shell">
          <div className="at2-well">
            {breakdownLines.map((line, index) => (
              <div className="at2-row" key={index}>
                <span>
                  {line.name}
                  {line.note ? <small className="at2-price-note">{line.note}</small> : null}
                </span>
                <span className="at2-value">{line.amount < 0 ? "−" : ""}{formatRupiah(Math.abs(line.amount))}</span>
              </div>
            ))}
            {breakdownLines.some((line) => line.amount < 0) ? (
              <div className="at2-row">
                <span>Total</span>
                <span className="at2-value">{formatRupiah(total)}</span>
              </div>
            ) : null}
          </div>
        </div>
      </>
    );
  }

  const section = (
      <section
        ref={cardRef}
        style={page && height.current ? { height: height.current } : undefined}
        className={page ? "at2 is-pay" : "at2 is-detail"}
        role={preview ? undefined : "dialog"}
        aria-modal={preview ? undefined : "true"}
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
        onPointerDown={preview ? undefined : (event) => { if (!deletingRef.current && !markingRef.current && !event.currentTarget.querySelector(".at2-shell[inert]")) {startSheetDrag(event, () => onCloseRef.current?.());} }}
      >
        {page || <>
        <header className="at2-nav">
          <div className="at2-handle" aria-hidden="true" />
          <h2 id={titleId}>{heading}</h2>
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" disabled={marking} onClick={() => onClose?.()} />
        </header>
        <div className="at2-shell" inert={marking}>
          <div className="at2-amount is-details">
            <span
              className="at2-swatch at2-cat is-lg"
              style={{ "--swatch": logo ? "var(--typography-body)" : paint.color }}
              dangerouslySetInnerHTML={{ __html: logo ? scopeSvg(logo, titleId) : categoryMark(paint.icon, categoryName, paint.color, titleId) }}
            />
            <label className="is-filled">{formatRupiah(total)}</label>
            <span className="at2-amount-name">{categoryLabel}</span>
          </div>
          <div className="at2-well">
            {view.note ? (
              <div className="at2-notes">
                <p>{view.note}</p>
              </div>
            ) : null}
            {type === "TRANSFER" && (!view.name || view.name.startsWith("Transfer: ")) ? null : (
              <div className="at2-title-row">{title || categoryLabel}</div>
            )}
            {breakdown ? (
              <div className="at2-breakdown">
                <div className="at2-breakdown-left">
                  <p>
                    Remaining <strong>{formatRupiah(breakdown.remaining)}</strong>
                    <i aria-hidden="true" />
                    <strong>{breakdown.percent.toFixed(1)}%</strong>
                  </p>
                  <span className="tx-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(breakdown.percent)} aria-label="Remaining">
                    <ProgressBar value={breakdown.percent} level={breakdown.level} />
                  </span>
                </div>
              </div>
            ) : null}
            {type !== "TRANSFER" && !skus.length && breakdownText(view) ? (
              <div className="at2-row">
                <span>Price</span>
                <span className="at2-value">{breakdownText(view)}</span>
              </div>
            ) : null}
            {type !== "TRANSFER" && view.category_l2 ? (
              <div className="at2-row">
                <span>Subcategory</span>
                <span className="at2-value">
                  <span
                    className="at2-swatch"
                    style={{ "--swatch": paint.color }}
                    dangerouslySetInnerHTML={{ __html: categoryMark(paint.icon, categoryName, paint.color, `${titleId}-sub`) }}
                  />
                  {view.category_l2}
                </span>
              </div>
            ) : null}
            {hideAccount && type !== "TRANSFER" ? null : accountRows.map(([label, id]) => (
              <AccountRow key={label} label={label} id={id} wallet={wallets.find((wallet) => wallet.id === id)} />
            ))}
            {fee ? (
              <div className="at2-row">
                <span>{FEE_NAME}</span>
                <span className="at2-value">{formatRupiah(Math.abs(fee.amount))}</span>
              </div>
            ) : null}
            {facts.map((fact) => (
              <div className="at2-row" key={fact.label}>
                <span>{fact.label}</span>
                <span className="at2-value">{fact.value}</span>
              </div>
            ))}
            {hideDate ? null : (
            <div className="at2-row">
              <span>{whenLabel}</span>
              <span className="at2-value">
                <Glyph svg={buttonIcons.calendar} className="at2-chevron" />
                {when || formatDate(view.date)}
              </span>
            </div>
            )}
            {hideTime ? null : (
            <div className="at2-row">
              <span>Time</span>
              <span className="at2-value">
                <Glyph svg={buttonIcons.time} className="at2-chevron" />
                {view.time || "00:00"}
              </span>
            </div>
            )}
            {type !== "INCOME" && people.length ? (
              <div className="at2-row">
                <span>Beneficiary</span>
                <span className="at2-value">
                  <span className="at2-people">
                    {people.slice(0, 2).map((name) => (
                      <PersonMark key={name} />
                    ))}
                  </span>
                  {people.length === 1 ? people[0] : `${people.length} people`}
                </span>
              </div>
            ) : null}
            {breakdownLines.length ? (
              <button type="button" className="at2-row" onClick={() => turnPage("forward", () => setLinesOf(opened.transaction_id))}>
                <span>Transaction breakdown</span>
                <span className="at2-value">
                  {breakdownLines.length} lines
                  <Glyph svg={buttonIcons.arrowRight} className="at2-chevron" />
                </span>
              </button>
            ) : null}
            {canInstall ? (
              <Button variant="secondary" onClick={() => setConverting(true)}>Convert to installment</Button>
            ) : null}
            {plan && !plan.broken ? (
              <Button variant="secondary" onClick={() => setConverting(true)}>Edit installment</Button>
            ) : null}
            {plan?.broken ? <p className="install-hint">This plan can't be edited as a whole because a payment is missing, repeated, or has different items.</p> : null}
          </div>
          {converting ? (
            <InstallmentCard
              row={plan?.row ?? view}
              lines={plan?.lines ?? receipt}
              categories={categories}
              plan={plan}
              onClose={() => setConverting(false)}
              onConfirm={async ({ months }) => {
                await onInstallment(plan?.row ?? view, months, plan?.ids, receipt);
                setConverting(false);
                onClose?.();
              }}
            />
          ) : null}
          <div className="at2-detail-dock">
          {onDone ? (
            <div className="at2-footer">
              <Button variant="primary" className="at2-save" type="button" onClick={() => onDone()}>Done</Button>
            </div>
          ) : (
          <SlideDelete key={opened.transaction_id} busyRef={deletingRef} marking={marking} onDelete={onDelete}>
            <Button variant="secondary" className="at2-detail-edit" icon={buttonIcons.edit} onClick={() => onEdit?.()}>Edit</Button>
            {onShowAll && (categoryName || people.length === 1) ? (
              <Button variant="secondary" className="at2-detail-edit" rightIcon={buttonIcons.arrowRight} aria-label="Show matching transactions" onClick={() => onShowAll({ category: categoryName, person: people.length === 1 ? people[0] : "all" })}>Show all</Button>
            ) : null}
            {onTogglePaid && marking ? <ProcessingButton className="at2-detail-edit">{paid ? "Marking as unpaid" : "Marking as paid"}</ProcessingButton> : null}
            {onTogglePaid && !marking ? (
              <Button variant="secondary" className={paid ? "at2-detail-edit at2-detail-paid" : "at2-detail-edit"} icon={buttonIcons.check} onClick={async () => {
                if (marking) {return;}
                // Opening the payment picker returns nothing, so no "Marking" state for it.
                const saved = onTogglePaid();
                if (!saved?.then) {return;}
                setMarking(true);
                try {await saved;} finally {setMarking(false);}
              }}>{paid ? "Mark as unpaid" : "Mark as paid"}</Button>
            ) : null}
          </SlideDelete>
          )}
          </div>
        </div>
        </>}
      </section>
  );

  if (preview || embedded) {return section;}

  return createPortal(
    <div className={row ? "at2-overlay" : "at2-overlay is-out"} onMouseDown={() => { if (row && !page && !deletingRef.current && !marking) {onClose?.();} }}>
      {section}
    </div>,
    document.body,
  );
}

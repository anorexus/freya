import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./CopyAmount.css";
import { scopeSvg } from "../assets/iconography/index.js";
import bcaMark from "../assets/wallets/bca.svg";
import cashMark from "../assets/wallets/cash.svg";
import gopayMark from "../assets/wallets/gopay.png";
import { netSpend } from "../expense.js";
import { formatRupiah } from "../money.js";
import { accountMarkSvg } from "./accountMark.js";
import { Button, buttonIcons } from "./Button.jsx";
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

function PersonMark({ empty = false }) {
  return (
    <span className={`at2-person${empty ? " is-empty" : ""}`} aria-hidden="true">
      <Glyph svg={buttonIcons.user} className="at2-person-icon" />
    </span>
  );
}

function slideCommit(dx, max) {
  return max > 0 && dx / max >= 0.5;
}
if (slideCommit(49, 100) || !slideCommit(50, 100) || slideCommit(10, 0)) {
  throw new Error("slide commits at the nearer stop");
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

export function draftFromRow(row, beneficiaries = []) {
  const names = String(row?.beneficiary || "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== "self");
  const people = names
    .map((name) => beneficiaries.find((person) => person.name === name)?.id)
    .filter(Boolean);
  const date = row.date;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return {
    transactionId: row.transaction_id,
    rowNumber: row.row_number,
    type: row.type === "INCOME" || row.type === "TRANSFER" ? row.type : "EXPENSE",
    amount: String(Math.round(Math.abs(row.amount || 0))),
    name: row.name || "",
    categoryL1: row.category_l1 || "",
    categoryL2: row.category_l2 || "",
    account: row.wallet_id || "",
    toAccount: "",
    date: `${date.getFullYear()}-${month}-${day}`,
    time: row.time || "",
    notes: row.note || "",
    people,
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

export function TransactionDetails({ row, lines, categories = [], wallets = [], onClose, onDelete, onEdit, preview = false }) {
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  const trackRef = useRef(null);
  onCloseRef.current = onClose;
  const held = useRef(row);
  if (row) {held.current = row;}
  const [present, setPresent] = useState(Boolean(row));
  const [slide, setSlide] = useState(false);
  if (row && !present) {setPresent(true);}
  const slideRow = useRef(row?.transaction_id);
  if (row && slideRow.current !== row.transaction_id) {
    slideRow.current = row.transaction_id;
    if (slide) {setSlide(false);}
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
      if (event.key === "Escape") {onCloseRef.current?.();}
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [present, preview]);

  const view = row || held.current;
  if (preview ? !row : !present || !view) {return null;}

  const receipt = lines?.length ? lines : [view];
  const type = TYPES.some((item) => item.id === view.type) ? view.type : "EXPENSE";
  const categoryName = view.category_l1 || "";
  const paint = categoryPaint(categoryName, categories, type);
  const title = view.name && view.name !== categoryName ? view.name : categoryName;
  const account = wallets.find((wallet) => wallet.id === view.wallet_id);
  const accountMark = account
    ? { id: account.id, icon: account.icon, color: account.color, name: account.name }
    : { id: "unknown", icon: "unknown", color: "", name: view.wallet_id || "Unknown" };
  const categoryLabel = categoryName || (paint.icon === "unknown" ? "Unknown" : "Transaction");
  const people = peopleNames(view.beneficiary);
  const total = shownTotal(view, receipt);
  const skus = receipt.length > 1 ? receipt : [];

  const section = (
      <section
        className="at2 is-detail"
        role={preview ? undefined : "dialog"}
        aria-modal={preview ? undefined : "true"}
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
        onPointerDown={preview ? undefined : (event) => {
          if (event.button) {return;}
          if (!window.matchMedia("(width < 1024px)").matches) {return;}
          if (event.target.closest("input, textarea, select, button")) {return;}
          const card = event.currentTarget;
          const scroller = event.target.closest(".at2-well, .at2-shell");
          if (scroller && scroller.scrollTop > 0) {return;}
          const startY = event.clientY;
          let dragging = false;
          function finish(dismiss) {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", finishUp);
            window.removeEventListener("pointercancel", finishUp);
            if (!dragging) {return;}
            if (dismiss) {
              const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              card.classList.add("is-drag-out");
              card.style.animation = "none";
              const dy = Number(/translateY\(([-\d.]+)px\)/.exec(card.style.transform)?.[1] || 0);
              card.style.transition = reduce ? "opacity 0.2s ease-out" : "transform 0.2s ease-out, opacity 0.2s ease-out";
              if (!reduce) {card.style.transform = `translateY(${Math.max(dy + 48, card.offsetHeight)}px)`;}
              card.style.opacity = "0";
              card.classList.remove("is-dragging");
              onCloseRef.current?.();
              return;
            }
            card.style.animation = "none";
            card.classList.remove("is-dragging");
            card.style.transition = "transform 0.15s ease-out";
            card.style.transform = "";
          }
          function finishUp(pointer) {
            const height = card.getBoundingClientRect().height;
            const dy = pointer.clientY - startY;
            finish(dragging && height > 0 && dy >= height * 0.3);
          }
          function move(pointer) {
            const dy = pointer.clientY - startY;
            if (!dragging) {
              if (dy < -4 || (scroller && scroller.scrollTop > 0)) {
                finish(false);
                return;
              }
              if (dy < 8) {return;}
              dragging = true;
              card.classList.add("is-dragging");
              card.style.transition = "none";
            }
            pointer.preventDefault();
            card.style.transform = `translateY(${dy}px)`;
          }
          window.addEventListener("pointermove", move, { passive: false });
          window.addEventListener("pointerup", finishUp);
          window.addEventListener("pointercancel", finishUp);
        }}
      >
        <header className="at2-nav at2-detail-nav">
          <h2 id={titleId}>Transaction details</h2>
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={() => onClose?.()} />
        </header>
        <div className="at2-shell">
          <div className="at2-handle" aria-hidden="true" />
          <div className="at2-amount is-details">
            <span
              className="at2-swatch at2-cat is-lg"
              style={{ "--swatch": paint.color }}
              dangerouslySetInnerHTML={{ __html: categoryMark(paint.icon, categoryName, paint.color, titleId) }}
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
            {type === "TRANSFER" ? null : (
              <div className="at2-title-row">{title || categoryLabel}</div>
            )}
            {type === "TRANSFER" ? (
              <div className="at2-row">
                <span>Account</span>
                <span className="at2-value">
                  <WalletMark id={accountMark.id} icon={accountMark.icon} color={accountMark.color} />
                  {accountMark.name}
                </span>
              </div>
            ) : (
              <>
                {view.category_l2 ? (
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
                <div className="at2-row">
                  <span>Account</span>
                  <span className="at2-value">
                    <WalletMark id={accountMark.id} icon={accountMark.icon} color={accountMark.color} />
                    {accountMark.name}
                  </span>
                </div>
              </>
            )}
            <div className="at2-row">
              <span>Date</span>
              <span className="at2-value">
                <Glyph svg={buttonIcons.calendar} className="at2-chevron" />
                {formatDate(view.date)}
              </span>
            </div>
            <div className="at2-row">
              <span>Time</span>
              <span className="at2-value">
                <Glyph svg={buttonIcons.time} className="at2-chevron" />
                {view.time || "00:00"}
              </span>
            </div>
            {type === "EXPENSE" && people.length ? (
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
            {type === "EXPENSE" && skus.length ? (
              <>
                <div className="at2-row">
                  <span>Receipt details</span>
                </div>
                {skus.map((line, index) => (
                  <div className="at2-row" key={`${line.transaction_id || "sku"}-${index}`}>
                    <span>{line.name || line.category_l1}</span>
                    <span className="at2-value">{formatRupiah(line.amount)}</span>
                  </div>
                ))}
              </>
            ) : null}
          </div>
          <div className="at2-detail-dock">
          <div className={slide ? "at2-footer at2-detail-actions is-slide" : "at2-footer at2-detail-actions"} ref={(node) => { trackRef.current = node; }}>
            <Button
              variant="nude"
              iconOnly
              className="at2-detail-delete"
              icon={buttonIcons.delete}
              aria-label={slide ? "Slide to delete" : "Delete"}
              onClick={() => { if (!slide) {setSlide(true);} }}
              onPointerDown={slide ? (event) => {
                if (event.button) {return;}
                const thumb = event.currentTarget;
                const track = trackRef.current;
                const startX = event.clientX;
                const max = track ? track.clientWidth - thumb.offsetWidth - 8 : 0;
                let dx = 0;
                track?.classList.add("is-grabbed");
                function move(pointer) {
                  dx = Math.min(max, Math.max(0, pointer.clientX - startX));
                  thumb.style.transform = `translateX(${dx}px) scale(1.06)`;
                  track?.style.setProperty("--slide", String(max ? dx / max : 0));
                }
                function end() {
                  window.removeEventListener("pointermove", move);
                  window.removeEventListener("pointerup", end);
                  window.removeEventListener("pointercancel", end);
                  const commit = slideCommit(dx, max);
                  track?.classList.remove("is-grabbed");
                  track?.classList.add("is-snapping");
                  const dest = commit ? max : 0;
                  thumb.style.transform = `translateX(${dest}px) scale(1)`;
                  track?.style.setProperty("--slide", commit ? "1" : "0");
                  const finish = () => {
                    track?.classList.remove("is-snapping");
                    if (commit) {onDelete?.();}
                    else {thumb.style.transform = "";}
                  };
                  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                  if (reduce || Math.abs(dx - dest) < 1) {finish(); return;}
                  thumb.addEventListener("transitionend", finish, { once: true });
                }
                window.addEventListener("pointermove", move);
                window.addEventListener("pointerup", end);
                window.addEventListener("pointercancel", end);
              } : undefined}
            />
            <div className="at2-detail-slot">
              <p className="at2-slide-label">Slide to delete</p>
              <Button variant="secondary" className="at2-detail-edit" icon={buttonIcons.edit} aria-hidden={slide || undefined} tabIndex={slide ? -1 : undefined} onClick={onEdit}>Edit</Button>
            </div>
          </div>
          </div>
        </div>
      </section>
  );

  if (preview) {return section;}

  return createPortal(
    <div className={row ? "at2-overlay" : "at2-overlay is-out"} onMouseDown={() => { if (row) {onClose?.();} }}>
      {section}
    </div>,
    document.body,
  );
}

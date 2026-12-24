import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { categoryNameError, isLockedCategory, renameType } from "../../../src/data/categoryEdits.ts";
import { arrowLeft, arrowRight, category as categoryGlyph, scopeSvg } from "../assets/iconography/index.js";
import { startSheetDrag } from "../sheetDrag.js";
import { startSwipeBack } from "../swipeBack.js";
import { Button, buttonIcons } from "./Button.jsx";
import { Choice } from "./IncomeCard.jsx";
import { SlideDelete } from "./SlideDelete.jsx";
import { CATEGORY_ICONS, categoryMark } from "./TransactionListCard.jsx";
import "./Dashboard.css";
import "./Settings.css";
import "./Categories.css";

const TABS = [["EXPENSE", "Expense", buttonIcons.expense], ["INCOME", "Income", buttonIcons.income]];

/** Token name and label of every palette in tokens.css. */
const HUES = [
  ["red", "Red"], ["pink", "Pink"], ["purple", "Purple"], ["deeppurple", "Deep purple"],
  ["indigo", "Indigo"], ["blue", "Blue"], ["lightblue", "Light blue"], ["cyan", "Cyan"],
  ["teal", "Teal"], ["green", "Green"], ["lightgreen", "Light green"], ["lime", "Lime"],
  ["yellow", "Yellow"], ["amber", "Amber"], ["orange", "Orange"], ["deeporange", "Deep orange"],
  ["brown", "Brown"], ["bluegrey", "Blue grey"], ["neutral", "Grey"],
];
const SHADES = Array.from({ length: 16 }, (_, index) => index * 10);

/** The sheet stores hex, so a picked token is saved as its value. */
const tokenHex = (hue, shade) => getComputedStyle(document.documentElement).getPropertyValue(`--${hue}-${shade}`).trim().toUpperCase();

function Mark({ icon, name, color, uid, bare = false }) {
  return <span className={bare ? "cat-mark is-bare" : "cat-mark tx-mark"} style={{ "--tx": color }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: categoryMark(icon, name, color, uid) }} />;
}

/** One of a pair: opening one closes the other, so the sheet keeps its height. */
function Panel({ label, open, onToggle, children }) {
  const uid = useId().replaceAll(":", "");
  return (
    <section className={open ? "cat-panel is-open" : "cat-panel"}>
      <button type="button" className="cat-panel-head" aria-expanded={open} aria-controls={`${uid}-body`} onClick={onToggle}>
        {label}
        <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(buttonIcons.arrowDown, `${uid}-chevron`) }} />
      </button>
      <div className="cat-panel-body" id={`${uid}-body`}>{children}</div>
    </section>
  );
}

function CategorySheet({ previous, initialType, categories, used, onSave, onClose }) {
  const uid = useId().replaceAll(":", "");
  const [type, setType] = useState(previous?.type ?? initialType);
  const [name, setName] = useState(previous?.l1 ?? "");
  const [icon, setIcon] = useState(previous?.icon ?? "expense");
  const [color, setColor] = useState(() => previous?.color ?? tokenHex("blue", 50));
  const [panel, setPanel] = useState("icon");
  // The hue whose shades are showing, and the one to focus again on the way back.
  const [hue, setHue] = useState("");
  const [lastHue, setLastHue] = useState("");
  const [glyph] = useState(() => tokenHex("neutral", 20));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [out, setOut] = useState(false);
  const deletingRef = useRef(false);
  const locked = previous ? isLockedCategory(previous.l1) : false;
  const close = () => { if (!busy) {setOut(true);} };

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") {close();}
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  async function send(next) {
    setBusy(true);
    setError("");
    try {
      await onSave(previous, next);
      setOut(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn't save the category. Try again.");
      // Deleting slides back when it fails.
      if (!next) {throw failure;}
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const problem = locked ? "" : categoryNameError(name, type, categories, previous);
    if (problem) {setError(problem); return;}
    send({ type, l1: locked ? previous.l1 : name.trim(), icon, color });
  }

  const saveButton = <Button className="at2-save" variant="primary" type="submit" icon={previous ? buttonIcons.check : buttonIcons.addOutline} disabled={busy}>{busy ? "Saving…" : previous ? "Save" : "Add category"}</Button>;

  return createPortal(
    <div className={`at2-overlay${out ? " is-out" : ""}`} onMouseDown={close} onAnimationEnd={(event) => { if (out && event.target.classList.contains("at2")) {onClose();} }}>
      <section className="at2 is-install" role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} onMouseDown={(event) => event.stopPropagation()} onPointerDown={(event) => { if (!busy) {startSheetDrag(event, () => { setOut(true); window.setTimeout(onClose, 200); });} }}>
        <header className="at2-nav">
          <div className="at2-handle" aria-hidden="true" />
          <h2 id={`${uid}-title`}>{previous ? "Edit category" : "New category"}</h2>
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={close} />
        </header>
        <form className="at2-shell is-form cat-form" onSubmit={submit}>
          <Choice label="Type" options={TABS} value={type} onChange={(next) => { setType(next); setError(""); }} disabled={locked} />
          <div className="cat-name">
            <Mark icon={icon} name={name} color={color} uid={`${uid}-preview`} />
            <label>
              <input aria-label="Category name" placeholder="Category name" value={name} maxLength={40} disabled={locked} autoFocus={!previous} onChange={(event) => { setName(event.target.value); setError(""); }} />
              {locked ? null : <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(buttonIcons.edit, `${uid}-edit`) }} />}
            </label>
          </div>
          {locked ? <p className="cat-note">Freya uses this name, so its name and type can't change and it can't be deleted.</p> : null}
          <div className="cat-panels">
            <Panel label="Icon" open={panel === "icon"} onToggle={() => setPanel(panel === "icon" ? "color" : "icon")}>
              <div className="cat-icons" role="group" aria-label="Icon">
                {CATEGORY_ICONS.map((key) => (
                  <button type="button" key={key} className="cat-pick" aria-label={key.replaceAll("_", " ")} aria-pressed={key === icon} onClick={() => setIcon(key)}>
                    <Mark bare icon={key} name="" color={glyph} uid={`${uid}-${key}`} />
                  </button>
                ))}
              </div>
            </Panel>
            <Panel label="Color" open={panel === "color"} onToggle={() => setPanel(panel === "color" ? "icon" : "color")}>
              <div className="cat-colors" role="group" aria-label={hue ? `${HUES.find(([id]) => id === hue)[1]} shades` : "Color"} key={hue}>
                {hue ? (
                  <>
                    <button type="button" className="cat-color" autoFocus onClick={() => setHue("")}>
                      <span className="cat-swatch is-back" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, `${uid}-hues`) }} />
                      Back
                    </button>
                    {SHADES.map((shade) => {
                      const value = tokenHex(hue, shade);
                      return (
                        <button type="button" key={shade} className="cat-color" aria-pressed={value === color.toUpperCase()} onClick={() => setColor(value)}>
                          <span className="cat-swatch" style={{ background: value }} />
                          {shade}
                        </button>
                      );
                    })}
                  </>
                ) : HUES.map(([id, label]) => (
                  <button type="button" key={id} className={SHADES.some((shade) => tokenHex(id, shade) === color.toUpperCase()) ? "cat-color is-on" : "cat-color"} autoFocus={id === lastHue} onClick={() => { setHue(id); setLastHue(id); }}>
                    <span className="cat-swatch" style={{ background: `var(--${id}-50)` }} />
                    {label}
                  </button>
                ))}
              </div>
            </Panel>
          </div>
          {error ? <p className="cat-error" role="alert">{error}</p> : null}
          {previous && type !== previous.type && !confirming ? (
            <p className="cat-note" role="status">
              New {type === "INCOME" ? "income" : "expenses"} can use this category.
              {used ? ` Its ${used} past transaction${used === 1 ? " stays" : "s stay"} as ${used === 1 ? "it is" : "they are"}, so your balances don't change.` : ""}
              {type === "INCOME" ? " Any budget on it stops counting." : ""}
            </p>
          ) : null}
          {confirming ? (
            <p className="cat-note" role="alert">
              {used ? `${used} transaction${used === 1 ? " keeps" : "s keep"} the name “${previous.l1}” and will show an unknown icon.` : "No transactions use this category."}
              {previous.l2.length ? " Its subcategories are deleted too." : ""} Budgets and plans keep the name.
            </p>
          ) : null}
          {previous && !locked ? (
            <SlideDelete className="cat-actions" busyRef={deletingRef} onDelete={() => send(null)} onSlideChange={setConfirming}>{saveButton}</SlideDelete>
          ) : <div className="at2-footer cat-actions">{saveButton}</div>}
        </form>
      </section>
    </div>,
    document.body,
  );
}

/** @param {{ onBack?: (how?: { still?: boolean }) => void, categories: import("../../../src/data/categories.ts").CategoryOption[], transactions?: { type: string, categoryL1: string }[], canWrite?: boolean, onSave: (previous: any, next: any) => Promise<void> }} props */
export function CategoriesPage({ onBack, categories, transactions = [], canWrite = false, onSave }) {
  const uid = useId().replaceAll(":", "");
  // null: closed. { previous: null }: adding.
  const [editing, setEditing] = useState(null);
  const [tab, setTab] = useState("EXPENSE");
  const counts = new Map();
  for (const row of transactions) {
    for (const key of [row.categoryL1, `${row.type}\0${row.categoryL1}`]) {counts.set(key, (counts.get(key) ?? 0) + 1);}
  }
  const used = (item) => counts.get(renameType(item, categories) ? `${item.type}\0${item.l1}` : item.l1) ?? 0;

  return (
    <main className="dash is-categories" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined}>
      <header className="dash-bar">
        <h1 className="dash-title">
          {onBack ? (
            <button type="button" className="plan-back" aria-label="Back" onClick={() => onBack()}>
              <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, `${uid}-back`) }} />
            </button>
          ) : null}
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(categoryGlyph, `${uid}-title`) }} />
          Categories
        </h1>
        <Button className="cat-add" variant="secondary" icon={buttonIcons.addOutline} disabled={!canWrite} onClick={() => setEditing({ previous: null })}>Add category</Button>
      </header>
      <div className="dash-content">
        <section className="tx-card cat-card" aria-label="Categories">
          <Choice label="Category type" options={TABS} value={tab} onChange={setTab} />
          <div className="tx-list cat-list" key={tab}>
            {categories.filter((item) => item.type === tab).map((item, index) => (
              <button type="button" className="tx-row cat-row" key={item.l1} disabled={!canWrite} onClick={() => setEditing({ previous: item })}>
                <Mark icon={item.icon} name={item.l1} color={item.color} uid={`${uid}-${tab}-${index}`} />
                <span className="cat-text">
                  {item.l1}
                  <small>{[`${used(item)} transaction${used(item) === 1 ? "" : "s"}`, ...item.l2].join(" · ")}</small>
                </span>
                <span className="set-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowRight, `${uid}-${tab}-${index}-go`) }} />
              </button>
            ))}
          </div>
        </section>
      </div>
      {editing ? (
        <CategorySheet key={editing.previous ? `${editing.previous.type}-${editing.previous.l1}` : "new"} previous={editing.previous} initialType={tab} categories={categories} used={editing.previous ? used(editing.previous) : 0} onSave={async (previous, next) => { await onSave(previous, next); if (next) {setTab(next.type);} }} onClose={() => setEditing(null)} />
      ) : null}
    </main>
  );
}

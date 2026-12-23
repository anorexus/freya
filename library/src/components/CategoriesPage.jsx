import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { categoryNameError, isLockedCategory } from "../../../src/data/categoryEdits.ts";
import { arrowRight, category as categoryGlyph, scopeSvg } from "../assets/iconography/index.js";
import { startSwipeBack } from "../swipeBack.js";
import { Button, buttonIcons } from "./Button.jsx";
import { CATEGORY_ICONS, categoryMark } from "./TransactionListCard.jsx";
import "./Dashboard.css";
import "./Settings.css";
import "./Categories.css";

const GROUPS = [{ type: "EXPENSE", label: "Expense" }, { type: "INCOME", label: "Income" }];

function Mark({ icon, name, color, uid }) {
  return <span className="cat-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: categoryMark(icon, name, color, uid) }} />;
}

function CategorySheet({ previous, categories, used, onSave, onClose }) {
  const uid = useId().replaceAll(":", "");
  const [type, setType] = useState(previous?.type ?? "EXPENSE");
  const [name, setName] = useState(previous?.l1 ?? "");
  const [icon, setIcon] = useState(previous?.icon ?? "expense");
  const colors = [...new Set([previous?.color, ...categories.map((item) => item.color)].filter(Boolean))];
  const [color, setColor] = useState(previous?.color ?? colors[0] ?? "#9E9E9E");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [out, setOut] = useState(false);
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
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const problem = locked ? "" : categoryNameError(name, type, categories, previous?.l1);
    if (problem) {setError(problem); return;}
    send({ type, l1: locked ? previous.l1 : name.trim(), icon, color });
  }

  return createPortal(
    <div className={`at2-overlay${out ? " is-out" : ""}`} onMouseDown={close} onAnimationEnd={(event) => { if (out && event.target.classList.contains("at2")) {onClose();} }}>
      <section className="at2 is-install" role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} onMouseDown={(event) => event.stopPropagation()}>
        <header className="at2-nav">
          <h2 id={`${uid}-title`}>{previous ? "Edit category" : "New category"}</h2>
          <Button variant="secondary" iconOnly className="at2-icon at2-close" icon={buttonIcons.closeBasic} aria-label="Close" onClick={close} />
        </header>
        <form className="at2-shell is-form cat-form" onSubmit={submit}>
          {previous ? null : (
            <div className="cat-types" role="group" aria-label="Type">
              {GROUPS.map((group) => (
                <Button key={group.type} variant={type === group.type ? "primary" : "secondary"} aria-pressed={type === group.type} onClick={() => setType(group.type)}>{group.label}</Button>
              ))}
            </div>
          )}
          <div className="cat-name">
            <Mark icon={icon} name={name} color={color} uid={`${uid}-preview`} />
            <input aria-label="Category name" placeholder="Category name" value={name} maxLength={40} disabled={locked} autoFocus={!previous} onChange={(event) => { setName(event.target.value); setError(""); }} />
          </div>
          {locked ? <p className="cat-note">Freya uses this name, so it can't be renamed or deleted.</p> : null}
          <fieldset className="cat-picks">
            <legend>Icon</legend>
            {CATEGORY_ICONS.map((key) => (
              <button type="button" key={key} className="cat-pick" aria-label={key.replaceAll("_", " ")} aria-pressed={key === icon} onClick={() => setIcon(key)}>
                <Mark icon={key} name="" color={color} uid={`${uid}-${key}`} />
              </button>
            ))}
          </fieldset>
          <fieldset className="cat-picks">
            <legend>Colour</legend>
            {colors.map((value) => (
              <button type="button" key={value} className="cat-pick is-color" aria-label={`Colour ${value}`} aria-pressed={value === color} onClick={() => setColor(value)}>
                <span style={{ background: value }} />
              </button>
            ))}
          </fieldset>
          {error ? <p className="cat-error" role="alert">{error}</p> : null}
          {confirming ? (
            <p className="cat-note" role="alert">
              {used ? `${used} transaction${used === 1 ? " keeps" : "s keep"} the name “${previous.l1}” and will show an unknown icon.` : "No transactions use this category."}
              {previous.l2.length ? " Its subcategories are deleted too." : ""} Budgets and plans keep the name.
            </p>
          ) : null}
          <div className="cat-actions">
            {previous && !locked ? (
              <Button variant="secondary" icon={buttonIcons.delete} disabled={busy} onClick={() => (confirming ? send(null) : setConfirming(true))}>
                {confirming ? "Confirm delete" : "Delete"}
              </Button>
            ) : null}
            <Button variant="primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

/** @param {{ onMenu?: () => void, onBack?: (how?: { still?: boolean }) => void, categories: import("../../../src/data/categories.ts").CategoryOption[], transactions?: { type: string, categoryL1: string }[], canWrite?: boolean, onSave: (previous: any, next: any) => Promise<void> }} props */
export function CategoriesPage({ onMenu, onBack, categories, transactions = [], canWrite = false, onSave }) {
  const uid = useId().replaceAll(":", "");
  // null: closed. { previous: null }: adding.
  const [editing, setEditing] = useState(null);
  const counts = new Map();
  for (const row of transactions) {
    const key = `${row.type}\0${row.categoryL1}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const used = (item) => counts.get(`${item.type}\0${item.l1}`) ?? 0;

  return (
    <main className="dash is-categories" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined}>
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(categoryGlyph, `${uid}-title`) }} />
          Categories
        </h1>
        <Button className="cat-add" variant="primary" icon={buttonIcons.addOutline} disabled={!canWrite} onClick={() => setEditing({ previous: null })}>Add category</Button>
        {onBack ? <Button variant="secondary" onClick={() => onBack()}>Settings</Button> : null}
      </header>
      <div className="dash-content">
        {GROUPS.map((group) => (
          <section className="set-card" key={group.type}>
            <h2>{group.label}</h2>
            <div className="set-sheet cat-list">
              {categories.filter((item) => item.type === group.type).map((item, index) => (
                <button type="button" className="set-row cat-row" key={item.l1} disabled={!canWrite} onClick={() => setEditing({ previous: item })}>
                  <Mark icon={item.icon} name={item.l1} color={item.color} uid={`${uid}-${group.type}-${index}`} />
                  <span className="set-text">
                    {item.l1}
                    <small>{[`${used(item)} transaction${used(item) === 1 ? "" : "s"}`, ...item.l2].join(" · ")}</small>
                  </span>
                  <span className="set-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(arrowRight, `${uid}-${group.type}-${index}-go`) }} />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {editing ? (
        <CategorySheet key={editing.previous ? `${editing.previous.type}-${editing.previous.l1}` : "new"} previous={editing.previous} categories={categories} used={editing.previous ? used(editing.previous) : 0} onSave={onSave} onClose={() => setEditing(null)} />
      ) : null}
    </main>
  );
}

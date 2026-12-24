import { useId, useRef, useState } from "react";
import { buildDrafts, storedRow, toCsv } from "../../../src/import/drafts.ts";
import { parseStatement } from "../../../src/import/parsers.ts";
import { readPdf } from "../../../src/import/readPdf.ts";
import { arrowLeft, importStatements, scopeSvg } from "../assets/iconography/index.js";
import { Checkbox } from "./AddTransactionCardV2.jsx";
import { Button, buttonIcons } from "./Button.jsx";
import { Notification } from "./Notification.jsx";
import { Pill } from "./Pill.jsx";
import { startSwipeBack } from "../swipeBack.js";
import "./Dashboard.css";
import "./ImportPage.css";

function categoryOptions(categories) {
  return categories.flatMap((item) => ["", ...item.l2].map((l2) => ({
    value: `${item.type}|${item.l1}|${l2}`,
    label: l2 ? `${item.l1} · ${l2}` : item.l1,
    type: item.type,
  })));
}

const ready = (row) => Boolean(row.category_l1 && row.wallet_id && Number(row.amount));

/** @param {{
 *   onBack?: (how?: { still?: boolean }) => void,
 *   rows?: import("../../../src/import/drafts.ts").Known[],
 *   categories?: import("../../../src/data/categories.ts").CategoryOption[],
 *   wallets?: import("../../../src/data/wallets.ts").WalletOption[],
 *   canWrite?: boolean,
 *   onWrite: (rows: import("../../../src/domain/types.ts").StoredRow[]) => Promise<void>,
 * }} props */
export function ImportPage({ onBack, rows: known = [], categories = [], wallets = [], canWrite = false, onWrite }) {
  const iconUid = useId().replaceAll(":", "");
  const input = useRef(null);
  const [files, setFiles] = useState([]);
  const [matchGopay, setMatchGopay] = useState(true);
  const [base, setBase] = useState([]);
  const [edits, setEdits] = useState({});
  const [done, setDone] = useState(() => new Set());
  const [errors, setErrors] = useState([]);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  // Drafts are built only on these two actions, so a background sync can't reshuffle ids mid-review.
  function rebuild(nextFiles, match) {
    setFiles(nextFiles);
    setMatchGopay(match);
    setBase(buildDrafts(nextFiles, { categories, wallets, known, matchGopay: match }));
  }

  async function add(list) {
    setBusy(true);
    setSaved("");
    const next = [...files];
    const failed = [];
    for (const file of list) {
      try {
        const statement = parseStatement(await readPdf(file));
        const at = next.findIndex((item) => item.name === file.name);
        next.splice(at < 0 ? next.length : at, at < 0 ? 0 : 1, { name: file.name, statement });
      } catch (error) {
        failed.push(`${file.name}: ${error instanceof Error ? error.message : "Couldn't read it."}`);
      }
    }
    setErrors(failed);
    rebuild(next, matchGopay);
    setBusy(false);
  }

  // Also stops a file dropped beside the zone from replacing the app with the PDF.
  function drag(event) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    const inside = Boolean(event.target.closest(".imp-drop")) && !busy;
    event.dataTransfer.dropEffect = inside ? "copy" : "none";
    setOver(inside);
  }

  function drop(event) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    setOver(false);
    if (event.target.closest(".imp-drop") && !busy) void add([...event.dataTransfer.files]);
  }

  const drafts = base.filter((row) => !done.has(row.key)).map((row) => ({ ...row, ...edits[row.key] }));
  const picked = drafts.filter((row) => row.include);
  const unfinished = picked.filter((row) => !ready(row)).length;
  const options = categoryOptions(categories);

  const patch = (key, next) => setEdits((current) => ({ ...current, [key]: { ...current[key], ...next } }));

  function chooseCategory(row, value) {
    const [type, l1, l2] = value.split("|");
    // Rows with the same description that still have no category follow along.
    const targets = drafts.filter((other) => other.key === row.key || (!other.category_l1 && other.item_name === row.item_name));
    setEdits((current) => {
      const next = { ...current };
      for (const other of targets) {
        const size = Math.abs(Number(other.amount));
        const amount = type === "EXPENSE" ? -size : type === "INCOME" ? size : Number(other.amount);
        next[other.key] = { ...next[other.key], type, category_l1: l1 ?? "", category_l2: l2 ?? "", amount: String(amount) };
      }
      return next;
    });
  }

  function exportCsv() {
    const url = URL.createObjectURL(new Blob([toCsv(picked.map(storedRow))], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "freya-transactions.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function write() {
    setBusy(true);
    setErrors([]);
    try {
      await onWrite(picked.map(storedRow));
      setDone((current) => new Set([...current, ...picked.map((row) => row.key)]));
      setSaved(`${picked.length} ${picked.length === 1 ? "row" : "rows"} added to your ledger.`);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Couldn't write to the ledger. Try again."]);
    }
    setBusy(false);
  }

  return (
    <main className="dash imp-screen" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined} onDragOver={drag} onDrop={drop} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(false); }}>
      <header className="dash-bar">
        <h1 className="dash-title">
          {onBack ? (
            <button type="button" className="plan-back" aria-label="Back" onClick={() => onBack()}>
              <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, `${iconUid}-back`) }} />
            </button>
          ) : null}
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(importStatements, iconUid) }} />
          Import statements
        </h1>
      </header>
      <div className="dash-content">
        <section className="imp-card imp-intake">
          <input ref={input} type="file" accept="application/pdf" multiple hidden onChange={(event) => { void add([...event.target.files]); event.target.value = ""; }} />
          <button type="button" className={over ? "imp-drop is-over" : "imp-drop"} disabled={busy} aria-describedby={`${iconUid}-note`} onClick={() => input.current?.click()}>
            <span className="imp-drop-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scopeSvg(importStatements, `${iconUid}drop`) }} />
            <span className="imp-drop-title">{busy ? "Reading…" : "Drop PDFs here"}</span>
            <span className="imp-drop-hint">or click to choose files</span>
          </button>
          <p className="imp-note" id={`${iconUid}-note`}>GoPay, BCA, BSI, Jago or Jenius statements. Read in your browser, never uploaded.</p>
          <button type="button" role="checkbox" aria-checked={matchGopay} className="imp-check" onClick={() => rebuild(files, !matchGopay)}>
            <Checkbox checked={matchGopay} />
            <span>Match GoPay card payments with the card statement</span>
          </button>
          {files.map((file) => (
            <p className="imp-file" key={file.name}>
              <span>{file.name}</span>
              <Pill>{file.statement.bank}</Pill>
              <Pill tone={file.statement.problems.length ? "warning" : "positive"}>{file.statement.problems.length ? "Check totals" : "Totals match"}</Pill>
              {file.statement.problems.map((problem) => <span className="imp-problem" key={problem}>{problem}</span>)}
            </p>
          ))}
        </section>
        {errors.map((message) => <Notification key={message} tone="notice" title="Import problem">{message}</Notification>)}
        {saved ? <Notification key={saved} title="Saved">{saved}</Notification> : null}
        {drafts.length ? (
          <section className="imp-card">
            <div className="imp-actions">
              <p className="imp-copy">{picked.length} of {drafts.length} rows selected{unfinished ? `. ${unfinished} still need a category or account.` : "."}</p>
              <Button variant="secondary" disabled={!picked.length} onClick={exportCsv}>Export CSV</Button>
              <Button variant="primary" disabled={!canWrite || busy || !picked.length || unfinished > 0} onClick={write}>Write to ledger</Button>
            </div>
            <ul className="imp-rows">
              {drafts.map((row) => (
                <li className={row.include ? "imp-row" : "imp-row is-off"} key={row.key}>
                  <button type="button" role="checkbox" aria-checked={row.include} aria-label={`Include ${row.item_name}`} className="imp-check" onClick={() => patch(row.key, { include: !row.include })}>
                    <Checkbox checked={row.include} />
                  </button>
                  <span className="imp-date">{row.date}</span>
                  <input className="imp-field imp-name" aria-label="Description" value={row.item_name} onChange={(event) => patch(row.key, { item_name: event.target.value })} />
                  <input className="imp-field imp-amount" aria-label="Amount" inputMode="numeric" value={row.amount} onChange={(event) => patch(row.key, { amount: event.target.value.replace(/[^\d-]/g, "") })} />
                  <select className="imp-field" aria-label="Category" value={row.category_l1 ? `${row.type}|${row.category_l1}|${row.category_l2}` : ""} onChange={(event) => chooseCategory(row, event.target.value)}>
                    <option value="">Choose category</option>
                    {["EXPENSE", "INCOME", "TRANSFER"].map((type) => (
                      <optgroup key={type} label={type}>
                        {options.filter((option) => option.type === type).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  <select className="imp-field" aria-label="Account" value={row.wallet_id} onChange={(event) => patch(row.key, { wallet_id: event.target.value })}>
                    <option value="">Choose account</option>
                    {wallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
                  </select>
                  {row.flag ? <Pill className="imp-flag" tone="warning">{row.flag}</Pill> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  );
}

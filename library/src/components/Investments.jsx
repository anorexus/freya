import { useState } from "react";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import "./Accounts.css";
import "./Investments.css";

const totalGain = (row) => row.gainHeld + row.gainSold + row.dividends;
const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);

function Gain({ amount }) {
  const tone = Math.round(amount) > 0 ? "is-gain" : Math.round(amount) < 0 ? "is-loss" : "";
  return <span className={`inv-gain ${tone}`}>{formatSignedRupiah(amount)}</span>;
}

/** Value and gain by category, then asset, then app. Separate from the accounts total, so it never adds to liquidity. */
export function Investments({ investments = [] }) {
  const [open, setOpen] = useState("");
  if (!investments.length) {return null;}
  const categories = [...new Set(investments.map((row) => row.category))]
    .map((name) => ({ name, rows: investments.filter((row) => row.category === name) }))
    .sort((a, b) => sum(b.rows, (row) => row.value) - sum(a.rows, (row) => row.value));

  return (
    <article className="acct-card">
      <header className="acct-head inv-head">
        <h2>Investments</h2>
        <span className="inv-side">
          <span className="acct-balance">{formatRupiah(sum(investments, (row) => row.value))}</span>
          <Gain amount={sum(investments, totalGain)} />
        </span>
      </header>
      <ul className="acct-rows">
        {categories.map(({ name, rows }) => {
          const held = rows.filter((row) => row.units !== 0).sort((a, b) => b.value - a.value);
          const past = sum(rows, (row) => row.gainSold + row.dividends);
          const expanded = open === name;
          return (
            <li key={name}>
              <button type="button" className="acct-row" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : name)}>
                <span className="acct-copy">
                  <span className="acct-name">{name}</span>
                  <span className="acct-type">{held.length ? held.map((row) => row.asset).join(", ") : "Nothing held now"}</span>
                </span>
                <span className="inv-side">
                  <span className="acct-balance">{formatRupiah(sum(rows, (row) => row.value))}</span>
                  <Gain amount={sum(rows, totalGain)} />
                </span>
              </button>
              {expanded ? (
                <ul className="inv-assets">
                  {held.map((row) => (
                    <li key={row.id}>
                      <span className="acct-copy">
                        <span className="inv-asset">{row.asset}</span>
                        <span className="acct-type">{row.app}<span className="acct-dot" />{row.units.toLocaleString("en-US", { maximumFractionDigits: 6 })} {row.unit}</span>
                      </span>
                      <span className="inv-side">
                        <span className="acct-balance">{formatRupiah(row.value)}</span>
                        <Gain amount={row.gainHeld} />
                      </span>
                    </li>
                  ))}
                  <li>
                    <span className="acct-copy">
                      <span className="inv-asset">Sales and dividends</span>
                      <span className="acct-type">Gain already made</span>
                    </span>
                    <Gain amount={past} />
                  </li>
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </article>
  );
}

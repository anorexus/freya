import { useState } from "react";
import { availableLiquidity, countsTowardLiquidity, formatRupiah } from "../money.js";
import { Button, buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import "./AffordPage.css";

function verdict(after, free) {
  if (after < 0) {return { tone: "negative", pill: "No", title: "Not without cutting into your plans" };}
  if (after < free * 0.25) {return { tone: "warning", pill: "Tight", title: "You can, but it leaves little" };}
  return { tone: "positive", pill: "Yes", title: "You can, with room to spare" };
}

function Row({ name, status, amount }) {
  return (
    <li>
      <span>{name}</span>
      <b>{status ?? formatRupiah(amount)}</b>
    </li>
  );
}

/** "Can I afford it?" Tests one purchase against safe to spend before anything is logged. */
export function AffordPage({ cash, wallets = [], onBack, onAddToPlan }) {
  const [amountText, setAmountText] = useState("");
  const [name, setName] = useState("");
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const amount = Number(amountText) || 0;
  const wallet = wallets.find((item) => item.id === walletId) ?? wallets[0];
  const onCard = wallet ? !countsTowardLiquidity(wallet) : false;
  const cashNow = availableLiquidity(wallets.filter(countsTowardLiquidity));
  const free = cashNow - cash.reserved;
  // A card purchase leaves cash alone today; it lands on the next statement.
  const after = onCard ? free : free - amount;
  const result = verdict(after, free);
  const planned = cash.reserved > 0 ? Math.min(100, (cash.reserved / (Math.max(0, free) + cash.reserved)) * 100) : 0;
  const buy = free > 0 ? Math.min(100, (amount / free) * 100) : 0;

  return (
    <main className="dash af">
      <header className="dash-bar">
        <h1 className="dash-title af-title">
          <Button variant="secondary" iconOnly icon={buttonIcons.arrowLeft} aria-label="Back" onClick={onBack} />
          Can I afford it?
        </h1>
      </header>
      <div className="dash-content af-content">
        <section className="af-card">
          <label className="af-field">
            <span>Amount</span>
            <input
              className="af-amount"
              inputMode="numeric"
              placeholder="Rp 0"
              value={amount ? formatRupiah(amount).replace("Rp", "Rp ") : ""}
              onChange={(event) => setAmountText(event.target.value.replaceAll(/\D/g, "").slice(0, 12))}
            />
          </label>
          <label className="af-field">
            <span>What for (optional)</span>
            <input className="af-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
          </label>
        </section>

        <section className="af-card" aria-label="Pay with">
          <p className="af-caption">Pay with</p>
          <div className="af-wallets" role="radiogroup">
            {wallets.map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={item.id === wallet?.id} className="af-chip" onClick={() => setWalletId(item.id)}>
                {item.name}
              </button>
            ))}
          </div>
        </section>

        <section className="af-result" aria-live="polite">
          <div className="af-head">
            <Pill tone={result.tone}>{result.pill}</Pill>
            <h2>{result.title}</h2>
          </div>
          <p className="af-figures">
            <s>{formatRupiah(free)}</s>
            <b><CopyAmount>{formatRupiah(after)}</CopyAmount></b>
            <span>safe to spend</span>
          </p>
          <div className="af-track" role="img" aria-label={`Planned ${planned.toFixed(0)} percent, this purchase ${buy.toFixed(0)} percent`}>
            <i className="af-planned" style={{ width: `${planned}%` }} />
            <i className="af-buy" style={{ width: `${onCard ? 0 : Math.min(buy, 100 - planned)}%` }} />
          </div>
          <p className="af-legend"><span className="is-planned">Planned</span><span className="is-buy">This purchase</span></p>
        </section>

        <ul className="af-card af-rows">
          <Row name="Budgets and allowances" status="still reserved" amount={cash.categoryOpen + cash.allowanceOpen} />
          <Row name="Bills and plans" status="still covered" amount={cash.recurringUnpaid + cash.plansUnpaid} />
          <Row name="Cash across accounts" amount={cashNow} />
        </ul>

        {onCard ? (
          <p className="af-note">
            On {wallet.name}: safe to spend today stays {formatRupiah(free)}, but {formatRupiah(amount)} lands on the next statement.
          </p>
        ) : null}

        <div className="af-actions">
          {onAddToPlan ? (
            <Button variant="primary" disabled={!amount} onClick={() => onAddToPlan({ name, amount, walletId: wallet?.id ?? "" })}>Add to plan</Button>
          ) : null}
          <Button variant="secondary" onClick={onBack}>Close</Button>
        </div>
      </div>
    </main>
  );
}

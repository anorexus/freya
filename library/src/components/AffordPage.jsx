import { useId, useState } from "react";
import { arrowLeft, scopeSvg } from "../assets/iconography/index.js";
import { countsTowardLiquidity, formatRupiah, freeToSpend, isSavings } from "../money.js";
import { startSwipeBack } from "../swipeBack.js";
import { Button } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import "./Planner.css";
import "./AffordPage.css";

/** Sub-page bar with the planner's bare back arrow. */
export function SubpageBar({ title, onBack }) {
  const uid = useId().replaceAll(":", "");
  return (
    <header className="dash-bar">
      <h1 className="dash-title af-title">
        <button type="button" className="plan-back" aria-label="Back" onClick={onBack}>
          <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, uid) }} />
        </button>
        {title}
      </h1>
    </header>
  );
}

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

/** "Can I afford it?" Tests one purchase against what is free to spend before anything is logged. */
export function AffordPage({ cash, wallets = [], withSavings = false, onBack, onAddToPlan }) {
  const [amountText, setAmountText] = useState("");
  const [name, setName] = useState("");
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const amount = Number(amountText) || 0;
  const wallet = wallets.find((item) => item.id === walletId) ?? wallets[0];
  const onCard = wallet ? !countsTowardLiquidity(wallet) : false;
  const { cash: everyday, savings, debt, free } = freeToSpend(wallets, cash.reserved, withSavings);
  // A card purchase adds to the debt, so it lowers what is left like a cash one.
  const after = free - amount;
  const result = verdict(after, free);
  const held = debt + cash.reserved;
  const planned = held > 0 ? Math.min(100, (held / (Math.max(0, free) + held)) * 100) : 0;
  const buy = free > 0 ? Math.min(100, (amount / free) * 100) : 0;

  return (
    <main className="dash af" onPointerDown={(event) => startSwipeBack(event, onBack)}>
      <SubpageBar title="Can I afford it?" onBack={onBack} />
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
            <span>free to spend</span>
          </p>
          <div className="af-track" role="img" aria-label={`Set aside ${planned.toFixed(0)} percent, this purchase ${buy.toFixed(0)} percent`}>
            <i className="af-planned" style={{ width: `${planned}%` }} />
            <i className="af-buy" style={{ width: `${Math.min(buy, 100 - planned)}%` }} />
          </div>
          <p className="af-legend"><span className="is-planned">Set aside</span><span className="is-buy">This purchase</span></p>
        </section>

        <ul className="af-card af-rows">
          <Row name="Budgets and allowances" status="still reserved" amount={cash.categoryRemaining + cash.allowanceRemaining} />
          <Row name="Bills and plans" status="still covered" amount={cash.recurringUnpaid + cash.plansUnpaid} />
          {debt > 0 ? <Row name="Card debt" amount={debt} /> : null}
          <Row name="Cash" amount={everyday} />
          {withSavings && savings !== 0 ? <Row name="Savings" amount={savings} /> : null}
        </ul>

        {onCard ? (
          <p className="af-note">
            On {wallet.name}: your cash stays the same today, but {formatRupiah(amount)} lands on the next statement.
          </p>
        ) : null}

        {wallet && isSavings(wallet) && !withSavings ? (
          <p className="af-note">
            {wallet.name} is savings, which free to spend leaves out. This shows the purchase as if you paid from cash.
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

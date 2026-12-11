import { useId } from "react";
import { CopyAmount } from "./CopyAmount.jsx";
import { formatShare } from "../expense.js";
import { financialHealth } from "../health.js";
import { formatRupiah } from "../money.js";
import { Pill } from "./Pill.jsx";
import "./LiquidityCard.css";
import "./FinancialHealthCard.css";

const STATUS = { positive: "Healthy", warning: "Poor", negative: "Critical" };
const LEAD = {
  positive: "Your financial foundations are holding.",
  warning: "Several financial foundations need strengthening.",
  negative: "Your financial foundations need attention.",
};

function figure(indicator) {
  if (indicator.kind === "share") {
    return indicator.amount == null ? "—" : formatShare(indicator.amount);
  }
  if (indicator.kind === "months") {
    return indicator.amount == null ? "—" : `${indicator.amount.toFixed(1)} months`;
  }
  return <CopyAmount>{formatRupiah(indicator.amount)}</CopyAmount>;
}

function recommendation(indicator) {
  if (indicator.level === "positive" || !(indicator.gap > 0)) {return null;}
  const amount = formatRupiah(Math.round(indicator.gap));
  if (indicator.id === "saving") {return `Save about ${amount} more each month to reach a 20% saving rate.`;}
  if (indicator.id === "cashflow") {return `Improve monthly cash flow by about ${amount}.`;}
  if (indicator.id === "worth") {return `Raise net worth by about ${amount} so assets exceed debt.`;}
  return `Increase available liquidity by about ${amount} to reach 6 months.`;
}

function ScoreRing({ score, level }) {
  const uid = useId().replaceAll(":", "");
  const tone = level === "positive" || level === "negative" ? level : "warning";
  const radius = 62;
  const turn = 2 * Math.PI * radius;
  const shown = Math.min(100, Math.max(0, score)) / 100;
  return (
    <svg className={`health-dial is-${tone}`} viewBox="0 0 140 140" aria-hidden="true">
      <defs>
        <linearGradient id={uid} gradientUnits="userSpaceOnUse" x1="16" y1="70" x2="124" y2="70">
          <stop offset="0%" stopColor="var(--ring-start)" />
          <stop offset="100%" stopColor="var(--ring-end)" />
        </linearGradient>
      </defs>
      <circle className="health-dial-track" cx="70" cy="70" r={radius} />
      <circle
        className="health-dial-value"
        cx="70"
        cy="70"
        r={radius}
        stroke={`url(#${uid})`}
        strokeDasharray={`${turn * shown} ${turn}`}
      />
    </svg>
  );
}

export function FinancialHealthCard({ wallets, transactions, startDay }) {
  const health = financialHealth({ wallets, transactions, startDay });
  const tips = health.indicators.map(recommendation).filter(Boolean);

  return (
    <article className="liq-card health-card">
      <header className="liq-card-head">
        <h2>Financial health</h2>
        <p>All time</p>
      </header>
      <div className="liq-card-body">
        <div className="health-score">
          <div className="health-figure">
            <ScoreRing score={health.score} level={health.level} />
            <p className="health-score-value">
              {Math.round(health.score)}
              <span>/100</span>
            </p>
          </div>
          <div className="health-lead">
            <Pill tone={health.level}>{STATUS[health.level]}</Pill>
            <p>{LEAD[health.level]}</p>
          </div>
        </div>
        <ul className="health-list">
          {health.indicators.map((indicator) => (
            <li className="health-item" key={indicator.id}>
              <div className="health-row">
                <p>{indicator.name}</p>
                <Pill tone={indicator.level}>{STATUS[indicator.level]}</Pill>
              </div>
              <p className="health-value">{figure(indicator)}</p>
              <p className="health-note">{indicator.detail}</p>
              <p className="health-target">Target: {indicator.target}</p>
            </li>
          ))}
        </ul>
        {tips.length > 0 && (
          <footer className="liq-foot health-tips">
            <p>Recommendations</p>
            <ul>
              {tips.map((tip) => <li key={tip}>{tip}</li>)}
            </ul>
          </footer>
        )}
      </div>
    </article>
  );
}

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { wallet as walletIcon, scopeSvg } from "../assets/iconography/index.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { Button, buttonIcons } from "./Button.jsx";
import "./Dashboard.css";
import "./Accounts.css";

const ACCOUNTS = [
  { id: "bca", name: "BCA", type: "Account", balance: 12400000, change: 420000, color: "var(--green-40)" },
  { id: "car", name: "Car Maintenance", type: "Account", balance: 2505428, change: -180000, color: "var(--blue-40)" },
  { id: "cash", name: "Cash", type: "Account", balance: 60000, change: -15000, color: "var(--neutral-50)" },
  { id: "card", name: "Credit Card", type: "Account", balance: -405833, change: 90000, color: "var(--red-40)" },
  { id: "flexi", name: "Flexi Saver", type: "Account", balance: 37052565, change: 1250000, color: "var(--green-30)" },
  { id: "gopay", name: "GoPay", type: "Account", balance: 521163, change: -42000, color: "var(--red-30)" },
  { id: "green", name: "Green Card", type: "Account", balance: 706186, change: 28000, color: "var(--pink-40)" },
  { id: "jenius", name: "Jenius", type: "Account", balance: 3305, change: -1200, color: "var(--purple-40)" },
  { id: "ovo", name: "OVO", type: "Account", balance: 13364, change: 4000, color: "var(--deeppurple-40)" },
];

const RANGES = ["7D", "1M", "1Y", "MAX"];

const SERIES = {
  "7D": {
    now: [0.62, 0.6, 0.48, 0.46, 0.58, 0.72, 0.7],
    prior: [0.34, 0.36, 0.5, 0.48, 0.42, 0.55, 0.66],
  },
  "1M": {
    now: [0.52, 0.5, 0.36, 0.38, 0.58, 0.58, 0.62, 0.78, 0.76, 0.42, 0.48, 0.5, 0.62, 0.64],
    prior: [0.28, 0.3, 0.48, 0.46, 0.3, 0.28, 0.44, 0.46, 0.72, 0.9, 0.88, 0.68, 0.64, 0.46],
  },
  "1Y": {
    now: [0.4, 0.55, 0.48, 0.62, 0.7, 0.66, 0.78, 0.84, 0.6, 0.52, 0.7, 0.76],
    prior: [0.22, 0.3, 0.46, 0.28, 0.4, 0.58, 0.5, 0.72, 0.88, 0.8, 0.54, 0.62],
  },
  MAX: {
    now: [0.24, 0.32, 0.3, 0.42, 0.5, 0.46, 0.58, 0.64, 0.7, 0.78, 0.84, 0.9],
    prior: [0.18, 0.36, 0.44, 0.28, 0.38, 0.52, 0.48, 0.6, 0.74, 0.66, 0.58, 0.7],
  },
};

const PLOT_HEIGHT = 180;
const PLOT_TOP = 12;
const PLOT_BOTTOM = 8;

function curve(points) {
  let path = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[index + 1];
    const mid = (x1 + x2) / 2;
    path += ` C${mid.toFixed(1)} ${y1.toFixed(1)} ${mid.toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return path;
}

function wealthPath(series, width) {
  const height = PLOT_HEIGHT;
  const top = PLOT_TOP;
  const bottom = PLOT_BOTTOM;
  const plotHeight = height - top - bottom;
  const toPoints = (values) => {
    const step = width / (values.length - 1);
    return values.map((value, index) => [index * step, top + (1 - value) * plotHeight]);
  };
  const line = curve(toPoints(series.now));
  const prior = curve(toPoints(series.prior));
  const rules = [0, 1, 2, 3, 4].map((index) => top + (plotHeight / 4) * index);
  return { line, prior, area: `${line} L${width} ${height - bottom} L0 ${height - bottom} Z`, rules };
}

export function Accounts({ onMenu = () => {} }) {
  const iconUid = useId().replace(/:/g, "");
  const [range, setRange] = useState("1M");
  const total = ACCOUNTS.reduce((sum, account) => sum + account.balance, 0);
  const positive = ACCOUNTS.filter((account) => account.balance > 0);
  const positiveSum = positive.reduce((sum, account) => sum + account.balance, 0);
  const plotRef = useRef(null);
  const [plotWidth, setPlotWidth] = useState(640);
  useEffect(() => {
    const node = plotRef.current;
    if (!node) return undefined;
    const apply = () => setPlotWidth(Math.max(240, Math.round(node.clientWidth)));
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const chart = useMemo(() => wealthPath(SERIES[range], plotWidth), [range, plotWidth]);
  const top = [...positive].sort((a, b) => b.balance - a.balance).slice(0, 6);
  const rest = positiveSum - top.reduce((sum, account) => sum + account.balance, 0);

  return (
    <main className="dash acct-screen">
      <header className="dash-bar">
        <Button className="dash-menu" variant="secondary" iconOnly icon={buttonIcons.menu} aria-label="Open menu" onClick={onMenu} />
        <h1 className="dash-title">
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(walletIcon, iconUid) }} />
          Accounts
        </h1>
        <div className="dash-actions">
          <Button className="dash-add" variant="primary" icon={buttonIcons.add}>Add account</Button>
        </div>
      </header>
      <div className="dash-content">
        <section className="acct-hero" aria-label="Wealth">
          <article className="acct-card">
            <p className="acct-total">{formatRupiah(total)}</p>
            <p className="acct-caption">Total wealth · Last 30 days</p>
            <svg ref={plotRef} className="acct-chart" viewBox={`0 0 ${plotWidth} ${PLOT_HEIGHT}`} role="img" aria-label="Wealth over time">
              <defs>
                <pattern id="acct-hatch" width="7" height="7" patternUnits="userSpaceOnUse">
                  <path d="M-1 8 L8 -1 M-1 1 L1 -1" stroke="var(--outline-medium)" strokeWidth="1" />
                </pattern>
              </defs>
              {chart.rules.map((y) => (
                <line key={y} x1="0" x2={plotWidth} y1={y} y2={y} stroke="var(--outline-low)" strokeWidth="1" />
              ))}
              <path d={chart.area} fill="url(#acct-hatch)" />
              <path className="acct-chart-prior" d={chart.prior} fill="none" stroke="var(--outline-high)" strokeWidth="1.75" strokeDasharray="7 6" strokeLinecap="round" strokeLinejoin="round" />
              <path className="acct-chart-now" d={chart.line} fill="none" stroke="var(--liq-text)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="acct-ranges" role="group" aria-label="Range">
              {RANGES.map((item) => (
                <button key={item} type="button" className={item === range ? "is-active" : undefined} aria-pressed={item === range} onClick={() => setRange(item)}>
                  {item}
                </button>
              ))}
            </div>
          </article>
          <article className="acct-card">
            <h2>Wealth breakdown</h2>
            <div className="acct-bar" aria-hidden="true">
              {top.map((account) => (
                <span key={account.id} style={{ width: `${(account.balance / positiveSum) * 100}%`, background: account.color }} />
              ))}
              {rest > 0 ? <span style={{ width: `${(rest / positiveSum) * 100}%`, background: "var(--neutral-60)" }} /> : null}
            </div>
            <ul className="acct-legend">
              {top.map((account) => (
                <li key={account.id}>
                  <span className="acct-swatch" style={{ background: account.color }} />
                  <span>{account.name}</span>
                  <span>{((account.balance / positiveSum) * 100).toFixed(1)}%</span>
                </li>
              ))}
              {rest > 0 ? (
                <li>
                  <span className="acct-swatch" style={{ background: "var(--neutral-60)" }} />
                  <span>+ {positive.length - top.length}</span>
                  <span>{((rest / positiveSum) * 100).toFixed(1)}%</span>
                </li>
              ) : null}
            </ul>
          </article>
        </section>
        <section className="acct-list" aria-label="Accounts">
          <header>
            <h2>Accounts</h2>
            <p>{formatRupiah(total)}</p>
          </header>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Balance</th>
                <th>Change · 1M</th>
              </tr>
            </thead>
            <tbody>
              {ACCOUNTS.map((account) => (
                <tr key={account.id}>
                  <td>{account.name}</td>
                  <td>{account.type}</td>
                  <td className={account.balance < 0 ? "is-negative" : undefined}>{formatRupiah(account.balance)}</td>
                  <td className={account.change < 0 ? "is-negative" : "is-positive"}>{formatSignedRupiah(account.change)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { formatShare } from "../expense.js";
import { formatRupiah } from "../money.js";
import { formatCompactRupiah } from "../trend.js";
import { accountMarkSvg } from "./accountMark.js";
import { CopyAmount } from "./CopyAmount.jsx";
import { donutArcs, gaugeTip, PIE_DRAW_MS, rgbUnit, ring, wedge } from "./SpendingCard.jsx";
import "./SpendingCard.css";
import "./TransactionListCard.css";

function sliceId(id) {
  return String(id).replaceAll(/[^\w-]+/g, "-");
}

export function WealthDistribution({ accounts, onOpenWallet }) {
  const uid = useId().replaceAll(":", "");
  const slices = [...accounts].sort((a, b) => b.balance - a.balance);
  const drawn = slices.filter((account) => account.balance > 0);
  const total = drawn.reduce((sum, account) => sum + account.balance, 0);
  const donut = donutArcs(drawn.map((account) => account.balance));
  const arcs = donut.arcs.map((arc, index) => ({ ...drawn[index], ...arc }));
  const legend = drawn.length ? arcs : slices.map((account) => ({ ...account, share: 0 }));
  const cardRef = useRef(null);
  const pieRef = useRef(null);
  const gaugeKey = drawn.map((account) => `${account.id}:${account.balance}`).join("|");
  const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gaugeRef = useRef(reduceMotion ? 1 : 0);
  const paintGauge = useRef(() => {});
  const shape = ring(true);
  paintGauge.current = () => {
    const svg = pieRef.current?.querySelector("svg");
    if (!svg) {return;}
    const progress = gaugeRef.current;
    svg.querySelectorAll("[data-gauge]").forEach((node) => {
      const start = Number(node.dataset.start);
      const end = Number(node.dataset.end);
      const tip = gaugeTip(start, end, Number(node.dataset.origin), Number(node.dataset.sweep), progress);
      if (tip == null) {
        node.setAttribute("d", "");
        return;
      }
      node.setAttribute("d", wedge(start, tip, shape));
    });
  };
  useLayoutEffect(() => {
    paintGauge.current();
  });
  useEffect(() => {
    if (reduceMotion) {
      gaugeRef.current = 1;
      paintGauge.current();
      return undefined;
    }
    const started = performance.now();
    let frame = 0;
    const tick = (now) => {
      const t = Math.min(1, (now - started) / PIE_DRAW_MS);
      gaugeRef.current = 1 - (1 - t) ** 3;
      paintGauge.current();
      if (t < 1) {frame = requestAnimationFrame(tick);}
    };
    gaugeRef.current = 0;
    paintGauge.current();
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [gaugeKey, reduceMotion]);
  const [hover, setHover] = useState(null);
  const [pinned, setPinned] = useState(null);
  useEffect(() => {
    const close = (event) => {
      const target = event.target;
      const inside = target instanceof Element
        && cardRef.current?.contains(target)
        && target.closest(".spend-slice, .spend-row, .tx-row");
      if (inside) {return;}
      setPinned(null);
      setHover(null);
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [pinned]);
  const shown = arcs.find((arc) => arc.id === hover) ?? legend.find((arc) => arc.id === pinned) ?? null;
  const lead = slices[0] ?? null;
  const leadMark = lead ? accountMarkSvg(lead.icon, lead.id, `${uid}-lead`) : "";

  return (
    <article
      ref={cardRef}
      className="spend-card is-landscape wealth-dist"
      onPointerLeave={() => setHover(null)}
      onPointerDown={(event) => {
        if (event.target.closest(".spend-slice, .spend-row, .tx-row")) {return;}
        setPinned(null);
        setHover(null);
      }}
    >
      <header className="acct-head">
        <h2>Wealth distribution</h2>
      </header>
      <div className="spend-inner">
        <div className="spend-body">
          <div className="spend-chart">
            <div className="spend-pie" ref={pieRef}>
              <svg viewBox={donut.viewBox} role="img" aria-label={`Wealth distribution, ${formatRupiah(total)}`}>
                <defs>
                  {arcs.map((slice) => {
                    const [r, g, b] = rgbUnit(slice.color);
                    const gid = sliceId(slice.id);
                    return (
                      <g key={slice.id}>
                        <linearGradient id={`wealth-fill-${uid}-${gid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="416">
                          <stop offset="0" stopColor={slice.color} stopOpacity="0.48" />
                          <stop offset="1" stopColor={slice.color} stopOpacity="0.08" />
                        </linearGradient>
                        <linearGradient id={`wealth-stroke-${uid}-${gid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="416">
                          <stop offset="0" stopColor={slice.color} stopOpacity="0.04" />
                          <stop offset="1" stopColor={slice.color} stopOpacity="0.72" />
                        </linearGradient>
                        <filter id={`wealth-inset-${uid}-${gid}`} x="-12" y="-12" width="440" height={donut.filterHeight} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                          <feFlood floodOpacity="0" result="BackgroundImageFix" />
                          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                          <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha" />
                          <feOffset dy="2" />
                          <feGaussianBlur stdDeviation="2" />
                          <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
                          <feColorMatrix type="matrix" values={`0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 0.24 0`} />
                          <feBlend in2="shape" />
                        </filter>
                      </g>
                    );
                  })}
                </defs>
                {arcs.length === 0 ? (
                  <circle className="wealth-track" cx="208" cy="208" r="168" strokeWidth="64" />
                ) : null}
                {arcs.map((slice) => (
                  slice.d ? (
                    <path
                      key={slice.id}
                      className="spend-slice"
                      data-gauge=""
                      data-start={slice.start}
                      data-end={slice.end}
                      data-origin={donut.origin}
                      data-sweep={donut.sweep}
                      d=""
                      fill={`url(#wealth-fill-${uid}-${sliceId(slice.id)})`}
                      stroke={`url(#wealth-stroke-${uid}-${sliceId(slice.id)})`}
                      strokeWidth="1"
                      filter={`url(#wealth-inset-${uid}-${sliceId(slice.id)})`}
                      opacity={shown && shown.id !== slice.id ? 0.35 : 1}
                      onPointerEnter={() => setHover(slice.id)}
                    />
                  ) : null
                ))}
              </svg>
              <p className="spend-total">
                <strong><CopyAmount odometer intro>{formatRupiah(shown ? shown.balance : total)}</CopyAmount></strong>
                <span>{shown ? `${shown.name} ${formatShare(shown.share)}` : "Net worth"}</span>
              </p>
            </div>
          </div>
          <div className="spend-rows">
            <div className="spend-biggest">
              <p>Most balance</p>
              {lead ? (
                <button
                  type="button"
                  className="tx-row"
                  onPointerEnter={() => setHover(lead.id)}
                  onClick={() => {
                    setPinned(lead.id);
                    onOpenWallet?.(lead.id);
                  }}
                >
                  <div className="tx-main">
                    <span className="tx-mark" style={{ "--tx": lead.color }} dangerouslySetInnerHTML={leadMark ? { __html: leadMark } : undefined} />
                    <span className="tx-copy">
                      <span className="tx-title">
                        <span className="tx-name">{lead.name}</span>
                      </span>
                      {lead.type && lead.type !== lead.name ? (
                        <span className="tx-meta">
                          <span className="tx-date">{lead.type}</span>
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <span className="tx-side">
                    <span className="tx-figures">
                      <span className="tx-amount">{formatRupiah(lead.balance)}</span>
                    </span>
                  </span>
                </button>
              ) : (
                <p className="spend-biggest-empty">No wallets yet</p>
              )}
            </div>
            <div className="spend-pages">
              {Array.from({ length: Math.ceil(legend.length / 2) }, (_, row) => (
                <div key={row}>
                  {row > 0 ? <div className="spend-rule" /> : null}
                  <div className="spend-pair">
                    {legend.slice(row * 2, row * 2 + 2).map((slice) => (
                      <button
                        key={slice.id}
                        type="button"
                        className={shown && shown.id !== slice.id ? "spend-row is-dim" : "spend-row"}
                        onPointerEnter={() => setHover(slice.id)}
                        aria-pressed={pinned === slice.id}
                        onClick={() => setPinned((current) => (current === slice.id ? null : slice.id))}
                      >
                        <span className="spend-dot" style={{ "--seg": slice.color }} />
                        <span className="spend-meta">
                          <span className="spend-name">{slice.name}</span>
                          <i />
                          <span className="spend-share">{formatShare(slice.share)}</span>
                        </span>
                        <span className="spend-amt">{formatCompactRupiah(slice.balance)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

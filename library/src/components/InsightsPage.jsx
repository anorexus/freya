import { useId, useState } from "react";
import { scopeSvg } from "../assets/iconography/index.js";
import { formatShare } from "../expense.js";
import { useFirstDraw } from "../firstDraw.js";
import { formatRupiah, formatSignedRupiah } from "../money.js";
import { RUNWAY_GOALS, TARGET_SAVING, reachDate, runwayChoices, runwaySummary } from "../runway.js";
import { startSwipeBack } from "../swipeBack.js";
import { Checkbox } from "./AddTransactionCardV2.jsx";
import { SubpageBar } from "./AffordPage.jsx";
import { Button, buttonIcons } from "./Button.jsx";
import { CopyAmount } from "./CopyAmount.jsx";
import { Pill } from "./Pill.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import { Column } from "./TrendCardV3.jsx";
import "./FreeToSpendCard.css";
import "./SpendingCard.css";
import "./InsightsPage.css";

const TOP_GOAL = RUNWAY_GOALS.at(-1);
const AHEAD = 6;
/** Height a bar can fill in a TrendCardV3 column, and the column's full height. */
const PLOT = 250;
const COLUMN = 274;
const SHORT_BAR = 80;

const monthsText = (count) => `${count.toFixed(1)} months`;
const goalText = (goal) => (goal === 1 ? "1 month" : `${goal} months`);
const longMonth = (date) => date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

function runwayLevel(months) {
  if (months < 1) {return "negative";}
  return months < 3 ? "warning" : "positive";
}

function Card({ title, aside, children, foot }) {
  return (
    <article className="st3 in-card">
      <header className="st3-head"><h2>{title}</h2>{aside}</header>
      <div className="st3-shell">
        <div className="st3-panel in-panel">{children}</div>
        {foot}
      </div>
    </article>
  );
}

function Fold({ open, children }) {
  return (
    <div className={`sts-fold in-fold${open ? " is-open" : ""}`} inert={!open}>
      <div>{children}</div>
    </div>
  );
}

function FoldButton({ open, onToggle, children }) {
  return (
    <div className="spend-more-bar">
      <Button variant="nude" className="spend-more" icon={open ? buttonIcons.arrowUp : buttonIcons.arrowDown} aria-expanded={open} onClick={onToggle}>
        {children}
      </Button>
    </div>
  );
}

/** The word stays out of the odometer, which drops the space before it. */
function MonthsValue({ count }) {
  return <p className="in-value"><CopyAmount odometer>{count.toFixed(1)}</CopyAmount> months</p>;
}

function RunwayBar({ months, label }) {
  return (
    <div className="in-scale" role="img" aria-label={label}>
      <div className="sts-track">
        <ProgressBar level={runwayLevel(months)} value={(months / TOP_GOAL) * 100} />
      </div>
      <div className="in-marks" aria-hidden="true">
        {RUNWAY_GOALS.map((goal) => (
          <span key={goal} className={months >= goal ? "is-hit" : ""} style={{ left: `${(goal / TOP_GOAL) * 100}%` }}>
            {goal === TOP_GOAL ? goalText(goal) : goal}
          </span>
        ))}
      </div>
    </div>
  );
}

function RunwayCard({ summary, today }) {
  const [open, setOpen] = useState(false);
  const { runway, spending, money, debt, since, left, months } = summary;
  const until = new Date(today.getFullYear(), today.getMonth(), today.getDate() + Math.round(runway * (365 / 12)));
  const goal = RUNWAY_GOALS.find((item) => runway < item);
  const gain = since ? since.money / spending : 0;
  // A day is only worth naming when it is close.
  const lasts = runway < TOP_GOAL ? until.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : longMonth(until);
  return (
    <Card
      title="Runway"
      aside={Math.abs(gain) >= 0.05 ? (
        <Pill tone={gain > 0 ? "positive" : "negative"} className="in-gain">{`${gain > 0 ? "+" : "-"}${Math.abs(gain).toFixed(1)} since ${since.name}`}</Pill>
      ) : null}
      foot={(
        <FoldButton open={open} onToggle={() => setOpen((on) => !on)}>{open ? "See less" : "How this is worked out"}</FoldButton>
      )}
    >
      <div className="in-lead">
        <MonthsValue count={runway} />
        <p className="in-text">{money > 0 ? `Without income, your money would last until about ${lasts}.` : "Card debt is more than your cash and savings."}</p>
      </div>
      <RunwayBar months={runway} label={`${monthsText(runway)} of ${TOP_GOAL}`} />
      <p className="in-note">{goal ? `${formatRupiah(goal * spending - money)} more gets you to ${goalText(goal)}.` : `You've passed ${goalText(TOP_GOAL)}.`}</p>
      <Fold open={open}>
        <ul className="in-rows">
          <li><span>Cash and savings</span><b>{formatRupiah(money + debt)}</b></li>
          {debt > 0 ? <li><span>Card debt</span><b>{formatRupiah(-debt)}</b></li> : null}
          <li><span>Average monthly spending</span><b>{formatRupiah(spending)}</b></li>
        </ul>
        <p className="in-note">
          {`Spending is averaged over your last ${months.length === 1 ? "finished month" : `${months.length} finished months`}.`}
          {left.length ? ` Not counted: ${left.join(", ")}.` : ""}
        </p>
      </Fold>
    </Card>
  );
}

function changeText({ income, expense, before }) {
  const spent = expense - before.expense;
  const earned = income - before.income;
  const spending = spent === 0 ? "" : `spent ${formatRupiah(Math.abs(spent))} ${spent > 0 ? "more" : "less"}`;
  // Small shifts such as interest are not a reason worth reading.
  const earning = Math.abs(earned) < Math.max(before.income, 1) * 0.02 ? "" : `earned ${formatRupiah(Math.abs(earned))} ${earned > 0 ? "more" : "less"}`;
  const parts = [earning, spending].filter(Boolean);
  return parts.length ? `You ${parts.join(" and ")} than in ${before.name}` : `Much the same as ${before.name}`;
}

function SavingsRateCard({ months, onShowCategory }) {
  const [picked, setPicked] = useState(null);
  const drawing = useFirstDraw("savings-rate");
  const month = months.find((item) => item.offset === picked) ?? months.at(-1);
  const top = Math.max(TARGET_SAVING, ...months.map((item) => item.rate ?? 0));
  const lead = month.changes?.top[0];
  return (
    <Card
      title="Savings rate"
      aside={<Pill>{`Goal ${TARGET_SAVING * 100}%`}</Pill>}
      foot={month.changes ? (
        <div className="in-why in-swap" key={month.offset}>
          <p className="in-text">{changeText(month)}</p>
          <ul className="in-rows">
            {month.changes.top.map((item) => <li key={item.name}><span>{item.name}</span><b>{formatSignedRupiah(item.amount)}</b></li>)}
            {month.changes.rest !== 0 ? <li><span>Everything else</span><b>{formatSignedRupiah(month.changes.rest)}</b></li> : null}
          </ul>
          {onShowCategory && lead && month.categories.has(lead.name) ? (
            <Button variant="secondary" onClick={() => onShowCategory(lead.name, month.offset)}>{`See ${lead.name} transactions`}</Button>
          ) : null}
        </div>
      ) : null}
    >
      <div className="in-lead" aria-live="polite">
        <p className="in-value"><CopyAmount odometer>{month.rate === null ? "—" : formatShare(month.rate)}</CopyAmount></p>
        <p className="in-note">
          {month.saved >= 0 ? `You kept ${formatRupiah(month.saved)} in ${month.name}` : `You spent ${formatRupiah(-month.saved)} more than you earned in ${month.name}`}
        </p>
      </div>
      <div className={drawing ? "st3-chart in-chart is-draw" : "st3-chart in-chart"} role="listbox" aria-label="Savings rate by month">
        <span className="in-goal" aria-hidden="true" style={{ bottom: `${COLUMN - PLOT + (TARGET_SAVING / top) * PLOT}px` }} />
        {months.map((item, index) => {
          const share = Math.max(0, item.rate ?? 0) / top;
          return (
            <Column
              key={item.offset}
              point={{ weekday: item.date.toLocaleDateString("en-GB", { month: "short" }), day: item.date.getFullYear() }}
              tip={item.rate === null ? "—" : `${Math.round(item.rate * 100)}%`}
              active={item === month}
              ratio={(share * PLOT) / COLUMN}
              delay={index * 60}
              minimum={share * PLOT < SHORT_BAR}
              onSelect={() => setPicked(item.offset)}
            />
          );
        })}
      </div>
    </Card>
  );
}

function Choice({ item, on, onToggle }) {
  return (
    <li>
      <button type="button" role="checkbox" aria-checked={on} className="in-choice" onClick={onToggle}>
        <Checkbox checked={on} />
        <span>{item.name}<small>{item.detail}</small></span>
        <b>{formatSignedRupiah(Math.round(item.amount))}</b>
      </button>
    </li>
  );
}

function LongerCard({ summary, choices, chosen, onToggle, save, today, onMoveToSavings }) {
  const [open, setOpen] = useState(false);
  const { money, spending, months } = summary;
  const last = months.at(-1).name;
  const ahead = Math.max(0, money + AHEAD * save) / spending;
  const by = new Date(today.getFullYear(), today.getMonth() + AHEAD, 1);
  // Whole ten thousands: nobody transfers an odd amount.
  const amount = Math.floor(save / 10_000) * 10_000;
  const list = (items) => (
    <ul className="in-choices">
      {items.map((item) => <Choice key={item.id} item={item} on={chosen.has(item.id)} onToggle={() => onToggle(item.id)} />)}
    </ul>
  );
  return (
    <Card
      title="Make it last longer"
      foot={onMoveToSavings && amount > 0 ? (
        <div className="in-why">
          <Button variant="primary" onClick={() => onMoveToSavings(amount)}>{`Move ${formatRupiah(amount)} to savings`}</Button>
          <p className="in-note">Fills in a transfer to log. Move the money itself in your bank app.</p>
        </div>
      ) : null}
    >
      <div className="in-lead" aria-live="polite">
        <MonthsValue count={ahead} />
        <p className="in-note">
          {`Runway by ${longMonth(by)} if every month goes like ${last}${chosen.size ? ", with these changes" : ""}.`}
        </p>
      </div>
      <RunwayBar months={ahead} label={`${monthsText(ahead)} by ${longMonth(by)}`} />
      {choices.rises.length ? list(choices.rises) : <p className="in-text">{`No category rose in ${last}.`}</p>}
      {choices.recurring.length ? (
        <div>
          <FoldButton open={open} onToggle={() => setOpen((on) => !on)}>{open ? "Hide recurring costs" : "Pick a recurring cost to stop"}</FoldButton>
          <Fold open={open}>{list(choices.recurring)}</Fold>
        </div>
      ) : null}
    </Card>
  );
}

function Mark({ done }) {
  const uid = useId().replaceAll(":", "");
  return <span className="in-mark" aria-hidden="true" dangerouslySetInnerHTML={done ? { __html: scopeSvg(buttonIcons.check, uid) } : undefined} />;
}

function PathCard({ summary, save, today }) {
  const { rate, runway, money, spending } = summary;
  const steps = [
    { name: "Spend less than you earn", done: rate > 0, note: rate > 0 ? `You keep ${formatShare(rate)} on average` : "On average, you spend more than you earn" },
    ...RUNWAY_GOALS.map((goal) => {
      const gap = goal * spending - money;
      const date = reachDate(gap, save, today);
      return {
        name: `${goalText(goal)} of runway`,
        done: runway >= goal,
        progress: (runway / goal) * 100,
        note: runway >= goal ? "Done" : `${formatRupiah(gap)} to go${date ? `, by ${longMonth(date)}` : ""}`,
      };
    }),
    { name: "Grow your investments", done: false, note: runway >= TOP_GOAL ? "Your runway is ready" : `After ${goalText(TOP_GOAL)} of runway` },
  ];
  const now = steps.findIndex((step) => !step.done);
  return (
    <Card title="Your path">
      <ol className="in-steps">
        {steps.map((step, index) => (
          <li key={step.name} className={step.done ? "is-done" : index === now ? "is-now" : ""} aria-current={index === now ? "step" : undefined}>
            <Mark done={step.done} />
            <div>
              <p className="in-step">{step.name}</p>
              <p className="in-note in-swap" key={step.note}>{step.note}</p>
              {index === now && step.progress !== undefined ? (
                <div className="sts-track"><ProgressBar level={runwayLevel(runway)} value={step.progress} /></div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {runway < TOP_GOAL && save > 0 ? <p className="in-note">Dates follow the changes you pick above.</p> : null}
    </Card>
  );
}

/** Opened by "See insights" on the free to spend card. */
export function InsightsPage({ wallets, transactions, plans, startDay, today, onBack, onShowCategory, onMoveToSavings }) {
  const summary = runwaySummary({ transactions, wallets, today, startDay });
  const choices = runwayChoices(summary, plans);
  // The biggest rise starts picked, so the page opens on something to do.
  const [chosen, setChosen] = useState(() => new Set(choices.rises.slice(0, 1).map((item) => item.id)));
  const picked = [...choices.rises, ...choices.recurring].filter((item) => chosen.has(item.id));
  const save = (summary.months.at(-1)?.saved ?? 0) + picked.reduce((sum, item) => sum + item.amount, 0);
  const { runway, debt, income, worth, since } = summary;

  function toggle(id) {
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {next.add(id);}
      return next;
    });
  }

  return (
    <main className="dash af" onPointerDown={(event) => startSwipeBack(event, onBack)}>
      <SubpageBar title="Insights" onBack={onBack} />
      <div className="dash-content af-content in-content">
        {runway === null ? (
          <Card title="Runway">
            <p className="in-text">Log one full payday month to see how long your money would last.</p>
          </Card>
        ) : (
          <>
            <RunwayCard summary={summary} today={today} />
            <SavingsRateCard months={summary.months} onShowCategory={onShowCategory} />
            <LongerCard summary={summary} choices={choices} chosen={new Set(picked.map((item) => item.id))} onToggle={toggle} save={save} today={today} onMoveToSavings={onMoveToSavings} />
            <PathCard summary={summary} save={save} today={today} />
          </>
        )}
        <ul className="af-card af-rows">
          <li><span>Card debt</span><b>{formatRupiah(debt)}{debt > 0 && income > 0 ? <small>{`${formatShare(debt / income)} of monthly income`}</small> : null}</b></li>
          <li><span>Net worth</span><b>{formatRupiah(worth)}{since ? <small>{`${formatSignedRupiah(since.worth)} since ${since.name}`}</small> : null}</b></li>
        </ul>
      </div>
    </main>
  );
}

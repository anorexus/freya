import { useEffect, useState } from "react";
import { monthKey, shiftMonth } from "../../../src/data/budgets.ts";
import { CATEGORIES } from "../../../src/data/categories.ts";
import systemIcon from "../assets/icon/system.svg?raw";
import { arrowLeft, scopeSvg } from "../assets/iconography/index.js";
import { sampleTransactions } from "../cashflow.js";
import { startSwipeBack } from "../swipeBack.js";
import { AddTransactionCardV2 } from "./AddTransactionCardV2.jsx";
import { BudgetBars } from "./BudgetBars.jsx";
import { BudgetTrendV2 } from "./BudgetTrendV2.jsx";
import { Button, ProcessingButton, WalletDropdown, buttonIcons } from "./Button.jsx";
import { CalendarCard } from "./CalendarCard.jsx";
import { DatePickerCard } from "./DatePickerCard.jsx";
import { CashflowCard } from "./CashflowCard.jsx";
import { CashflowCardV2 } from "./CashflowCardV2.jsx";
import { ExpenseCard } from "./ExpenseCard.jsx";
import { FinancialHealthCard } from "./FinancialHealthCard.jsx";
import { SpendingCard } from "./SpendingCard.jsx";
import { SpendingCardLandscape } from "./SpendingCardLandscape.jsx";
import { LiquidityCard } from "./LiquidityCard.jsx";
import { LiquidityCardV2 } from "./LiquidityCardV2.jsx";
import { FreeToSpendCard } from "./FreeToSpendCard.jsx";
import { Notification } from "./Notification.jsx";
import { UpdateToast } from "./UpdateToast.jsx";
import { ProgressBar } from "./ProgressBar.jsx";
import { TrendCard } from "./TrendCard.jsx";
import { TrendCardV2 } from "./TrendCardV2.jsx";
import { TransactionDetails } from "./TransactionDetails.jsx";
import { TransactionListCard, TransactionRow, categoryMark, categoryPaint } from "./TransactionListCard.jsx";
import { TrendCardV3 } from "./TrendCardV3.jsx";
import { TrendCardV4 } from "./TrendCardV4.jsx";
import { TrendCardV5 } from "./TrendCardV5.jsx";
import "./Dashboard.css";
import "./DesignSystem.css";

const WALLETS = [
  { id: "bca", name: "BCA", balance: 12_400_000 },
  { id: "cash", name: "Main Cash", balance: 4_820_000 },
  { id: "gopay", name: "GoPay", balance: 1_280_000 },
];

const SECTIONS = [
  ["docs-color", "Color"],
  ["docs-primitive", "Primitives"],
  ["docs-type", "Typography"],
  ["docs-components", "Components"],
];

const SEMANTIC = [
  ["Background", [
    ["primary", "--background-primary", "Dashboard window, dropdown pane, and the inner amount well on a card."],
    ["secondary", "--background-secondary", "Card shell and card footer. Sits between the window and the recessed track."],
    ["tertiary", "--background-tertiary", "Sidebar, the gutter behind the window, and progress tracks."],
    ["quaternary", "--background-quaternary", "Search field and the darkest wells. Also the ink on a light selected chip."],
  ]],
  ["Outline", [
    ["low", "--outline-low", "Quiet edges: selected menu rows, selected profile, and the card menu border."],
    ["medium", "--outline-medium", "Resting button border, and the shortcut chip on a selected profile."],
    ["high", "--outline-high", "Search focus and the shortcut chip on a selected nav item."],
  ]],
  ["Typography color", [
    ["title", "--typography-title", "Primary text and sidebar icons. Icons stay this color in every nav state."],
    ["body", "--typography-body", "Amount captions on cards, such as “Cashflow” and “Expenses so far”."],
    ["tertiary", "--typography-tertiary", "Running interface text: idle nav labels, card titles, and footer captions."],
    ["inverted", "--typography-inverted", "Text on a light surface, such as the selected trend amount and day."],
    ["positive", "--typography-positive", "Income and a favorable status. Paired with the positive pill fill."],
    ["warning", "--typography-warning", "Caution. The notice notification uses this token."],
    ["negative", "--typography-negative", "Loss, overspending, and a rising expense trend."],
  ]],
  ["Fill", [
    ["primary", "--fill-primary", "Lightest fill. Selected trend stem, node, and day."],
    ["secondary", "--fill-secondary", "Supporting fill. Not a text color."],
    ["tertiary", "--fill-tertiary", "Mid fill for controls that should recede."],
    ["quaternary", "--fill-quaternary", "Darker fill, same value as tertiary type."],
    ["quinary", "--fill-quinary", "Chart stem, node, and unselected day circles."],
    ["positive", "--fill-positive", "Status only. Green 50. Not a category color."],
    ["warning", "--fill-warning", "Status only. Yellow 70."],
    ["negative", "--fill-negative", "Status only. Pink 50."],
  ]],
];

const GRADIENTS = [
  ["positive", "--gradient-positive", "Liquidity or cashflow when the level is positive. Leftward, green 50 into light green 50."],
  ["warning", "--gradient-warning", "Same bars when the level is warning. Leftward, yellow 50 into orange 50."],
  ["negative", "--gradient-negative", "Same bars when the level is negative. Rightward, purple 50 into pink 50."],
];

const FAMILIES = [
  "neutral", "red", "pink", "purple", "deeppurple", "indigo", "blue", "lightblue", "cyan",
  "teal", "green", "lightgreen", "lime", "yellow", "amber", "orange", "deeporange", "brown", "bluegrey",
];

const STEPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150];

const CATEGORY_TOKENS = {
  Salary: "green/50",
  "Other income": "light green/50",
  Groceries: "red/50",
  Transport: "amber/50",
  Food: "indigo/50",
  Housing: "lime/50",
  Utilities: "light blue/50",
  Health: "cyan/50",
  Shopping: "purple/50",
};

const TYPE = [
  ["Display XL", "display-xl", "Hero banners, splash headlines."],
  ["Display L", "display-l", "Marketing hero titles."],
  ["Display M", "display-m", "Feature highlights, large section headers."],
  ["Heading 1", "heading-h1", "Primary page titles."],
  ["Heading 2", "heading-h2", "Major section headers."],
  ["Heading 3", "heading-h3", "Sub-section headers."],
  ["Heading 4", "heading-h4", "Card group headers, modal headers."],
  ["Title L", "title-l", "Card titles, drawer/sheet headers."],
  ["Title M", "title-m", "Sub-card headers, list section headers."],
  ["Body L", "body-l", "Lead paragraphs, editorial intros."],
  ["Body M medium", "body-m-medium", "Emphasized rows, active menu items, list item titles."],
  ["Body M", "body-m", "Default paragraphs, everyday interface copy."],
  ["Body S medium", "body-s-medium", "Emphasized secondary copy, compact list titles."],
  ["Body S", "body-s", "Supporting copy, secondary descriptions."],
  ["Body XS", "body-xs", "Dense UI copy, table cell descriptions."],
  ["Label L", "label-l", "Primary buttons, active tabs, prominent form labels."],
  ["Label M", "label-m", "Standard buttons, input labels, table headers."],
  ["Label S", "label-s", "Compact buttons, chips, badges, tags."],
  ["Label XS", "label-xs", "Micro-badges, status pills, dense UI counters."],
  ["Caption L", "caption-l", "Default metadata, timestamps, input helper text."],
  ["Caption M", "caption-m", "Chart axis labels, legal disclaimers, footnotes."],
  ["Caption S", "caption-s", "Micro-annotations, bottom-nav tab captions."],
  ["Numeric XXL", "numeric-xxl", "Largest money figure, 40. Space Grotesk light."],
  ["Numeric XL", "numeric-xl", "Large money figure, 32. Space Grotesk light."],
  ["Numeric L", "numeric-l", "Secondary money figure. Space Grotesk light."],
  ["Numeric M", "numeric-m", "Numeric text at 16. Space Grotesk light."],
  ["Numeric S", "numeric-s", "Compact money. Space Grotesk medium."],
  ["Numeric XS", "numeric-xs", "Smallest money. Space Grotesk medium."],
];

function jump(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function trendV4Preview(today = new Date()) {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const amounts = [12, 9, 14, 8, 11, 7, 10, 13, 9, 16, 15, 6];
  return amounts.map((million, index) => {
    const monthsBack = 11 - index;
    const date = new Date(end.getFullYear(), end.getMonth() - monthsBack, 15);
    if (date > end) {date.setTime(end.getTime());}
    return { date, type: "EXPENSE", amount: million * 1_000_000, category_l1: "Food" };
  });
}

/** Fourteen months of one budget, oldest first. The last is the running month, and one has no spending. */
const BUDGET_SPENT = [980, 1420, 1610, 760, 1180, 1340, 1890, 1050, 1275, 1640, 0, 1310, 1720, 640];

function budgetPreview(id) {
  const month = monthKey(new Date());
  const { icon, color } = categoryPaint("Shopping", CATEGORIES, "EXPENSE");
  const months = new Map(BUDGET_SPENT.map((spent, index) => [shiftMonth(month, index - BUDGET_SPENT.length + 1), spent * 1000]));
  return {
    name: "Shopping",
    mark: { color, html: categoryMark(icon, "Shopping", color, id) },
    month,
    history: BUDGET_SPENT.length - 6,
    pointFor: (key) => {
      const [year, index] = key.split("-").map(Number);
      return {
        key,
        month: new Date(year, index - 1, 1).toLocaleDateString("en-GB", { month: "short" }),
        year,
        spent: months.get(key) ?? 0,
        budget: 1_500_000,
        finished: key < month && months.has(key),
      };
    },
  };
}

function netWorthPreview(today = new Date()) {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const steps = [8, 1.2, -0.4, 2.1, -1.6, 0.8, 3.4, -0.9, 1.5, 2.2, -0.6, 1.1];
  return steps.map((million, index) => {
    const monthsBack = 11 - index;
    const date = new Date(end.getFullYear(), end.getMonth() - monthsBack, 15);
    if (date > end) {date.setTime(end.getTime());}
    return { date, wallet_id: "bca", signed: million * 1_000_000 };
  });
}

function TokenValue({ name, values }) {
  return <code>{values[name] || name}</code>;
}

/** @param {{ onBack?: (how?: { still?: boolean }) => void }} props */
export function DesignSystem({ onBack }) {
  const [values, setValues] = useState({});

  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const names = [
      ...SEMANTIC.flatMap(([, tokens]) => tokens.map(([, name]) => name)),
      ...GRADIENTS.map(([, name]) => name),
      ...FAMILIES.flatMap((family) => STEPS.map((step) => `--${family}-${step}`)),
      ...TYPE.flatMap(([, id]) => ["family", "weight", "size", "line", "tracking"].map((part) => `--type-${id}-${part}`)),
    ];
    const next = {};
    for (const name of names) {next[name] = style.getPropertyValue(name).trim();}
    setValues(next);
  }, []);

  return (
    <main className="dash docs" onPointerDown={onBack ? (event) => startSwipeBack(event, onBack) : undefined}>
      <header className="dash-bar">
        <h1 className="dash-title">
          {onBack ? (
            <button type="button" className="plan-back" aria-label="Back" onClick={() => onBack()}>
              <span dangerouslySetInnerHTML={{ __html: scopeSvg(arrowLeft, "docs-back") }} />
            </button>
          ) : null}
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: systemIcon }} />
          Design system
        </h1>
      </header>
      <div className="docs-body">
        <div className="docs-intro">
          <p className="docs-lead">
            Tokens come from the primitive, semantic, and typography files. Color carries meaning: status is never reused as a category color, and category colors stay on primitive step 50.
          </p>
          <nav className="docs-jump" aria-label="On this page">
            {SECTIONS.map(([id, label]) => (
              <button key={id} type="button" onClick={() => jump(id)}>{label}</button>
            ))}
          </nav>
        </div>

        <section id="docs-color" className="docs-section">
          <div className="docs-head">
            <h2>Color</h2>
            <p>Semantic tokens are the ones product UI should use. They point at a primitive, so a palette change stays in one place.</p>
          </div>
          {SEMANTIC.map(([group, tokens]) => (
            <div key={group} className="docs-group">
              <div className="docs-head">
                <h3>{group}</h3>
              </div>
              <ul className="docs-tokens">
                {tokens.map(([label, name, usage]) => (
                  <li key={name}>
                    <span className="docs-chip" style={{ background: `var(${name})` }} />
                    <div>
                      <p className="docs-token-name">{label}</p>
                      <p className="docs-token-meta"><code>{name}</code> <TokenValue name={name} values={values} /></p>
                      <p className="docs-usage">{usage}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="docs-group">
            <div className="docs-head">
              <h3>Gradients</h3>
              <p>Progress bars only. Liquidity and cashflow pick one from their existing level logic. Expense categories stay solid.</p>
            </div>
            <ul className="docs-tokens">
              {GRADIENTS.map(([label, name, usage]) => (
                <li key={name}>
                  <span className="docs-chip is-bar" style={{ background: `var(${name})` }} />
                  <div>
                    <p className="docs-token-name">{label}</p>
                    <p className="docs-token-meta"><code>{name}</code></p>
                    <p className="docs-usage">{usage}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="docs-primitive" className="docs-section">
          <div className="docs-group">
          <div className="docs-head">
            <h2>Color primitives</h2>
            <p>Each family runs from 0, the lightest, to 150, the darkest. Step 50 is the bright working color. Positive is cyan 50, warning is yellow 70, and negative is pink 50.</p>
          </div>
          <ul className="docs-ramps">
            {FAMILIES.map((family) => (
              <li key={family}>
                <p>{family}</p>
                <div className="docs-ramp">
                  {STEPS.map((step) => (
                    <span key={step} style={{ background: `var(--${family}-${step})` }} title={`${family}/${step} ${values[`--${family}-${step}`] || ""}`}>
                      {step === 50 || step === 70 ? step : ""}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Category colors</h3>
              <p>Categories are data, not status. Each one is locked to a primitive 50. The expense bar uses these as solid segments.</p>
            </div>
            <ul className="docs-tokens">
            {CATEGORIES.map((category) => (
              <li key={category.l1}>
                <span className="docs-chip" style={{ background: category.color }} />
                <div>
                  <p className="docs-token-name">{category.l1}</p>
                  <p className="docs-token-meta">{CATEGORY_TOKENS[category.l1]} <code>{category.color}</code></p>
                  <p className="docs-usage">{category.type === "INCOME" ? "Income category." : "Expense category."}</p>
                </div>
              </li>
            ))}
          </ul>
          </div>
        </section>

        <section id="docs-type" className="docs-section">
          <div className="docs-group">
            <div className="docs-head">
              <h2>Typography</h2>
              <p>Interface text is Manrope. Money is Space Grotesk. Each sample below is set in its own token, not in the page’s body style.</p>
            </div>
            <ul className="docs-type">
            {TYPE.map(([label, id, usage]) => {
              const numeric = id.startsWith("numeric");
              const size = values[`--type-${id}-size`];
              const weight = values[`--type-${id}-weight`];
              const line = values[`--type-${id}-line`];
              const family = (values[`--type-${id}-family`] || "").replaceAll("\"", "").split(",")[0].trim();
              return (
                <li key={id}>
                  <p className="docs-token-name">{label}</p>
                  <p
                    className="docs-sample"
                    style={{
                      fontFamily: `var(--type-${id}-family)`,
                      fontWeight: `var(--type-${id}-weight)`,
                      fontSize: `var(--type-${id}-size)`,
                      lineHeight: `var(--type-${id}-line)`,
                      letterSpacing: `var(--type-${id}-tracking)`,
                    }}
                  >
                    {numeric ? "Rp18,500,000" : "Freya keeps the books"}
                  </p>
                  <p className="docs-token-meta docs-type-meta">
                    {`${family} ${size || ""} / ${weight || ""} / ${line || ""}`}
                  </p>
                  <p className="docs-usage">{usage}</p>
                </li>
              );
            })}
            </ul>
          </div>
        </section>

        <section id="docs-components" className="docs-section">
          <div className="docs-head">
            <h2>Components</h2>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Button</h3>
              <p>Secondary is the quiet action, used for Sync. Primary is the single strong action, Add transaction. Loading is that same primary button while a transaction is being recorded. Nude is the same shape with no fill until hover. Navigation is the 28px pager used for months and trend columns. Disabled sits on every variant and removes the action.</p>
            </div>
            <div className="docs-stage">
              <Button variant="secondary" icon={buttonIcons.sync}>Sync</Button>
              <Button variant="primary" icon={buttonIcons.add}>Add transaction</Button>
              <ProcessingButton />
              <Button variant="nude" icon={buttonIcons.sync}>Sync</Button>
              <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next" />
              <Button variant="secondary" disabled>Disabled</Button>
              <Button variant="nude" icon={buttonIcons.sync} disabled>Sync</Button>
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Dropdown</h3>
              <p>Every menu uses the wallet pane: 250px, 16px radius, primary background, 12px rows. Clicking outside, or pressing Escape, closes it and keeps the current choice.</p>
            </div>
            <div className="docs-stage">
              <WalletDropdown wallets={WALLETS} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Notification</h3>
              <p>Sheet and sync messages. The notice tone uses the warning token. Positive and negative use their own status tokens. The bar hugs its text.</p>
            </div>
            <div className="docs-stack">
              <Notification tone="notice" title="Row excluded.">Invalid amount. Fix it in the sheet, then sync.</Notification>
              <Notification tone="positive" title="Sheet synced.">Transactions are up to date.</Notification>
              <Notification tone="negative" title="Logging is paused.">The sheet headers no longer match.</Notification>
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Update toast</h3>
              <p>Shows when a newer build is ready. It sits above the tab bar on a phone and stays until Reload.</p>
            </div>
            <div className="docs-stack">
              <UpdateToast />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Progress bar</h3>
              <p>The fill width is the value, from 0 to 100. Positive, warning, and negative each use their own gradient.</p>
            </div>
            <div className="docs-stack">
              {["positive", "warning", "negative"].map((level) => (
                <div className="liq-track" key={level} style={{ width: 280 }}>
                  <ProgressBar level={level} value={66} />
                </div>
              ))}
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Summary cards</h3>
              <p>The shell is secondary, 24px radius. The amount well is primary. Labels use typography body. The large figure is Numeric XXL. A double-click on a money amount copies it and shows a “Copied !” toast. Percentages, dates, and years do not copy. Overall balance v2 is the mobile card: the same liquidity total, with the cashflow bar as the share of income still left.</p>
            </div>
            <div className="docs-cards">
              <LiquidityCard wallets={WALLETS} />
              <LiquidityCardV2 wallets={WALLETS} transactions={sampleTransactions()} />
              <FreeToSpendCard wallets={WALLETS} cash={{ reserved: 20_500_000, categoryRemaining: 9_000_000, allowanceRemaining: 0, recurringUnpaid: 8_000_000, plansUnpaid: 3_500_000 }} />
              <CashflowCard transactions={sampleTransactions()} />
              <FinancialHealthCard wallets={WALLETS} transactions={sampleTransactions()} />
              <ExpenseCard transactions={sampleTransactions()} categories={CATEGORIES} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Spending by category</h3>
              <p>Half ring of this month’s expenses. Each slice uses that category’s primitive color. Hovering a slice or a row dims the rest and replaces the center figure with that category’s amount, name, and share. At rest the figure is this month’s total. A tap on a category that has a sub-category replaces the ring with those sub-categories; the back control returns to categories. Row amounts use M for millions and K for thousands. The landscape card is the same component, with the ring beside the rows and up to twelve categories, paged.</p>
            </div>
            <div className="docs-cards is-wide">
              <SpendingCard transactions={sampleTransactions()} categories={CATEGORIES} />
            </div>
            <SpendingCardLandscape transactions={sampleTransactions()} categories={CATEGORIES} />
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Progress</h3>
              <p>Liquidity and cashflow fills are 8px inside a 16px track. Width and level stay on the existing rules. Only the paint changes: positive, warning, or negative gradient. Monthly expense segments fill the track and fade each category color from 48% at the top to 8% at the bottom.</p>
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Trend</h3>
              <p>Columns page by one day or one month. The stem and the node have no inner shadow. The day and month circles keep theirs. The selected column uses the light fill with inverted type.</p>
            </div>
            <div className="docs-cards is-wide">
              <TrendCard transactions={sampleTransactions()} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Trend v2</h3>
              <p>Capsule columns. The weekday sits inside the bar and the date sits under it. Selecting a column replaces the capsule with a light fade, a white stem, and an inverted day circle, and puts the compact amount in a chip above. Daily pages by one day and Monthly by one month. The latest point in the window starts selected. A rise in spending uses the negative pill. The cashflow card stays on months. It draws two bars on the same column. The black bar is income and the transparent bar is expense. When expense is higher, it rises above the income bar. The amount pill is income minus expense, and transfers stay out. A rise in that cashflow uses the positive pill.</p>
            </div>
            <div className="docs-cards is-pair">
              <TrendCardV2 transactions={sampleTransactions()} />
              <TrendCardV2 transactions={sampleTransactions()} kind="cashflow" />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Spending trend v3</h3>
              <p>Capsule columns with the weekday inside the bar and the date under it. The shortest bar stays 44px and drops its stem. Selecting a column fades that column, turns the stem white, and sticks a compact amount pill to the top of the bar. Average spending and its trend follow the days or months on the graph. Daily shows seven days, and each step moves that window by one day. Monthly and daily paging continue back while expense data exists. The latest point starts selected. A rise in spending uses the negative pill.</p>
            </div>
            <div className="st3-preview">
              <TrendCardV3 transactions={sampleTransactions()} />
              <TrendCardV3 transactions={sampleTransactions()} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Spending trend v4</h3>
              <p>Each day or month is an equal block on the same step line as net worth. The headline is the spending in that window. 7D, 1M, 1Y, and MAX set the window. Hovering a block shows that period’s date and amount.</p>
            </div>
            <div className="st4-preview">
              <TrendCardV4 transactions={trendV4Preview()} />
              <TrendCardV4 transactions={trendV4Preview()} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Liquidity and spending</h3>
              <p>Two step lines on one plot: available liquidity in positive, spending in negative. Both share one rupiah scale from zero, so where red is above green, spending was more than what was left. The spending figure is the average of the finished periods, and its percentage compares the first and last of them. Liquidity is every account but cards at the end of the period. Hovering marks the period on both lines and shows both amounts.</p>
            </div>
            <div className="st4-preview">
              <TrendCardV5 transactions={[...netWorthPreview(), ...trendV4Preview()]} wallets={WALLETS} />
              <TrendCardV5 transactions={[...netWorthPreview(), ...trendV4Preview()]} wallets={WALLETS} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Budget trend v2</h3>
              <p>One square line that rises to each month’s spending and drops back to the floor, with a dotted fill. A month with no spending stays flat. The dashed line is the average of the finished months on screen, so the running month does not pull it down. Selecting a month lights its part of the line and shows what was spent. The footer shows what is left of that month’s budget, or how far over it went.</p>
            </div>
            <div className="br-preview">
              <BudgetTrendV2 {...budgetPreview("budget-trend-wide")} />
              <BudgetTrendV2 {...budgetPreview("budget-trend-narrow")} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Budget bars</h3>
              <p>The same card with one bar a month. The outline is that month’s budget, the hatched part is what was spent, and a red cap is what went over. Selecting a month lights its bar, and the dot and tip glide to what was spent.</p>
            </div>
            <div className="br-preview">
              <BudgetTrendV2 {...budgetPreview("budget-bars-wide")} chart={BudgetBars} />
              <BudgetTrendV2 {...budgetPreview("budget-bars-narrow")} chart={BudgetBars} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Net worth</h3>
              <p>The same step line as spending, drawn from wallet balances through each period. 7D, 1M, 3M, 6M, 1Y, and MAX set the window. The headline is total wealth. A fall uses the negative pill. Hovering a block shows that period’s date and balance.</p>
            </div>
            <div className="st4-preview">
              <TrendCardV4 transactions={netWorthPreview()} wallets={WALLETS} kind="wealth" detail="From 3 accounts" />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Transaction list</h3>
              <p>The shell is secondary, with a 24px top radius and a 16px bottom radius. Each row sits on the primary well. The mark uses that category’s primitive color. The title is the category. A person sits beside a short title and wraps under a long one. The date follows, then the item name. The note stays off the list. Amount and wallet sit on the right. A credit amount is prefixed with + and uses the positive type color. The progress variant adds a 12px track under the row. Fill width is the used share, from 0 to 100.</p>
            </div>
            <div className="docs-cards">
              <TransactionListCard
                transactions={[
                  { date: new Date(2026, 10, 22), type: "EXPENSE", amount: 50_000, category_l1: "Groceries", wallet_id: "gopay", beneficiary: "Pepylia Ariani M", note: "Hero memberi lebih kenyama terus" },
                  { date: new Date(2026, 10, 22), type: "EXPENSE", amount: 50_000, category_l1: "Health", name: "Wellness and healthiness family", wallet_id: "gopay", beneficiary: "Pepylia Ariani M", note: "Hero memberi lebih kenyama terus" },
                ]}
                wallets={WALLETS}
                today={new Date(2026, 10, 22)}
              />
              <div className="tx-card">
                <div className="tx-list">
                  <TransactionRow
                    row={{ date: new Date(2026, 10, 22), type: "EXPENSE", amount: 50_000, category_l1: "Shopping", name: "Budget", wallet_id: "gopay" }}
                    title="Groceries"
                    stamp="Nov"
                    progress={70}
                    iconId="docs-tx-progress"
                    categories={CATEGORIES}
                    wallets={WALLETS}
                    showBeneficiary={false}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Cashflow trend v2</h3>
              <p>At least six months. A wider card adds another month for every 76px of chart width, up to twelve. The black bar is income and the gradient bar is expense. Expense can rise above income, and the amount chip follows the taller bar. Paging continues back while cashflow data exists. The latest month starts selected. A rise in cashflow uses the positive pill.</p>
            </div>
            <div className="cf2-preview">
              <CashflowCardV2 transactions={sampleTransactions()} />
              <CashflowCardV2 transactions={sampleTransactions()} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Add transaction</h3>
              <p>Expense, income, and transfer each keep their own fields. On desktop, category, account, and beneficiary open as a menu on the row. Below 1024px they still open as pages inside the card. After a save, the card shows the transaction that was just added, with Done.</p>
            </div>
            <div className="docs-cards is-wide">
              <AddTransactionCardV2 wallets={WALLETS} />
              <AddTransactionCardV2 wallets={WALLETS} status="success" initial={{ name: "Indomaret", categoryL1: "Shopping" }} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Phone</h3>
              <p>Below 1024px both cards fill the screen. Corners go square, the amount gets more air, and an add action on a picker page keeps only its icon.</p>
            </div>
            <div className="docs-phones">
              <div className="docs-phone">
                <AddTransactionCardV2 wallets={WALLETS} />
              </div>
              <div className="docs-phone">
                <TransactionDetails
                  preview
                  wallets={WALLETS}
                  categories={CATEGORIES}
                  row={{
                    date: new Date(2026, 10, 22),
                    time: "18:40",
                    type: "EXPENSE",
                    amount: 50_000,
                    category_l1: "Shopping",
                    category_l2: "Groceries",
                    name: "Indomaret",
                    wallet_id: "gopay",
                    beneficiary: "Pepylia Ariani M",
                    note: "Weekly groceries",
                  }}
                />
              </div>
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Date picker</h3>
              <p>A month card. The field accepts a month, day, and year. Today jumps to the current date. Days outside the month stay visible and quieter. The selected day uses the light fill. Apply keeps the date. Cancel returns to the last applied date.</p>
            </div>
            <div className="docs-stage">
              <DatePickerCard />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Calendar</h3>
              <p>The current month opens on today. A past month opens on its last day, and the arrows can cross into the months beside it. Today returns to the real current date. A wide card shows seven days, a narrower card five, and a phone card three. Each step moves one day. Past days show expense, then income in the positive color. A selected day uses the darker well. Upcoming days keep the date and a bill label: one name, or a count when there is more than one.</p>
            </div>
            <div className="docs-cards is-wide">
              <CalendarCard transactions={sampleTransactions()} />
            </div>
          </div>
          <div className="docs-group">
            <div className="docs-head">
              <h3>Sidebar</h3>
              <p>Expanded width is 280px. Collapsed width is 88px. Icons stay on the left while the label and shortcut fade. The sidebar surface is background tertiary, the same color as the gutter behind this window.</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

import { useEffect, useId, useRef, useState } from "react";
import { CATEGORIES } from "../../../src/data/categories.ts";
import { currentDue, isPlanPaid, linkedReceipts, isPlanSettled, paymentDraft, planWhen } from "../../../src/data/plans.ts";

/** @type {{ id: string, name: string }[]} */
const NO_PEOPLE = [];
const NO_PLANS = [];
import { dashboard as dashboardIcon, scopeSvg } from "../assets/iconography/index.js";
import logomarkNav from "../assets/nav/logomark-nav.svg";
import wordmarkNav from "../assets/nav/wordmark-nav.svg";
import { includeSavings, monthStartDay } from "../../../src/data/localLedger.ts";
import { sampleTransactions } from "../cashflow.js";
import { activeMonth, labeledPeriod, useHolidayYears, utcDay } from "../period.js";
import { dashboardSub, goBack, keepDashboardSub, popMoves, recordPage } from "../navHistory.js";
import { countsTowardRunway, isSavings } from "../money.js";
import { adoptMonth, chooseMonth, stepMonth, useViewMonth } from "../viewMonth.js";
import { AddTransactionCardV2, freshDraft } from "./AddTransactionCardV2.jsx";
import { ActionToast, TransactionDetails, draftFromRow, linesFor, turnPage } from "./TransactionDetails.jsx";
import { Button, WalletDropdown, buttonIcons } from "./Button.jsx";
import { slidePage } from "./Sidebar.jsx";
import { MonthPicker } from "./MonthPicker.jsx";
import { CalendarCard } from "./CalendarCard.jsx";
import { CashflowCard } from "./CashflowCard.jsx";
import { CashflowCardV2 } from "./CashflowCardV2.jsx";
import { ExpenseCard } from "./ExpenseCard.jsx";
import { SpendingCard } from "./SpendingCard.jsx";
import { LiquidityCard } from "./LiquidityCard.jsx";
import { kindLabel, planLogo, plannerCash } from "./Planner.jsx";
import { PlanComposer } from "./PlanComposer.jsx";
import { PlanPayCard, paidWith } from "./PlanPayCard.jsx";
import { AffordPage } from "./AffordPage.jsx";
import { InsightsPage } from "./InsightsPage.jsx";
import { FreeToSpendCard } from "./FreeToSpendCard.jsx";
import { BudgetCard } from "./BudgetCard.jsx";
import { Notification } from "./Notification.jsx";
import { Profile, guestUserMark } from "./Profile.jsx";
import { TransactionListCard } from "./TransactionListCard.jsx";
import { TrendCardV3 } from "./TrendCardV3.jsx";
import { TrendCardV4 } from "./TrendCardV4.jsx";
import "./Dashboard.css";

function balancesFor(transactions, through = null) {
  const totals = new Map();
  let signed = false;
  const cutoff = through ? utcDay(through) : null;
  for (const row of transactions) {
    if (typeof row.signed !== "number" || !row.wallet_id) {continue;}
    if (cutoff !== null && row.date) {
      const date = row.date instanceof Date ? row.date : new Date(row.date);
      if (!Number.isNaN(date.getTime()) && utcDay(date) > cutoff) {continue;}
    }
    signed = true;
    totals.set(row.wallet_id, (totals.get(row.wallet_id) ?? 0) + row.signed);
  }
  return signed ? totals : null;
}

const WALLETS = [
  { id: "bca", name: "BCA", balance: 12_400_000 },
  { id: "cash", name: "Main Cash", balance: 4_820_000 },
  { id: "gopay", name: "GoPay", balance: 1_280_000 },
];

function formatRange(start, end) {
  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = start.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const endLabel = end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return sameYear ? `${startLabel} – ${endLabel}` : `${startLabel} ${start.getFullYear()} – ${endLabel}`;
}

const SAMPLE_NOTICE = {
  title: "Row 14 skipped.",
  detail: "Invalid amount. Fix it in the sheet, then sync. Logging stays available.",
};

const WEEKDAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function nextDue(plan, from, startDay) {
  const at = (y, m, d) => new Date(y, m, d);
  const y = from.getFullYear();
  const m = from.getMonth();
  if (plan.kind === "once") {
    const date = new Date(`${plan.date}T00:00:00`);
    return isPlanSettled(plan, from, startDay) || Number.isNaN(date.getTime()) || date < from ? null : date;
  }
  const every = String(plan.every || "");
  let due = null;
  if (plan.frequency === "daily") {due = from;}
  else if (plan.frequency === "weekly") {
    const day = WEEKDAY_NAMES.indexOf(every.toLowerCase());
    if (day < 0) {return null;}
    due = at(y, m, from.getDate() + ((day - from.getDay() + 7) % 7));
  } else if (plan.frequency === "monthly" && Number(every) > 0) {
    due = at(y, m, Number(every));
    if (due < from) {due = at(y, m + 1, Number(every));}
  } else if (plan.frequency === "annually" && /^\d{2}-\d{2}$/.test(every)) {
    due = at(y, Number(every.slice(0, 2)) - 1, Number(every.slice(3)));
    if (due < from) {due = at(y + 1, due.getMonth(), due.getDate());}
  }
  if (!due) {return null;}
  // Same rule as the planner page: paid for the current payday period hides it.
  return isPlanSettled(plan, due, startDay) ? null : due;
}

// Next 3 unpaid one-time and recurring plans, shaped as transaction rows.
export function upcomingPlans(plans, now, startDay = monthStartDay()) {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return plans
    .filter((plan) => plan.kind === "once" || plan.kind === "recurring")
    // Paid on the planner means gone here, even when the next charge falls in the next payday period.
    .filter((plan) => !isPlanSettled(plan, currentDue(plan, from), startDay))
    .map((plan) => ({ plan, due: nextDue(plan, from, startDay) }))
    .filter((entry) => entry.due)
    .sort((a, b) => a.due - b.due)
    .slice(0, 3)
    .map(({ plan, due }) => ({
      id: plan.id,
      name: kindLabel(plan),
      title: plan.name,
      logo: planLogo(plan),
      stamp: planWhen(plan),
      category_l1: plan.category || plan.name,
      beneficiary: "",
      wallet_id: plan.walletId || "",
      type: "EXPENSE",
      amount: plan.amount,
      spent: plan.amount,
      date: due,
      time: "",
    }));
}

export function Dashboard({
  onMenu = () => {},
  transactions: transactionsProp,
  wallets: walletsProp,
  syncedLabel = "Synced 22 Nov 2026, 08:33",
  onSync,
  syncDisabled = false,
  notice,
  onSeeMore,
  onShowAll,
  onSave,
  onDelete,
  onInstallment,
  addDisabled = false,
  loggedIn = false,
  onLogIn,
  user = null,
  categories = CATEGORIES,
  beneficiaries = NO_PEOPLE,
  plans = NO_PLANS,
  onSignOut = null,
  onImport = null,
  onSettings = null,
  onCategories = null,
  onLibrary = null,
  onResetLedger = null,
  onPlanner = undefined,
  onSavePlan = undefined,
  onDeletePlan = undefined,
}) {
  const [planEdit, setPlanEdit] = useState(null);
  const [planNew, setPlanNew] = useState(false);
  // "Can I afford?" and Insights slide over the dashboard like Profile does.
  const [sub, setSub] = useState(() => (dashboardSub() === "profile" ? "" : dashboardSub()));
  const [subDir, setSubDir] = useState("");
  const subTimer = useRef(0);
  const [planFormKey, setPlanFormKey] = useState(0);
  const iconUid = useId().replaceAll(':', "");
  useHolidayYears();
  const { offset: monthOffset } = useViewMonth();
  const skipPillReplay = useRef(true);
  useEffect(() => {
    if (skipPillReplay.current) {
      skipPillReplay.current = false;
      return;
    }
    const root = document.querySelector("main.dash");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {return;}
    // A finished CSS animation does not replay when the month text changes.
    // One layout read restarts them all; a read per pill forces a layout each.
    const pills = root.querySelectorAll(".pill");
    pills.forEach((node) => { node.style.animation = "none"; });
    void root.offsetWidth;
    pills.forEach((node) => { node.style.animation = "pill-in 0.4s ease-out both"; });
  }, [monthOffset]);
  const [logOpen, setLogOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editDraft, setEditDraft] = useState(null);
  const [detail, setDetail] = useState(null);
  const [planDetail, setPlanDetail] = useState(null);
  const [paying, setPaying] = useState(null);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    function onAdd() {
      setFormKey((key) => key + 1);
      setLogOpen(true);
    }
    window.addEventListener("freya-add-transaction", onAdd);
    return () => window.removeEventListener("freya-add-transaction", onAdd);
  }, []);
  const [walletId, setWalletId] = useState("all");
  const [profileOpen, setProfileOpen] = useState(() => dashboardSub() === "profile");
  const [profileDir, setProfileDir] = useState("");
  const profileTimer = useRef(0);
  // Read on every render, so a value synced from the ledger shows.
  const withSavings = includeSavings();
  const now = new Date();
  const startDay = monthStartDay();
  const transactions = transactionsProp ?? sampleTransactions(now);
  useEffect(() => {
    if (transactionsProp === undefined) {return;}
    adoptMonth(monthOffsetFor(transactionsProp, now, startDay));
  }, [transactionsProp, now.getFullYear(), now.getMonth(), startDay]);
  const wallets = walletsProp ?? WALLETS;
  const canFilter = transactions.some((row) => row.wallet_id);
  const visible = !canFilter || walletId === "all" ? transactions : transactions.filter((row) => row.wallet_id === walletId);
  const { start: rangeStart, end: rangeEnd, asOf: today } = labeledPeriod(now, monthOffset, startDay);
  const view = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), 1);
  const monthEnd = monthOffset < 0 ? new Date(view.getFullYear(), view.getMonth() + 1, 0) : null;
  const realDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const liquidityThrough = monthEnd && utcDay(realDay) < utcDay(monthEnd) ? realDay : monthEnd;
  const balances = balancesFor(transactions, liquidityThrough);
  const listed = walletId === "all" ? wallets : wallets.filter((wallet) => wallet.id === walletId);
  const visibleWallets = balances
    ? listed.map((wallet) => ({ ...wallet, balance: balances.get(wallet.id) ?? 0 }))
    : listed;
  const banner = notice === undefined && transactionsProp === undefined ? SAMPLE_NOTICE : notice;
  const months = transactionMonthSpan(transactions, now, startDay);
  function showProfile(open, after, still = false) {
    window.clearTimeout(profileTimer.current);
    // Survives the Dashboard unmounting when another tab is open, so the Dashboard tab returns to Profile.
    keepDashboardSub(open ? "profile" : "");
    if (still || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setProfileDir("");
      setProfileOpen(open);
      after?.();
      return;
    }
    setProfileDir(open ? "forward" : "back");
    setProfileOpen(open);
    if (!open) {
      profileTimer.current = window.setTimeout(() => {
        setProfileDir("");
        after?.();
      }, 450);
    }
  }
  // Profile's links go further in, so the next page comes from the right, over Profile.
  function leaveProfile(open) {
    slidePage(true, () => {
      showProfile(false, undefined, true);
      open();
    });
  }
  function showSub(next, still = false) {
    window.clearTimeout(subTimer.current);
    if (still || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSub(next);
      setSubDir("");
      return;
    }
    if (next) {setSub(next);}
    setSubDir(next ? "forward" : "back");
    subTimer.current = window.setTimeout(() => {
      setSub(next);
      setSubDir("");
    }, 450);
  }
  function showPage(next, still) {
    if (profileOpen !== (next === "profile")) {showProfile(next === "profile", undefined, still);}
    const page = next === "profile" ? "" : next;
    if (sub !== page) {showSub(page, still);}
  }
  function openPage(next) {
    recordPage("dashboard", { sub: next });
    showPage(next);
  }
  function closePage(how) {
    if (goBack("dashboard", how?.still)) {return;}
    recordPage("dashboard", { replace: true });
    showPage("", how?.still);
  }
  const showPageRef = useRef(showPage);
  showPageRef.current = showPage;
  useEffect(() => {
    // Afford and Insights reopen through history only, not when the Dashboard tab is opened again.
    if (dashboardSub() !== "profile") {keepDashboardSub("");}
    function onPop(event) {
      if (event.state?.view && event.state.view !== "dashboard") {return;}
      showPageRef.current(event.state?.sub ?? "", !popMoves());
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const profileLive = useRef(false);
  profileLive.current = profileOpen || profileDir === "forward" || profileDir === "back";
  const closePageRef = useRef(closePage);
  closePageRef.current = closePage;
  useEffect(() => {
    function onRoot(event) {
      if (event.detail !== "dashboard" || !profileLive.current) {return;}
      closePageRef.current();
    }
    window.addEventListener("freya-tab-root", onRoot);
    return () => window.removeEventListener("freya-tab-root", onRoot);
  }, []);
  const profileShown = profileOpen || profileDir === "back";
  const cash = plannerCash(plans, categories, beneficiaries, visible, startDay, today);
  // Free to spend and "Can I afford it?" are about now and all wallets: plans are not tied to the wallet being viewed.
  const liveToday = labeledPeriod(now, 0, startDay).asOf;
  // Through today, so installments billed in later months are not debt yet.
  const spendBalances = balancesFor(transactions, now);
  const liveWallets = spendBalances ? wallets.map((wallet) => ({ ...wallet, balance: spendBalances.get(wallet.id) ?? 0 })) : wallets;
  const liveCash = monthOffset === 0 && visible === transactions ? cash : plannerCash(plans, categories, beneficiaries, transactions, startDay, liveToday);
  // Free to spend follows a past month, read on its last day so the next salary is not counted.
  // shortcut: months ahead show today's figures, until future income is projected.
  const closed = monthOffset < 0;
  const closedBalances = closed ? balancesFor(transactions, rangeEnd) : null;
  const keepWallets = closedBalances ? wallets.map((wallet) => ({ ...wallet, balance: closedBalances.get(wallet.id) ?? 0 })) : liveWallets;
  // The transfer goes from the fullest everyday wallet to the fullest savings one.
  const fullest = (list) => list.reduce((best, wallet) => (!best || wallet.balance > best.balance ? wallet : best), null);
  const spendable = liveWallets.filter(countsTowardRunway);
  const savingFrom = fullest(spendable.filter((wallet) => !isSavings(wallet)));
  const savingTo = fullest(spendable.filter(isSavings));
  return (
    <div className="dash-stage" data-dir={profileDir || undefined} data-sub={subDir || undefined}>
    {sub === "afford" ? (
      <AffordPage
        cash={liveCash}
        wallets={liveWallets}
        withSavings={withSavings}
        onBack={closePage}
        onAddToPlan={onSavePlan ? ({ name, amount, walletId }) => {
          setPlanEdit({ id: "", kind: "once", name, amount, category: "", categoryL2: "", personId: "", frequency: "", every: "", date: new Date().toISOString().slice(0, 10), walletId, paidMonth: "", transactionId: "", rowNumber: 0 });
          setPlanFormKey((key) => key + 1);
        } : undefined}
      />
    ) : null}
    {sub === "insights" ? (
      // Runway is about now and every wallet, so it ignores the wallet filter.
      <InsightsPage
        wallets={liveWallets}
        transactions={transactions}
        plans={plans}
        startDay={startDay}
        today={now}
        onBack={closePage}
        onShowCategory={onShowAll ? (category, offset) => {
          chooseMonth(offset);
          onShowAll({ category, person: "all" });
        } : undefined}
        onMoveToSavings={onSave && !addDisabled && savingFrom && savingTo ? (amount) => {
          setEditDraft({ ...freshDraft(wallets, categories), type: "TRANSFER", amount: String(amount), account: savingFrom.id, toAccount: savingTo.id });
          setFormKey((key) => key + 1);
          setLogOpen(true);
        } : undefined}
      />
    ) : null}
    <main className="dash is-dashboard" style={sub && !subDir ? { display: "none" } : undefined}>
      <header className="dash-bar">
        <button type="button" className="dash-title" onClick={onMenu}>
          <span className="dash-title-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(dashboardIcon, iconUid) }} />
          Dashboard
        </button>
        <div className="dash-brand">
          <img src={logomarkNav} alt="" width="24" height="24" />
          <img src={wordmarkNav} alt="Freya" width="109" height="24" />
        </div>
        <button
          type="button"
          className="dash-avatar"
          aria-label="Profile"
          onClick={() => {
            if (window.matchMedia("(width < 1024px)").matches) {openPage("profile");}
          }}
        >
          {user?.picture ? (
            <img src={user.picture} alt="" referrerPolicy="no-referrer" />
          ) : user ? (
            <span aria-hidden="true">{(user.name || user.email || "?").slice(0, 1)}</span>
          ) : (
            <span className="dash-guest" aria-hidden="true" dangerouslySetInnerHTML={{ __html: guestUserMark(iconUid) }} />
          )}
        </button>
        <div className="dash-actions">
          <div className="dash-sync">
            <p>
              <span className="dash-dot" />
              {syncedLabel}
            </p>
            <Button variant="secondary" icon={buttonIcons.sync} onClick={onSync} disabled={syncDisabled}>Sync</Button>
          </div>
          {loggedIn ? (
            <Button className="dash-add" variant="primary" icon={buttonIcons.addOutline} disabled={addDisabled} onClick={() => { setEditDraft(null); setFormKey((key) => key + 1); setLogOpen(true); }}>Add transaction</Button>
          ) : (
            <Button className="dash-add is-login" variant="primary" onClick={onLogIn}>Sign in with Google</Button>
          )}
          <WalletDropdown className="dash-wallets-bar" wallets={wallets} value={walletId} onChange={setWalletId} />
        </div>
      </header>
      <div className="dash-content">
        <div className="dash-period">
          <div className="dash-period-main">
            <span className="dash-prev">
              <Button variant="navigation" icon={buttonIcons.arrowLeft} aria-label="Previous month" disabled={monthOffset <= months.min} onClick={() => stepMonth(-1, months.min, months.max)} />
            </span>
            <MonthPicker view={view} offset={monthOffset} min={months.min} max={months.max} range={formatRange(rangeStart, rangeEnd)} />
            <Button variant="navigation" icon={buttonIcons.arrowRight} aria-label="Next month" disabled={monthOffset >= months.max} onClick={() => stepMonth(1, months.min, months.max)} />
          </div>
          <WalletDropdown className="dash-wallets-period" wallets={wallets} value={walletId} onChange={setWalletId} />
        </div>
        {banner ? (
          <Notification tone="notice" title={banner.title}>
            {banner.detail}
          </Notification>
        ) : null}
        <section className="dash-grid" aria-label="Summary">
          <div className="dash-balance">
            <LiquidityCard wallets={visibleWallets} today={today} periodStartDay={startDay} monthEnd={monthEnd} />
            <FreeToSpendCard
              wallets={keepWallets}
              cash={liveCash}
              withSavings={withSavings}
              today={closed ? rangeEnd : liveToday}
              closed={closed}
              periodStartDay={startDay}
              onAfford={() => openPage("afford")}
              onInsight={() => openPage("insights")}
            />
          </div>
          <CashflowCard transactions={visible} today={today} includeTransfers={walletId !== "all"} startDay={startDay} />
          <ExpenseCard transactions={visible} categories={categories} today={today} startDay={startDay} />
        </section>
        <section className="dash-span" aria-label="Budget">
          <BudgetCard budgetFigures={cash.budgetFigures} categories={categories} onSeeMore={onPlanner} />
        </section>
        <section className="dash-grid is-trends" aria-label="Spending by category">
          <SpendingCard transactions={visible} categories={categories} today={today} startDay={startDay} />
          <TrendCardV4 transactions={visible} today={now} focus={today} />
        </section>
        <section className="dash-span" aria-label="Calendar">
          <CalendarCard planLogo={planLogo} plans={plans} upcoming={upcomingPlans(plans, now)} categories={categories} wallets={wallets} transactions={visible} today={now} focus={today} onToday={() => chooseMonth(Math.min(0, months.max))} onSeeMore={onPlanner} onAddPlan={onSavePlan ? () => { setPlanFormKey((key) => key + 1); setPlanNew(true); } : undefined} onOpenUpcoming={(row) => setPlanDetail(plans.find((plan) => plan.id === row.id) ?? null)} />
        </section>
        <section className="dash-grid is-trends" aria-label="Trends">
          <CashflowCardV2 transactions={visible} today={now} focus={today} />
          <TrendCardV3 transactions={visible} today={now} focus={today} />
        </section>
        <section className="dash-span" aria-label="Transactions">
          <TransactionListCard
            transactions={visible}
            categories={categories}
            wallets={wallets}
            today={today}
            onSeeMore={onSeeMore ?? (() => { window.location.hash = "transactions"; })}
            onOpen={setDetail}
          />
        </section>
      </div>
      <AddTransactionCardV2 key={formKey} open={logOpen} wallets={wallets} categories={categories} beneficiaries={beneficiaries} heading={editDraft?.transactionId ? "Edit transaction" : "Add transaction"} initial={editDraft} onClose={() => { setLogOpen(false); setEditDraft(null); }} onSave={(draft) => onSave?.(draft)} />
      <TransactionDetails
        row={detail}
        lines={linesFor(detail, transactions)}
        transactions={transactions}
        categories={categories}
        wallets={wallets}
        onClose={() => setDetail(null)}
        onDelete={async () => {
          if (!detail?.transaction_id || !onDelete) {return;}
          await onDelete(detail.transaction_id);
          setDetail(null);
          setToast("Deleted !");
        }}
        onEdit={() => {
          setEditDraft(draftFromRow(detail, beneficiaries, linesFor(detail, transactions)));
          setDetail(null);
          setLogOpen(true);
        }}
        onInstallment={onInstallment ? async (row, months, ids, purchase) => {
          await onInstallment(row, months, ids, purchase);
          setToast(ids ? "Updated !" : "Converted !");
        } : undefined}
      />
      {/* Edit and delete live in the planner; both hand off there. */}
      <TransactionDetails
        subpage={paying ? (
          <PlanPayCard
            plan={paying}
            transactions={transactions}
            categories={categories}
            wallets={wallets}
            takenIds={linkedReceipts(plans)}
            onPick={async (transactionId) => {
              await onSavePlan(paying, paymentDraft(paying, "paid", new Date(), startDay, transactionId));
              setPaying(null);
              setPlanDetail(null);
              setToast("Marked paid");
            }}
            onClose={() => turnPage("back", () => setPaying(null))}
          />
        ) : null}
        heading="Plan details"
        logo={planDetail ? planLogo(planDetail) : undefined}
        hideAccount
        hideTime
        when={planDetail ? planWhen(planDetail) : ""}
        facts={planDetail ? [
          { label: "Type", value: planDetail.kind === "once" ? "One time" : "Recurring" },
          ...(planDetail.kind === "recurring" && planDetail.frequency ? [{ label: "Frequency", value: planDetail.frequency[0].toUpperCase() + planDetail.frequency.slice(1) }] : []),
          ...paidWith(planDetail, transactions, startDay),
        ] : []}
        row={planDetail ? {
          transaction_id: planDetail.id,
          type: "EXPENSE",
          amount: planDetail.amount,
          category_l1: planDetail.category || planDetail.name,
          category_l2: planDetail.categoryL2,
          name: planDetail.name,
          date: planDetail.date ? new Date(`${planDetail.date}T00:00:00`) : new Date(),
          time: "",
          wallet_id: "",
          beneficiary: beneficiaries.find((item) => item.id === planDetail.personId)?.name || "",
          note: "",
        } : null}
        categories={categories}
        wallets={wallets}
        paid={planDetail ? isPlanPaid(planDetail, currentDue(planDetail, new Date()), startDay) : false}
        onTogglePaid={planDetail && onSavePlan && (planDetail.kind === "once" || planDetail.kind === "recurring") ? () => {
          if (!isPlanPaid(planDetail, currentDue(planDetail, new Date()), startDay)) {
            turnPage("forward", () => setPaying(planDetail));
            return undefined;
          }
          return onSavePlan(planDetail, paymentDraft(planDetail, "pending", new Date(), startDay)).then(() => {
            setPlanDetail(null);
            setToast("Marked unpaid");
          });
        } : undefined}
        onClose={() => setPlanDetail(null)}
        onDelete={onDeletePlan ? async () => {
          await onDeletePlan(planDetail);
          setPlanDetail(null);
          setToast("Deleted !");
        } : undefined}
        onEdit={onSavePlan ? () => {
          setPlanEdit(planDetail);
          setPlanFormKey((key) => key + 1);
          setPlanDetail(null);
        } : undefined}
      />
      <PlanComposer
        key={`plan-${planFormKey}`}
        open={Boolean(planEdit) || planNew}
        initial={planEdit}
        categories={categories}
        beneficiaries={beneficiaries}
        onClose={() => { setPlanEdit(null); setPlanNew(false); }}
        onSave={onSavePlan}
      />
      {toast ? <ActionToast onDone={() => setToast(null)}>{toast}</ActionToast> : null}
    </main>
    {profileShown ? (
      <Profile
        user={user}
        onBack={closePage}
        onImport={onImport ? () => leaveProfile(onImport) : null}
        onSettings={onSettings ? () => leaveProfile(onSettings) : null}
        onCategories={onCategories ? () => leaveProfile(onCategories) : null}
        onLibrary={onLibrary ? () => leaveProfile(onLibrary) : null}
        onSignOut={onSignOut}
        onResetLedger={onResetLedger}
        onLogIn={onLogIn}
        loginDisabled={syncDisabled}
      />
    ) : null}
    </div>
  );
}

function rowDate(row) {
  const date = row.date instanceof Date ? row.date : new Date(row.date);
  return Number.isNaN(date.getTime()) ? null : date;
}

function monthIndex(date, now, startDay) {
  const month = activeMonth(date, startDay);
  const nowMonth = activeMonth(now, startDay);
  return (month.getFullYear() - nowMonth.getFullYear()) * 12 + (month.getMonth() - nowMonth.getMonth());
}

/** Offsets of the first and last labeled months that contain a transaction. */
export function transactionMonthSpan(transactions, now, startDay = 25) {
  let min = null;
  let max = null;
  for (const row of transactions) {
    const date = rowDate(row);
    if (!date) {continue;}
    const index = monthIndex(date, now, startDay);
    if (min === null || index < min) {min = index;}
    if (max === null || index > max) {max = index;}
  }
  if (min === null) {return { min: 0, max: 0 };}
  return { min, max };
}

export function monthOffsetFor(transactions, now, startDay = 25) {
  // Future-dated rows (installments) must not move the opening view past the current month.
  return Math.min(transactionMonthSpan(transactions, now, startDay).max, 0);
}

const spanCheck = transactionMonthSpan(
  [{ date: "2025-12-01" }, { date: "not-a-date" }],
  new Date(2026, 11, 11),
);
if (spanCheck.min !== spanCheck.max || spanCheck.max >= 0 || transactionMonthSpan([], new Date(2026, 11, 11)).min !== 0) {
  throw new Error("month span must stay inside transaction months");
}



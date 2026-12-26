import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CategoriesPage } from "../library/src/components/CategoriesPage.jsx";
import { Dashboard } from "./pages/Dashboard";
import { Transactions } from "./pages/Transactions";
import { Accounts } from "../library/src/components/Accounts.jsx";
import { InvestmentsPage } from "../library/src/components/InvestmentsPage.jsx";
import { Planner } from "../library/src/components/Planner.jsx";
import { BudgetReport } from "../library/src/components/BudgetReport.jsx";
import { Analytics } from "../library/src/components/Analytics.jsx";
import { formatSynced } from "./domain/money";
import { libraryRows, saveDraft } from './pages/Dashboard';
import type { LibraryDraft } from './pages/Dashboard';
import { ImportPage } from "../library/src/components/ImportPage.jsx";
import { SettingsPage } from "../library/src/components/SettingsPage.jsx";
import { UxGoalsPage } from "../library/src/components/UxGoalsPage.jsx";
import { LogDialog } from "./components/LogDialog";
import { pageScroller, Sidebar as LibrarySidebar, slidePage, slideTabs } from "../library/src/components/Sidebar.jsx";
import { DesignSystem } from "../library/src/components/DesignSystem.jsx";
import { dashboardSub, goBack, keepDashboardSub, pageChain, popMoves, recordPage } from "../library/src/navHistory.js";
import { AuthCard } from "../library/src/components/AuthCard.jsx";
import { blockTextSelection, onNumericCopy } from "../library/src/numericCopy.js";
import { PullToRefresh } from "../library/src/components/PullToRefresh.jsx";
import { UpdateToast } from "../library/src/components/UpdateToast.jsx";
import "../library/src/tokens.css";
import { useAppUpdate } from "./useAppUpdate";

const Sidebar = LibrarySidebar as (props: {
  page?: string;
  mobileOpen?: boolean;
  onClose?: () => void;
  onNavigate?: (id: string, how?: { still?: boolean }) => void;
  onLogIn?: () => void;
  canAdd?: boolean;
  onSignOut?: () => void;
  loginDisabled?: boolean;
  user?: { name: string; email: string; picture?: string } | null;
  showCreateLedger?: boolean;
  onCreateLedger?: () => void;
}) => ReturnType<typeof LibrarySidebar>;
import { isLibraryPath, LedgerProvider, useLedger } from "./state/LedgerContext";
import type { AppView } from "./state/LedgerContext";

function viewUrl(view: AppView) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return view === "system" ? `${base}/library` : `${base}/`;
}

export function App() {
  const reload = useAppUpdate();
  return (
    <LedgerProvider>
      <Frame onUpdate={reload ?? undefined} />
      <LogDialog />
      {reload ? <UpdateToast onReload={reload} /> : null}
    </LedgerProvider>
  );
}

function Frame({ onUpdate }: { onUpdate?: () => void }) {
  const ledger = useLedger();
  const [menuOpen, setMenuOpen] = useState(false);
  const [investmentTab, setInvestmentTab] = useState("All");
  const [txWallet, setTxWallet] = useState("all");
  const [txFilter, setTxFilter] = useState<{ category: string; person: string } | null>(null);
  // The month a link opens Transactions on. Null opens the latest one.
  const [txMonth, setTxMonth] = useState<number | null>(null);
  // The page that opened Transactions with a filter: "view" or "view/sub". Empty when it is the tab itself.
  const [txFrom, setTxFrom] = useState("");
  const child = ledger.view === "transactions" && txFrom !== "";
  const inside = ledger.gate === "simulation" || ledger.gate === "app";

  useEffect(() => {
    document.addEventListener("copy", onNumericCopy);
    document.addEventListener("selectstart", blockTextSelection);
    return () => {
      document.removeEventListener("copy", onNumericCopy);
      document.removeEventListener("selectstart", blockTextSelection);
    };
  }, []);

  useEffect(() => {
    const library = inside && (ledger.view === "dashboard" || ledger.view === "transactions" || ledger.view === "accounts" || ledger.view === "analytics" || ledger.view === "planner" || ledger.view === "budgets" || ledger.view === "system" || ledger.view === "import" || ledger.view === "settings" || ledger.view === "categories" || ledger.view === "ux" || ledger.view === "investments");
    document.documentElement.classList.toggle("is-library", library);
    return () => document.documentElement.classList.remove("is-library");
  }, [inside, ledger.view]);

  // Phones: a page keeps its scroll while a deeper page or another tab is open. A page opened from its parent starts at the top.
  const scrolls = useRef(new Map<string, number>());
  const shown = useRef<string>(ledger.view);
  useEffect(() => {
    function onScroll(event: Event) {
      if (event.target instanceof HTMLElement && event.target === pageScroller()) {
        // Insights and Can I afford it? are Dashboard sub-pages with their own scroll.
        const sub = shown.current === "dashboard" ? window.history.state?.sub : "";
        scrolls.current.set(sub ? `dashboard/${sub}` : shown.current, event.target.scrollTop);
      }
    }
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, []);
  useLayoutEffect(() => {
    const key = child ? `transactions/${txFrom}` : ledger.view;
    const last = shown.current;
    if (last === key) {return;}
    shown.current = key;
    if (!window.matchMedia("(width < 1024px)").matches) {return;}
    const parents = pageChain(ledger.view, "", child ? txFrom : undefined).slice(0, -1);
    const scroller = pageScroller();
    if (scroller) {scroller.scrollTop = parents.some((entry) => entry.view === last) ? 0 : scrolls.current.get(ledger.view === "dashboard" && dashboardSub() ? `dashboard/${dashboardSub()}` : key) ?? 0;}
  }, [ledger.view, child, txFrom]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {setMenuOpen(false);}
    }
    function onResize() {
      if (window.innerWidth >= 1024) {setMenuOpen(false);}
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    if (!isLibraryPath()) {return;}
    ledger.setView("system");
  }, [ledger.gate]);

  useEffect(() => {
    function sync(event: PopStateEvent) {
      const view: AppView = isLibraryPath() ? "system" : event.state?.view ?? "dashboard";
      setMenuOpen(false);
      if (view === ledger.view) {return;}
      // Transactions opened from another page is one level deeper, not a tab.
      const from = view === "transactions" && event.state?.depth ? event.state.from : "";
      const open = () => {
        setTxFrom(from);
        ledger.setView(view);
      };
      if (!popMoves()) {open();}
      else if (child || from) {slidePage(!child, open);}
      else {slideTabs(ledger.view, view, open);}
    }
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [ledger, child]);

  // Records every view change, whoever made it. Changes that came from history already match their entry.
  const recording = useRef(false);
  useEffect(() => {
    if (!inside || isLibraryPath()) {
      recording.current = false;
      return;
    }
    const entering = !recording.current;
    recording.current = true;
    if (!entering && window.history.state?.view === ledger.view) {return;}
    recordPage(ledger.view, { sub: ledger.view === "dashboard" ? dashboardSub() : "", url: viewUrl(ledger.view), replace: entering, parent: child ? txFrom : undefined });
  }, [inside, ledger.view]);

  /** Back arrow and swipe: a history step when the parent is right below, else the parent takes this entry's place. */
  function backTo(parent: string, still = false) {
    if (goBack(parent, still)) {return;}
    const [name, sub = ""] = parent.split("/");
    const view = name as AppView;
    if (view === "dashboard") {keepDashboardSub(sub);}
    recordPage(view, { sub, url: viewUrl(view), replace: true });
    if (still) {ledger.setView(view);}
    else {slidePage(false, () => ledger.setView(view));}
  }

  /** Settings, Import, Library, UX goals and Categories sit on the profile page, a Dashboard sub-page. */
  function backToProfile(how?: { still?: boolean }) {
    backTo("dashboard/profile", how?.still);
  }

  /** Opens Transactions one level below the page that asked, so Back returns there. */
  function openTransactions(from: string, wallet: string, filter: { category: string; person: string } | null, month: number | null = null) {
    slidePage(true, () => {
      setTxWallet(wallet);
      setTxFilter(filter);
      setTxMonth(month);
      setTxFrom(from);
      ledger.setView("transactions");
    });
  }

  if (!isLibraryPath() && (ledger.gate === "login" || ledger.gate === "opening")) {
    return (
      <AuthCard
        layout="split"
        title="Your money. Your control."
        copy="Freya logs your income and expenses, then shows the month as cashflow. The records stay yours, in the browser or in a Google Sheet you can edit."
        error={ledger.authError}
        primary={ledger.gate === "opening" && !ledger.authError ? "Opening your ledger…" : "Sign in with Google"}
        onPrimary={ledger.signIn}
        primaryDisabled={ledger.busy || (ledger.gate === "opening" && !ledger.authError)}
        secondary={ledger.gate === "login" ? "Try simulation" : undefined}
        onSecondary={ledger.enterSimulation}
        version={`v${__APP_VERSION__}`}
        onUpdate={onUpdate}
      />
    );
  }

  if (!isLibraryPath() && ledger.gate === "choose") {
    return (
      <AuthCard
        title="Choose a ledger"
        copy="Freya found more than one sheet it created. Open one, or make another."
        error={ledger.authError}
        choices={ledger.choices.map((choice) => ({
          id: choice.id,
          title: choice.title,
          detail: editedLabel(choice.modifiedTime),
        }))}
        onChoose={ledger.openChoice}
        primary={ledger.busy ? "Creating ledger…" : "Create another"}
        onPrimary={ledger.createSheet}
        primaryDisabled={ledger.busy}
        onSignOut={ledger.signOut}
      />
    );
  }

  if (!isLibraryPath() && ledger.gate === "create") {
    return (
      <AuthCard
        layout="split"
        mark="ledger"
        google={false}
        legal={false}
        title="Create ledger"
        copy="Freya makes a Google Sheet with the transaction tabs. You can edit rows there, and Freya reads them back."
        error={ledger.authError}
        primary={ledger.busy ? "Creating ledger…" : "Create Ledger"}
        onPrimary={ledger.createSheet}
        primaryDisabled={ledger.busy}
        secondary="Try simulation"
        onSecondary={ledger.enterSimulation}
        version={`v${__APP_VERSION__}`}
        onUpdate={onUpdate}
      />
    );
  }

  return (
    <div className="lib-shell">
      <Sidebar
        page={ledger.view}
        mobileOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        onNavigate={(id: string, how?: { still?: boolean }) => {
          if (id === "dashboard") {keepDashboardSub("");}
          if (id === "dashboard" || id === "transactions" || id === "categories" || id === "system" || id === "accounts" || id === "analytics" || id === "planner" || id === "budgets" || id === "import" || id === "settings" || id === "ux") {
            const open = () => {
              if (id === "transactions") {setTxWallet("all"); setTxFilter(null); setTxMonth(null); setTxFrom("");}
              ledger.setView(id);
              // The login gate reads the path on the next render, so a path change is recorded here, not in the effect.
              if (window.location.pathname !== viewUrl(id)) {recordPage(id, { url: viewUrl(id) });}
            };
            // Tab bar taps swap the page without the slide.
            if (how?.still) {open();}
            else {slideTabs(ledger.view, id, open);}
          }
          setMenuOpen(false);
        }}
        onLogIn={ledger.session ? undefined : ledger.signIn}
        canAdd={ledger.gate === "simulation"}
        onSignOut={ledger.session ? ledger.signOut : undefined}
        loginDisabled={ledger.busy}
        user={ledger.session ? { name: ledger.session.name, email: ledger.session.email, picture: ledger.session.picture } : null}
        showCreateLedger={Boolean(ledger.session) && !ledger.sheet}
        onCreateLedger={ledger.createSheet}
      />
      <PullToRefresh
        onRefresh={ledger.sync}
        busy={ledger.busy}
        // Only the pages that have a Sync button.
        disabled={!["dashboard", "transactions", "accounts", "analytics", "planner", "budgets", "investments"].includes(ledger.view)}
      />
      <div className="lib-page">
      {ledger.view === "transactions" ? (
        <Transactions onMenu={() => setMenuOpen(true)} initialWallet={txWallet} initialFilter={txFilter} initialMonth={txMonth} onBack={child ? (how?: { still?: boolean }) => backTo(txFrom, how?.still) : null} />
      ) : ledger.view === "analytics" ? (
        <Analytics
          onMenu={() => setMenuOpen(true)}
          plans={ledger.plans}
          investments={ledger.investments}
          addDisabled={!ledger.schema.ok || ledger.busy}
          transactions={libraryRows(ledger)}
          wallets={ledger.wallets}
          syncedLabel={`Synced ${formatSynced(ledger.syncedAt)}`}
          onSync={ledger.sync}
          syncDisabled={ledger.busy}
          categories={ledger.categories}
          beneficiaries={ledger.beneficiaries}
          onSave={(draft: LibraryDraft) => saveDraft(ledger.addTransaction, draft, ledger.updateTransaction)}
          loggedIn={Boolean(ledger.session) || ledger.gate === "simulation"}
          onLogIn={ledger.signIn}
        />
      ) : ledger.view === "planner" ? (
        <Planner
          onMenu={() => setMenuOpen(true)}
          onBack={(how?: { still?: boolean }) => backTo("dashboard", how?.still)}
          syncedLabel={`Synced ${formatSynced(ledger.syncedAt)}`}
          onSync={ledger.sync}
          syncDisabled={ledger.busy}
          categories={ledger.categories}
          beneficiaries={ledger.beneficiaries}
          plans={ledger.plans}
          transactions={libraryRows(ledger)}
          wallets={ledger.wallets}
          onSave={ledger.savePlan}
          onDelete={ledger.deletePlan}
          onReport={() => slideTabs("planner", "budgets", () => ledger.setView("budgets"))}
          onShowAll={(filter: { category: string; person: string }) => openTransactions("planner", "all", filter)}
        />
      ) : ledger.view === "budgets" ? (
        <BudgetReport
          onBack={(how?: { still?: boolean }) => backTo("planner", how?.still)}
          syncedLabel={`Synced ${formatSynced(ledger.syncedAt)}`}
          onSync={ledger.sync}
          syncDisabled={ledger.busy}
          plans={ledger.plans}
          transactions={libraryRows(ledger)}
          categories={ledger.categories}
          beneficiaries={ledger.beneficiaries}
          onSave={ledger.savePlan}
        />
      ) : ledger.view === "accounts" ? (
        <Accounts
          onMenu={() => setMenuOpen(true)}
          investments={ledger.investments}
          onInvestments={(type: string) => slideTabs("accounts", "investments", () => {
            setInvestmentTab(type);
            ledger.setView("investments");
          })}
          onOpenWallet={(id: string) => openTransactions("accounts", id, null)}
          wallets={ledger.wallets}
          syncedLabel={`Synced ${formatSynced(ledger.syncedAt)}`}
          onSync={ledger.sync}
          syncDisabled={ledger.busy}
          onSave={(draft: LibraryDraft) => saveDraft(ledger.addTransaction, draft, ledger.updateTransaction)}
          addDisabled={!ledger.schema.ok || ledger.busy}
          loggedIn={Boolean(ledger.session) || ledger.gate === "simulation"}
          onLogIn={ledger.signIn}
          categories={ledger.categories}
          beneficiaries={ledger.beneficiaries}
        />
      ) : ledger.view === "investments" ? (
        <InvestmentsPage
          initialTab={investmentTab}
          onBack={(how?: { still?: boolean }) => backTo("accounts", how?.still)}
          investments={ledger.investments}
          syncedLabel={`Synced ${formatSynced(ledger.syncedAt)}`}
          onSync={ledger.sync}
          syncDisabled={ledger.busy}
        />
      ) : ledger.view === "import" ? (
        <ImportPage
          onBack={backToProfile}
          rows={ledger.rows}
          categories={ledger.categories}
          wallets={ledger.wallets}
          canWrite={ledger.gate === "simulation" || (Boolean(ledger.sheet && ledger.session) && ledger.schema.ok)}
          onWrite={ledger.importRows}
        />
      ) : ledger.view === "settings" ? (
        <SettingsPage
          onBack={backToProfile}
          transactions={libraryRows(ledger)}
          plans={ledger.plans}
          simulation={ledger.gate === "simulation"}
        />
      ) : ledger.view === "categories" ? (
        <CategoriesPage
          onBack={backToProfile}
          categories={ledger.categories}
          transactions={ledger.rows}
          canWrite={ledger.gate === "simulation" || (Boolean(ledger.sheet && ledger.session) && ledger.schema.ok)}
          onSave={ledger.saveCategory}
        />
      ) : ledger.view === "ux" ? (
        <UxGoalsPage onBack={backToProfile} />
      ) : ledger.view === "system" ? (
        <DesignSystem onBack={backToProfile} />
      ) : (
        <Dashboard
          onMenu={() => setMenuOpen(true)}
          onSeeMore={(month: number) => {
            slideTabs(ledger.view, "transactions", () => {
              setTxWallet("all");
              setTxFilter(null);
              setTxMonth(month);
              setTxFrom("");
              ledger.setView("transactions");
            });
          }}
          onShowAll={(filter: { category: string; person: string }, month: number) => openTransactions("dashboard/insights", "all", filter, month)}
        />
      )}
      </div>
    </div>
  );
}

function editedLabel(iso: string) {
  if (!iso) {return "Last edited unknown";}
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {return "Last edited unknown";}
  return `Edited ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
}

import { useEffect, useRef, useState } from "react";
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
import { isStepBack, Sidebar as LibrarySidebar, slideTabs } from "../library/src/components/Sidebar.jsx";
import { DesignSystem } from "../library/src/components/DesignSystem.jsx";
import { dashboardSub, goBack, keepDashboardSub, popMoves, recordPage } from "../library/src/navHistory.js";
import { AuthCard } from "../library/src/components/AuthCard.jsx";
import { blockTextSelection, onNumericCopy } from "../library/src/numericCopy.js";
import { PullToRefresh } from "../library/src/components/PullToRefresh.jsx";
import "../library/src/tokens.css";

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
  return (
    <LedgerProvider>
      <Frame />
      <LogDialog />
    </LedgerProvider>
  );
}

function Frame() {
  const ledger = useLedger();
  const [menuOpen, setMenuOpen] = useState(false);
  const [txWallet, setTxWallet] = useState("all");
  const [txFilter, setTxFilter] = useState<{ category: string; person: string } | null>(null);
  // Planner is a Dashboard sub-page: on phones the Dashboard tab reopens it from other tabs.
  const plannerKept = useRef(false);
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
    const library = inside && (ledger.view === "dashboard" || ledger.view === "transactions" || ledger.view === "accounts" || ledger.view === "planner" || ledger.view === "budgets" || ledger.view === "system" || ledger.view === "import" || ledger.view === "settings" || ledger.view === "categories" || ledger.view === "ux" || ledger.view === "investments");
    document.documentElement.classList.toggle("is-library", library);
    return () => document.documentElement.classList.remove("is-library");
  }, [inside, ledger.view]);

  useEffect(() => {
    if (ledger.view === "planner") {plannerKept.current = true;}
    else if (ledger.view === "dashboard") {plannerKept.current = false;}
  }, [ledger.view]);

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
      if (popMoves()) {slideTabs(ledger.view, view, () => ledger.setView(view));}
      else {ledger.setView(view);}
    }
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [ledger]);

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
    recordPage(ledger.view, { sub: ledger.view === "dashboard" ? dashboardSub() : "", url: viewUrl(ledger.view), replace: entering });
  }, [inside, ledger.view]);

  /** Back arrow and swipe: a history step when the parent is right below, else the parent takes this entry's place. */
  function backTo(parent: AppView, still = false) {
    if (goBack(parent, still)) {return;}
    recordPage(parent, { url: viewUrl(parent), replace: true });
    if (still) {ledger.setView(parent);}
    else {slideTabs(ledger.view, parent, () => ledger.setView(parent));}
  }

  /** Settings, Import, Library, UX goals and Categories sit on the profile page, a Dashboard sub-page. */
  function backToProfile(how?: { still?: boolean }) {
    if (goBack("dashboard/profile", how?.still)) {return;}
    keepDashboardSub("profile");
    recordPage("dashboard", { sub: "profile", url: viewUrl("dashboard"), replace: true });
    if (how?.still) {ledger.setView("dashboard");}
    else {slideTabs(ledger.view, "dashboard", () => ledger.setView("dashboard"));}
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
      />
    );
  }

  return (
    <div className="lib-shell">
      <Sidebar
        page={ledger.view}
        mobileOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        onNavigate={(target: string, how?: { still?: boolean }) => {
          // Desktop opens the Dashboard itself; only the phone layout returns to Planner.
          // From a deeper page, one Dashboard tap goes all the way home.
          const home = target === "dashboard" && isStepBack(ledger.view, "dashboard");
          const reopen = !home && plannerKept.current && window.matchMedia("(width < 1024px)").matches;
          const id = target === "dashboard" && reopen ? "planner" : target;
          if (home) {keepDashboardSub("");}
          if (id === "dashboard" || id === "transactions" || id === "categories" || id === "system" || id === "accounts" || id === "analytics" || id === "planner" || id === "budgets" || id === "import" || id === "settings" || id === "ux") {
            const open = () => {
              if (id === "transactions") {setTxWallet("all"); setTxFilter(null);}
              ledger.setView(id);
              // The login gate reads the path on the next render, so a path change is recorded here, not in the effect.
              if (window.location.pathname !== viewUrl(id)) {recordPage(id, { url: viewUrl(id) });}
            };
            // Tab bar taps swap the page without the slide, except a step back.
            if (how?.still && !isStepBack(ledger.view, id)) {open();}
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
        <Transactions onMenu={() => setMenuOpen(true)} initialWallet={txWallet} initialFilter={txFilter} />
      ) : ledger.view === "analytics" ? (
        <Analytics
          onMenu={() => setMenuOpen(true)}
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
          onShowAll={(filter: { category: string; person: string }) => {
            slideTabs(ledger.view, "transactions", () => {
              setTxWallet("all");
              setTxFilter(filter);
              ledger.setView("transactions");
            });
          }}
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
          plans={ledger.plans}
          investments={ledger.investments.positions}
          onInvestments={() => slideTabs("accounts", "investments", () => ledger.setView("investments"))}
          onOpenWallet={(id: string) => {
            slideTabs(ledger.view, "transactions", () => {
              setTxWallet(id);
              setTxFilter(null);
              ledger.setView("transactions");
            });
          }}
          transactions={libraryRows(ledger)}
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
          onSeeMore={() => {
            slideTabs(ledger.view, "transactions", () => {
              setTxWallet("all");
              setTxFilter(null);
              ledger.setView("transactions");
            });
          }}
          onShowAll={(filter: { category: string; person: string }) => {
            slideTabs(ledger.view, "transactions", () => {
              setTxWallet("all");
              setTxFilter(filter);
              ledger.setView("transactions");
            });
          }}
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

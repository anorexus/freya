import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { sheetUrl } from "../data/googleSheet";
import { formatSynced } from "../domain/money";
import { useLedger } from '../state/LedgerContext';
import type { AppView } from '../state/LedgerContext';
import { Button as LibraryButton } from "../../library/src/components/Button.jsx";

const Button = LibraryButton as (props: {
  children?: ReactNode;
  variant?: string;
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
}) => ReturnType<typeof LibraryButton>;
import { IconClock, IconDashboard, IconList, IconSearch, IconTrend } from "./Icons";

// Global "/" hotkey is off. Set true to restore (also in library/src/components/Sidebar.jsx).
const SHORTCUTS_ENABLED = false;

const NAV: Array<{ id: AppView; label: string; icon: ReactNode }> = [
  { id: "dashboard", label: "Dashboard", icon: <IconDashboard /> },
  { id: "transactions", label: "Transactions", icon: <IconList /> },
  { id: "categories", label: "Categories", icon: <IconTrend /> },
];

export function Shell({ children }: { children: ReactNode }) {
  const ledger = useLedger();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!SHORTCUTS_ENABLED || event.key !== "/" ||event.metaKey || event.ctrlKey || event.altKey) {return;}
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {return;}
      event.preventDefault();
      document.getElementById("fy-search")?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const crumb = NAV.find((item) => item.id === ledger.view)?.label ?? "Dashboard";

  return (
    <div className="fy-app">
      <div className="fy-shell">
        <aside className="fy-sidebar">
          <div className="fy-brand">
            <span className="fy-mark" aria-hidden="true" />
            <span className="fy-brand-name">Freya</span>
          </div>
          <label className="fy-search">
            <IconSearch />
            <input
              id="fy-search"
              type="search"
              placeholder="Search"
              aria-label="Search transactions"
              value={ledger.query}
              onChange={(event) => ledger.setQuery(event.target.value)}
            />
            <span className="fy-kbd">/</span>
          </label>
          <nav className="fy-nav" aria-label="Primary">
            {NAV.map((item) => (
              <button
                key={item.id}
                className={ledger.view === item.id ? "fy-nav-item is-active" : "fy-nav-item"}
                type="button"
                aria-current={ledger.view === item.id ? "page" : undefined}
                onClick={() => ledger.setView(item.id)}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>
          <div className="fy-sidebar-foot">
            <strong>{ledger.sheet ? "Sheet connected" : ledger.isSample ? "Sample ledger" : "Local ledger"}</strong>
            {ledger.sheet
              ? [ledger.sheet.title, ledger.session?.email, ledger.schema.ok ? "headers match the M1 contract" : "headers need repair"]
                  .filter(Boolean)
                  .join(" · ")
              : ledger.schema.ok
                ? "Headers match the M1 contract"
                : "Sheet contract is broken"}
          </div>
          {ledger.authError ? <p className="fy-help is-error">{ledger.authError}</p> : null}
          {ledger.session ? (
            <Button variant="nude" className="fy-sidebar-action" onClick={ledger.signOut} disabled={ledger.busy}>
              Sign out
            </Button>
          ) : (
            <Button variant="primary" className="fy-sidebar-action" onClick={ledger.signIn} disabled={ledger.busy}>
              Sign in with Google
            </Button>
          )}
          {ledger.session && !ledger.sheet ? (
            <Button variant="primary" className="fy-sidebar-action" onClick={ledger.createSheet} disabled={ledger.busy}>
              Create Freya sheet
            </Button>
          ) : null}
          {ledger.sheet ? (
            <a className="fy-btn is-nude fy-sidebar-action" href={sheetUrl(ledger.sheet.id)} target="_blank" rel="noreferrer">
              Open sheet
            </a>
          ) : null}
          {!ledger.sheet && (ledger.rows.length > 0 || ledger.issues.length > 0) ? (
            <Button variant="nude" className="fy-sidebar-action" onClick={ledger.clearLedger}>
              Clear ledger
            </Button>
          ) : null}
          {!ledger.sheet && ledger.rows.length === 0 && ledger.issues.length === 0 ? (
            <Button variant="nude" className="fy-sidebar-action" onClick={ledger.loadSample}>
              Load sample
            </Button>
          ) : null}
        </aside>
        <main className="fy-main">
          <div className="fy-topbar">
            <div className="fy-crumb">
              <IconClock />
              {crumb}
            </div>
            <div className="fy-actions">
              <span>Synced {formatSynced(ledger.syncedAt)}</span>
              <Button variant="secondary" onClick={ledger.sync} disabled={ledger.busy}>
                Sync
              </Button>
              <Button variant="primary" disabled={!ledger.schema.ok || ledger.busy} onClick={() => ledger.setLogOpen(true)}>
                Log transaction
              </Button>
            </div>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

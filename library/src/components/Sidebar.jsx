import { useEffect, useId, useRef, useState } from "react";
import logomark from "../assets/nav/logomark.svg";
import wordmark from "../assets/nav/wordmark.svg";
import collapseIcon from "../assets/icon/arrow-left.svg?raw";
import searchIcon from "../assets/icon/search.svg?raw";
import dashboardIcon from "../assets/icon/dashboard.svg?raw";
import transactionsIcon from "../assets/icon/transactions.svg?raw";
import walletIcon from "../assets/icon/wallet.svg?raw";
import settingsIcon from "../assets/icon/settings.svg?raw";
import ledgerIcon from "../assets/icon/ledger.svg?raw";
import logoutIcon from "../assets/icon/logout.svg?raw";
import plusIcon from "../assets/icon/add.svg?raw";
import hamburgerIcon from "../assets/icon/hamburger.svg?raw";
import chevronDown from "../assets/icon/chevron-down.svg?raw";
import googleMark from "../assets/login/google.png";
import profileIcon from "../assets/icon/profile.svg?raw";
import systemIcon from "../assets/icon/system.svg?raw";
import "./Sidebar.css";

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: dashboardIcon, key: "D" },
  { id: "transactions", label: "Transaction", icon: transactionsIcon, key: "T" },
  { id: "accounts", label: "Wallets", icon: walletIcon, key: "W" },
  { id: "system", label: "Library", icon: systemIcon, key: "L" },
];

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: dashboardIcon },
  { id: "transactions", label: "Transactions", icon: hamburgerIcon },
  { id: "add", label: "Add transaction" },
  { id: "accounts", label: "Wallets", icon: walletIcon },
  { id: "settings", label: "Profile", icon: profileIcon },
];

function scopeSvg(svg, uid) {
  return svg
    .replace(/\bid="([^"]+)"/g, (_, name) => `id="${name}-${uid}"`)
    .replace(/url\(#([^)]+)\)/g, (_, name) => `url(#${name}-${uid})`);
}

function Icon({ svg }) {
  const uid = useId().replace(/:/g, "");
  return <span className="side-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
}

export function Sidebar({ page = "dashboard", onNavigate = () => {}, mobileOpen = false, onClose = () => {}, onLogIn = null, onSignOut = null, loginDisabled = false, user = null, showCreateLedger = false, onCreateLedger = null }) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const accountRef = useRef(null);
  const searchRef = useRef(null);
  const items = NAV.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    function onKey(event) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const typing = target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (typing) return;
      const item = NAV.find((entry) => entry.key.toLowerCase() === event.key.toLowerCase());
      if (!item) return;
      event.preventDefault();
      onNavigate(item.id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNavigate]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function onPointer(event) {
      if (!accountRef.current?.contains(event.target)) setMenuOpen(false);
    }
    function onKey(event) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <>
    {mobileOpen ? <button type="button" className="side-backdrop" aria-label="Close menu" onClick={onClose} /> : null}
    <aside className={`${collapsed ? "side is-collapsed" : "side"}${mobileOpen ? " is-drawer" : ""}${menuOpen ? " is-account-open" : ""}`}>
      <div className="side-logo">
        <button
          type="button"
          className="side-brand"
          aria-label={collapsed ? "Expand sidebar" : "Dashboard"}
          onClick={() => {
            const mobile = window.matchMedia("(width < 1024px)").matches;
            if (collapsed && !mobile) setCollapsed(false);
            else onNavigate("dashboard");
          }}
        >
          <span className="side-mark">
            <span className="side-mark-spin">
              <img src={logomark} alt="" />
            </span>
          </span>
          <span className="side-word">
            <img src={wordmark} alt="" />
          </span>
          <span className="side-hint">Expand</span>
        </button>
        <button
          type="button"
          className="side-key side-collapse"
          aria-label="Collapse sidebar"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(true)}
        >
          <Icon svg={collapseIcon} />
        </button>
      </div>
      <label className="side-search">
        <Icon svg={searchIcon} />
        <input
          ref={searchRef}
          type="search"
          value={query}
          placeholder="Search"
          aria-label="Search"
          aria-keyshortcuts="/"
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="side-key" aria-hidden="true">/</span>
        <span className="side-hint">Search</span>
      </label>
      <nav className="side-nav" aria-label="Primary">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === page ? "is-active" : undefined}
            aria-current={item.id === page ? "page" : undefined}
            aria-label={item.label}
            aria-keyshortcuts={item.key}
            onClick={() => onNavigate(item.id)}
          >
            <Icon svg={item.icon} />
            <span className="side-label">{item.label}</span>
            <span className="side-key" aria-hidden="true">{item.key}</span>
            <span className="side-hint">{item.label}</span>
          </button>
        ))}
        {items.length === 0 && <p className="side-empty">No matches</p>}
      </nav>
      <div className="side-spacer" />
      {user ? (
        <div className="side-account" ref={accountRef}>
          {menuOpen ? (
            <div className="side-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate("settings");
                }}
              >
                <Icon svg={settingsIcon} />
                <span>Settings</span>
              </button>
              {showCreateLedger ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onCreateLedger?.();
                  }}
                >
                  <Icon svg={ledgerIcon} />
                  <span>Create ledger</span>
                  <Icon svg={plusIcon} />
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                disabled={loginDisabled}
                onClick={() => {
                  setMenuOpen(false);
                  onSignOut?.();
                }}
              >
                <Icon svg={logoutIcon} />
                <span>Logout</span>
              </button>
            </div>
          ) : null}
          <button
            type="button"
            className={menuOpen ? "side-profile is-selected" : "side-profile"}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {user.picture ? (
              <img src={user.picture} alt="" referrerPolicy="no-referrer" />
            ) : (
              <span className="side-avatar" aria-hidden="true">{(user.name || user.email || "?").slice(0, 1)}</span>
            )}
            <span className="side-person">
              <p>{user.name || "Google account"}</p>
              <p>{user.email}</p>
            </span>
            <span className="side-key" aria-hidden="true"><Icon svg={chevronDown} /></span>
          </button>
        </div>
      ) : (
        <button type="button" className="side-login" onClick={onLogIn ?? undefined} disabled={loginDisabled}>
          <span>Login with Google</span>
          <span className="side-google"><img src={googleMark} alt="" width="17" height="18" /></span>
        </button>
      )}
    </aside>
    <nav className="tabbar" aria-label="Primary">
      {TABS.map((item) =>
        item.id === "add" ? (
          <button
            key={item.id}
            type="button"
            className="tabbar-add"
            aria-label={item.label}
            disabled={!user && loginDisabled}
            onClick={() => {
              if (!user && onLogIn) {
                onLogIn();
                return;
              }
              window.dispatchEvent(new CustomEvent("freya-add-transaction"));
            }}
          >
            <span className="tabbar-plus"><span className="tabbar-plus-glyph" dangerouslySetInnerHTML={{ __html: plusIcon }} /></span>
          </button>
        ) : (
          <button
            key={item.id}
            type="button"
            className={item.id === page ? "is-active" : undefined}
            aria-current={item.id === page ? "page" : undefined}
            aria-label={item.label}
            onClick={() => onNavigate(item.id)}
          >
            <Icon svg={item.icon} />
          </button>
        ),
      )}
    </nav>
    </>
  );
}

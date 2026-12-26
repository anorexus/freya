import { useEffect, useId, useRef, useState } from "react";
import logomark from "../assets/nav/logomark.svg";
import wordmark from "../assets/nav/wordmark.svg";
import {
  scopeSvg,
  arrowLeft as collapseIcon,
  arrowDown as chevronDown,
  search as searchIcon,
  close as closeIcon,
  dashboard as dashboardIcon,
  calendar as plannerIcon,
  calendarDuotone as plannerIconDuotone,
  library as libraryIcon,
  transactions as transactionsIcon,
  wallet as walletIcon,
  settings as settingsIcon,
  ledger as ledgerIcon,
  logout as logoutIcon,
  add as plusIcon,
  addOutline,
  importStatements,
  insight as uxGoalsIcon,
  hamburger as hamburgerIcon,
  category as categoryIcon,
} from "../assets/iconography/index.js";
import googleMark from "../assets/login/google.png";
import "./Sidebar.css";

// Global hotkeys ("/" search, nav letters) are off. Set true to restore (also in src/components/Shell.tsx).
const SHORTCUTS_ENABLED = false;

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: dashboardIcon, key: "D" },
  { id: "transactions", label: "Transactions", icon: transactionsIcon, key: "T" },
  { id: "accounts", label: "Accounts", icon: walletIcon, key: "W" },
  { id: "analytics", label: "Analytics", icon: categoryIcon, key: "A" },
  { id: "planner", label: "Monthly planner", icon: plannerIconDuotone, key: "P" },
  { id: "import", label: "Import statements", icon: importStatements, key: "I" },
  { id: "settings", label: "Settings", icon: settingsIcon, key: "S" },
  { id: "system", label: "Library", icon: libraryIcon, key: "L" },
  { id: "categories", label: "Categories", icon: categoryIcon, key: "C" },
  { id: "ux", label: "UX goals", icon: uxGoalsIcon, key: "U" },
];

// The site map puts these under Profile: the dropdown lists them, the nav never does.
export const IN_PROFILE_MENU = ["import", "settings", "system", "categories", "ux"];

// Pages below another nav page keep that page marked.
const PART_OF = { budgets: "planner", investments: "accounts" };

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: dashboardIcon },
  { id: "transactions", label: "Transactions", icon: hamburgerIcon },
  { id: "add", label: "Add transaction" },
  { id: "analytics", label: "Analytics", icon: categoryIcon },
  { id: "accounts", label: "Accounts", icon: walletIcon },
  { id: "planner", label: "Monthly planner", icon: plannerIcon },
];

const TAB_ORDER = TABS.filter((item) => item.id !== "add").map((item) => item.id);
const TAB_TAP_MS = 400;

/** Second tap on the current tab scrolls; a single tap returns to that tab's root. */
export function tabGesture(previous, id, now, page) {
  const again = previous?.id === id && now - previous.at < TAB_TAP_MS;
  if (id !== page) {return "go";}
  return again ? "top" : "root";
}

if (
  tabGesture({ id: "dashboard", at: 0 }, "dashboard", 200, "dashboard") !== "top"
  || tabGesture({ id: "dashboard", at: 0 }, "dashboard", 500, "dashboard") !== "root"
  || tabGesture({ id: "accounts", at: 0 }, "accounts", 100, "dashboard") !== "go"
) {
  throw new Error("tab tap: double tap scrolls, a later tap returns home, another tab navigates");
}

/** The element that scrolls on the current page. */
export function pageScroller() {
  const root = document.querySelector(".lib-page");
  const main = root?.querySelector("main.dash, main.docs");
  if (!main) {return null;}
  const inner = main.querySelector(":scope > .dash-content, :scope > .docs-body");
  const nested = inner?.querySelector(":scope > .tx-mainscroll");
  return nested && getComputedStyle(nested).display !== "contents"
    ? nested
    : inner && getComputedStyle(main).overflowY === "hidden" ? inner : main;
}

function scrollActivePage() {
  const scroller = pageScroller();
  if (!scroller) {return;}
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  scroller.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
}

/** A deeper page left for one above it, which slides out to the right. */
export function isStepBack(from, to) {
  if (to === "dashboard") {return from === "planner" || from === "budgets" || IN_PROFILE_MENU.includes(from);}
  return (from === "budgets" && to === "planner") || (from === "investments" && to === "accounts");
}

export function slideTabs(from, to, apply) {
  if (isStepBack(from, to)) {
    slidePage(false, apply);
    return;
  }
  // Budget report sits below Monthly planner, and Investments below Accounts. Both come in from the right.
  if ((from === "planner" && to === "budgets") || (from === "accounts" && to === "investments")) {
    slidePage(true, apply);
    return;
  }
  const start = TAB_ORDER.indexOf(from);
  const end = TAB_ORDER.indexOf(to);
  if (start < 0 || end < 0 || start === end) {
    apply();
    return;
  }
  slidePage(end > start, apply);
}

/** Phone only: the current page slides out while the one `apply` renders slides in. */
export function slidePage(forward, apply) {
  if (!window.matchMedia("(width < 1024px)").matches) {
    apply();
    return;
  }
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pageEl = document.querySelector(".lib-page");
  const parent = pageEl?.parentElement;
  if (reduce || !pageEl || !parent || !pageEl.animate) {
    apply();
    return;
  }

  const ghost = pageEl.cloneNode(true);
  ghost.setAttribute("aria-hidden", "true");
  ghost.setAttribute("inert", "");
  // A cloned element restarts its CSS animations, so a finished sub-page slide would replay.
  ghost.querySelectorAll("[data-dir]").forEach((node) => node.removeAttribute("data-dir"));
  ghost.style.position = "absolute";
  ghost.style.inset = "0";
  ghost.style.width = "100%";
  ghost.style.height = "100%";
  ghost.style.margin = "0";
  ghost.style.pointerEvents = "none";
  ghost.style.zIndex = "1";

  const prevOverflow = parent.style.overflow;
  const prevPosition = parent.style.position;
  if (getComputedStyle(parent).position === "static") {
    parent.style.position = "relative";
  }
  parent.style.overflow = "hidden";
  parent.appendChild(ghost);

  apply();

  requestAnimationFrame(() => {
    const nextEl = document.querySelector(".lib-page");
    const timing = { duration: 450, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" };
    const outX = forward ? "-100%" : "100%";
    const inX = forward ? "100%" : "-100%";

    const outAnim = ghost.animate(
      [{ transform: "translateX(0)" }, { transform: `translateX(${outX})` }],
      timing,
    );
    if (nextEl && nextEl !== ghost) {
      nextEl.animate(
        [{ transform: `translateX(${inX})` }, { transform: "translateX(0)" }],
        timing,
      );
    }

    outAnim.finished.finally(() => {
      ghost.remove();
      parent.style.overflow = prevOverflow;
      parent.style.position = prevPosition;
    });
  });
}

function Icon({ svg }) {
  const uid = useId().replaceAll(':', "");
  return <span className="side-icon" dangerouslySetInnerHTML={{ __html: scopeSvg(svg, uid) }} />;
}

function PlusGlyph() {
  const uid = useId().replaceAll(':', "");
  return <span className="tabbar-plus-glyph" dangerouslySetInnerHTML={{ __html: scopeSvg(addOutline, uid) }} />;
}

export function Sidebar({ page = "dashboard", onNavigate = () => {}, mobileOpen = false, onClose = () => {}, onLogIn = null, onSignOut = null, loginDisabled = false, user = null, canAdd = false, showCreateLedger = false, onCreateLedger = null }) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const accountRef = useRef(null);
  const searchRef = useRef(null);
  const lastTab = useRef(null);
  const tabWait = useRef(0);

  useEffect(() => () => window.clearTimeout(tabWait.current), []);

  function onTab(id) {
    const now = Date.now();
    const action = tabGesture(lastTab.current, id, now, page);
    lastTab.current = { id, at: now };
    if (action === "go") {
      window.clearTimeout(tabWait.current);
      onNavigate(id, { still: true });
      return;
    }
    if (action === "top") {
      window.clearTimeout(tabWait.current);
      window.dispatchEvent(new CustomEvent("freya-tab-root", { detail: id }));
      scrollActivePage();
      return;
    }
    window.clearTimeout(tabWait.current);
    tabWait.current = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent("freya-tab-root", { detail: id }));
    }, 280);
  }
  const items = NAV.filter((item) => !IN_PROFILE_MENU.includes(item.id) && item.label.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    function onKey(event) {
      if (!SHORTCUTS_ENABLED) {return;}
      if (event.metaKey || event.ctrlKey || event.altKey) {return;}
      const target = event.target;
      const typing = target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (typing) {return;}
      const item = NAV.find((entry) => entry.key.toLowerCase() === event.key.toLowerCase());
      if (!item) {return;}
      event.preventDefault();
      onNavigate(item.id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNavigate]);

  useEffect(() => {
    if (!menuOpen) {return undefined;}
    function onPointer(event) {
      if (!accountRef.current?.contains(event.target)) {setMenuOpen(false);}
    }
    function onKey(event) {
      if (event.key === "Escape") {setMenuOpen(false);}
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
            if (collapsed && !mobile) {setCollapsed(false);}
            else {onNavigate("dashboard");}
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
          <span className="side-hint">Expand sidebar</span>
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
          aria-keyshortcuts={SHORTCUTS_ENABLED ? "/" : undefined}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query ? (
          <button type="button" className="side-search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
            <Icon svg={closeIcon} />
          </button>
        ) : SHORTCUTS_ENABLED ? (
          <span className="side-key" aria-hidden="true">/</span>
        ) : null}
        <span className="side-hint">Search</span>
      </label>
      <nav className="side-nav" aria-label="Primary">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === (PART_OF[page] ?? page) ? "is-active" : undefined}
            aria-current={item.id === (PART_OF[page] ?? page) ? "page" : undefined}
            aria-label={item.label}
            aria-keyshortcuts={SHORTCUTS_ENABLED ? item.key : undefined}
            onClick={() => onNavigate(item.id)}
          >
            <Icon svg={item.icon} />
            <span className="side-label">{item.label}</span>
            {SHORTCUTS_ENABLED ? <span className="side-key" aria-hidden="true">{item.key}</span> : null}
            <span className="side-hint">{item.label}</span>
          </button>
        ))}
        {items.length === 0 && <p className="side-empty">No matches</p>}
      </nav>
      <div className="side-spacer" />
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
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate("import");
                }}
              >
                <Icon svg={importStatements} />
                <span>Import statements</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate("system");
                }}
              >
                <Icon svg={libraryIcon} />
                <span>Library</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate("ux");
                }}
              >
                <Icon svg={uxGoalsIcon} />
                <span>UX goals</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate("categories");
                }}
              >
                <Icon svg={categoryIcon} />
                <span>Categories</span>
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
              {user ? (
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
                  <span>Sign out</span>
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  disabled={loginDisabled}
                  onClick={() => {
                    setMenuOpen(false);
                    onLogIn?.();
                  }}
                >
                  <span className="side-icon"><img src={googleMark} alt="" width="17" height="18" /></span>
                  <span>Sign in with Google</span>
                </button>
              )}
            </div>
          ) : null}
          <button
            type="button"
            className={menuOpen ? "side-profile is-selected" : "side-profile"}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {user?.picture ? (
              <img src={user.picture} alt="" referrerPolicy="no-referrer" />
            ) : (
              <span className="side-avatar" aria-hidden="true">{(user ? user.name || user.email || "?" : "G").slice(0, 1)}</span>
            )}
            <span className="side-person">
              <p>{user ? user.name || "Google account" : "Guest"}</p>
              <p>{user ? user.email : "Not signed in"}</p>
            </span>
            <span className="side-key" aria-hidden="true"><Icon svg={chevronDown} /></span>
          </button>
      </div>
    </aside>
    <nav className="tabbar" aria-label="Primary">
      {TABS.filter((item) => item.id !== "planner").map((item) =>
        item.id === "add" ? (
          <button
            key={item.id}
            type="button"
            className="tabbar-add"
            aria-label={item.label}
            disabled={!user && !canAdd && loginDisabled}
            onClick={() => {
              if (!user && !canAdd && onLogIn) {
                onLogIn();
                return;
              }
              window.dispatchEvent(new CustomEvent("freya-add-transaction"));
            }}
          >
            <span className="tabbar-plus"><PlusGlyph /></span>
          </button>
        ) : (
          <button
            key={item.id}
            type="button"
            className={item.id === (page === "planner" ? "dashboard" : page === "investments" ? "accounts" : page) ? "is-active" : undefined}
            aria-current={item.id === (page === "planner" ? "dashboard" : page === "investments" ? "accounts" : page) ? "page" : undefined}
            aria-label={item.label}
            onClick={() => onTab(item.id)}
          >
            <Icon svg={item.icon} />
          </button>
        ),
      )}
    </nav>
    </>
  );
}


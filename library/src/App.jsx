import { useCallback, useEffect, useState } from "react";
import { Accounts } from "./components/Accounts.jsx";
import { Planner } from "./components/Planner.jsx";
import { BudgetReport } from "./components/BudgetReport.jsx";
import { Analytics } from "./components/Analytics.jsx";
import { Dashboard } from "./components/Dashboard.jsx";
import { DesignSystem } from "./components/DesignSystem.jsx";
import { Sidebar, slideTabs } from "./components/Sidebar.jsx";
import { Transactions } from "./components/Transactions.jsx";
import { blockTextSelection, onNumericCopy } from "./numericCopy.js";
import "./tokens.css";
import "./app.css";

const PAGES = new Set(["dashboard", "transactions", "accounts", "categories", "analytics", "planner", "budgets", "system"]);

function readPage() {
  const id = window.location.hash.replace(/^#/, "");
  if (id === "library") {return "system";}
  if (id === "wallets") {return "accounts";}
  return PAGES.has(id) ? id : "dashboard";
}

export default function App() {
  const [page, setPage] = useState(readPage);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.addEventListener("copy", onNumericCopy);
    document.addEventListener("selectstart", blockTextSelection);
    return () => {
      document.removeEventListener("copy", onNumericCopy);
      document.removeEventListener("selectstart", blockTextSelection);
    };
  }, []);

  useEffect(() => {
    function sync() {
      setPage(readPage());
    }
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  useEffect(() => {
    const main = document.querySelector("main.dash");
    const bar = main?.querySelector(".dash-bar");
    if (!main || !bar) {return undefined;}
    const inner = main.querySelector(":scope > .dash-content, :scope > .docs-body");
    function scroller() {
      return inner && getComputedStyle(main).overflowY === "hidden" ? inner : main;
    }
    function onScroll() {
      bar.classList.toggle("is-scrolled", scroller().scrollTop > 0);
    }
    onScroll();
    main.addEventListener("scroll", onScroll, { passive: true });
    inner?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      main.removeEventListener("scroll", onScroll);
      inner?.removeEventListener("scroll", onScroll);
    };
  }, [page]);

  useEffect(() => {
    function onKey(event) {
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

  const navigate = useCallback((id, how) => {
    const open = () => {
      const next = id === "dashboard" ? "#dashboard" : `#${id}`;
      if (window.location.hash !== next) {window.history.pushState(null, "", next);}
      setPage(id);
    };
    if (how?.still) {open();}
    else {slideTabs(page, id, open);}
    setMenuOpen(false);
  }, [page]);

  return (
    <div className="lib-shell">
      <Sidebar page={page} onNavigate={navigate} mobileOpen={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="lib-page">
      {page === "system" ? (
        <DesignSystem onMenu={() => setMenuOpen(true)} />
      ) : page === "transactions" ? (
        <Transactions onMenu={() => setMenuOpen(true)} />
      ) : page === "analytics" ? (
        <Analytics onMenu={() => setMenuOpen(true)} />
      ) : page === "accounts" ? (
        <Accounts onMenu={() => setMenuOpen(true)} />
      ) : page === "planner" ? (
        <Planner onMenu={() => setMenuOpen(true)} onBack={() => navigate("dashboard")} onReport={() => navigate("budgets")} />
      ) : page === "budgets" ? (
        <BudgetReport onMenu={() => setMenuOpen(true)} />
      ) : (
        <Dashboard onMenu={() => setMenuOpen(true)} />
      )}
      </div>
    </div>
  );
}

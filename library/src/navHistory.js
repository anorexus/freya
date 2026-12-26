// One history entry per page: { view, sub, from }. `from` names the entry below it, so a Back arrow
// can tell whether going back lands on its parent.
// On phones the entries below a page are exactly its parents, so the iOS back swipe works only
// where a Back button shows. Bottom tabs have no parent.

/** Pages with a Back button on phones, and where it goes: "view" or "view/sub". A Dashboard sub-page goes to the Dashboard. */
const PARENT = { planner: "dashboard", budgets: "planner", settings: "dashboard/profile", import: "dashboard/profile", system: "dashboard/profile", categories: "dashboard/profile", ux: "dashboard/profile", investments: "accounts" };

let keptSub = "";
let quiet = false;
let moves = true;
let pending = null;

function entryKey(state) {
  if (!state?.view) {return "";}
  return state.sub ? `${state.view}/${state.sub}` : state.view;
}

export function nextEntry(state, view, sub = "", replace = false) {
  return { view, sub, from: replace ? state?.from ?? "" : entryKey(state) };
}

// Registered on import, so it runs before the page listeners that read popMoves() and dashboardSub().
window.addEventListener("popstate", (event) => {
  if (pending) {
    // The rewind to the tab root: page listeners must not render it.
    event.stopImmediatePropagation();
    const { entries, url } = pending;
    pending = null;
    write(entries, url);
    return;
  }
  // The browser or the swipe already moved the page; sliding it again would animate twice.
  moves = !quiet && !event.hasUAVisualTransition;
  quiet = false;
  keptSub = event.state?.sub ?? "";
});

/** False when the last history step already looked like a page change. */
export function popMoves() {
  return moves;
}

/** The Dashboard sub-page to open on mount: "profile", "afford", "insights" or "". */
export function dashboardSub() {
  return keptSub;
}

export function keepDashboardSub(sub) {
  keptSub = sub;
}

/** The entries a page needs, from its tab root up to itself. */
export function pageChain(view, sub = "") {
  const pages = [[view, ""]];
  while (PARENT[pages[0][0]]) {
    const [name, part = ""] = PARENT[pages[0][0]].split("/");
    pages.unshift([name, part]);
    // A parent that is a sub-page sits on its own view.
    if (part) {pages.unshift([name, ""]);}
  }
  if (sub) {pages.push([view, sub]);}
  let below = null;
  return pages.map(([name, part], depth) => {
    below = { ...nextEntry(below, name, part), depth };
    return below;
  });
}

/** Replaces the current entry with the first one and pushes the rest. */
function write(entries, url) {
  // Library is the one page with its own path; the entries below it must not reopen it.
  const below = url?.replace(/\/library$/, "/");
  entries.forEach((entry, index) => {
    const path = index === entries.length - 1 ? url : below;
    if (index) {window.history.pushState(entry, "", path);}
    else {window.history.replaceState(entry, "", path);}
  });
}

/** @param {string} view @param {{ sub?: string, url?: string, replace?: boolean }} [options] */
export function recordPage(view, { sub = "", url, replace = false } = {}) {
  const current = window.history.state;
  if (!window.matchMedia("(width < 1024px)").matches) {
    const state = nextEntry(current, view, sub, replace);
    if (replace) {window.history.replaceState(state, "", url);}
    else {window.history.pushState(state, "", url);}
    return;
  }
  const entries = pageChain(view, sub);
  const top = entries.at(-1);
  if (pending) {pending = { entries, url }; return;}
  if (top.depth && entryKey(current) === top.from && (current.depth ?? 0) === top.depth - 1) {
    window.history.pushState(top, "", url);
  } else if (current?.depth) {
    pending = { entries, url };
    window.history.go(-current.depth);
  } else {
    write(entries, url);
  }
}

/** Steps back when the entry below is the parent page. Otherwise returns false and the caller opens the parent itself. */
export function goBack(parent, still = false) {
  if (window.history.state?.from !== parent) {return false;}
  quiet = still;
  window.history.back();
  return true;
}

const root = nextEntry(null, "dashboard");
const profile = nextEntry(root, "dashboard", "profile");
if (
  root.from !== ""
  || profile.from !== "dashboard"
  || nextEntry(profile, "import").from !== "dashboard/profile"
  || nextEntry(profile, "dashboard", "", true).from !== "dashboard"
) {
  throw new Error("a history entry names the entry below it, and a replaced one keeps that name");
}
const budgets = pageChain("budgets");
if (["settings", "import", "system", "categories", "ux"].some((view) => (
  pageChain(view).map((entry) => `${entry.view}/${entry.sub ?? ""}`).join() !== `dashboard/,dashboard/profile,${view}/`
  || pageChain(view)[2].from !== "dashboard/profile"
))) {
  throw new Error("the profile menu pages sit on the profile page");
}
if (
  pageChain("transactions").length !== 1
  || budgets.map((entry) => entry.view).join() !== "dashboard,planner,budgets"
  || budgets[2].from !== "planner"
  || pageChain("dashboard", "profile")[1].from !== "dashboard"
) {
  throw new Error("a tab is a root, and a page with a Back button sits on its parents");
}

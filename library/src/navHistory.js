// One history entry per page: { view, sub, from }. `from` names the entry below it, so a Back arrow
// can tell whether going back lands on its parent.
// On phones the entries below a page are exactly its parents, so the iOS back swipe works only
// where a Back button shows. Bottom tabs have no parent.
// An open sheet adds one more entry on phones, { sheet: true }, so Back closes the sheet and not the page.

/** Pages with a Back button on phones, and where it goes: "view" or "view/sub". A Dashboard sub-page goes to the Dashboard. */
const PARENT = { planner: "dashboard", budgets: "planner", settings: "dashboard/profile", import: "dashboard/profile", system: "dashboard/profile", categories: "dashboard/profile", ux: "dashboard/profile", investments: "accounts" };

let keptSub = "";
let quiet = false;
let moves = true;
let pending = null;
/** The page an open sheet sits on. */
let sheetOn = "";
/** True while the entry of a closed sheet is being removed. */
let dropping = false;
let afterDrop = null;
/** Position of the entry on screen, counted in `at` on every entry. A step to a higher one is a step forward. */
let atNow = window.history.state?.at ?? 0;

function push(state, url) {
  atNow += 1;
  window.history.pushState({ ...state, at: atNow }, "", url);
}

function swap(state, url) {
  window.history.replaceState({ ...state, at: atNow }, "", url);
}

function entryKey(state) {
  if (!state?.view) {return "";}
  return state.sub ? `${state.view}/${state.sub}` : state.view;
}

export function nextEntry(state, view, sub = "", replace = false) {
  return { view, sub, from: replace ? state?.from ?? "" : entryKey(state) };
}

function openSheet() {
  return [...document.querySelectorAll("body > .at2-overlay")].at(-1);
}

/** Adds the sheet entry while a sheet is on screen and removes it once the sheet is gone. */
function settleSheet() {
  const state = window.history.state;
  if (pending || dropping || !state?.view) {return;}
  const open = Boolean(openSheet());
  if (open && !state.sheet && window.matchMedia("(width < 1024px)").matches) {
    sheetOn = entryKey(state);
    push({ view: state.view, sub: state.sub, from: "", depth: (state.depth ?? 0) + 1, sheet: true });
  } else if (!open && state.sheet) {
    dropping = true;
    window.history.back();
  }
}

/** One step back inside the sheet: its own Back button on an inner page, else Escape, which every sheet handles. */
function stepSheet(sheet) {
  if (sheet.classList.contains("is-out")) {return;}
  const back = [...sheet.querySelectorAll('.at2-back')].filter((node) => !node.closest("[inert]")).at(-1);
  if (back) {back.click();}
  else {document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));}
}

// Every sheet is a direct child of body, so this one observer covers them all.
new MutationObserver(settleSheet).observe(document.body, { childList: true });

// Registered on import, so it runs before the page listeners that read popMoves() and dashboardSub().
window.addEventListener("popstate", (event) => {
  if (pending) {
    // The rewind to the tab root: page listeners must not render it.
    event.stopImmediatePropagation();
    const { entries, url } = pending;
    pending = null;
    atNow = event.state?.at ?? 0;
    write(entries, url);
    settleSheet();
    return;
  }
  if (dropping) {
    // Only the sheet entry went away: the page did not change.
    event.stopImmediatePropagation();
    dropping = false;
    atNow = event.state?.at ?? 0;
    const next = afterDrop;
    afterDrop = null;
    next?.();
    settleSheet();
    return;
  }
  const ahead = (event.state?.at ?? 0) - atNow;
  if (ahead > 0) {
    // Freya never goes forward: a page that was left stays left. Step back before anything renders it.
    // shortcut: the browser cannot drop forward entries, so iOS may show the old page while the finger drags.
    event.stopImmediatePropagation();
    dropping = true;
    window.history.go(-ahead);
    return;
  }
  atNow = event.state?.at ?? 0;
  const sheet = openSheet();
  if (sheet && !event.state?.sheet && entryKey(event.state) === sheetOn) {
    event.stopImmediatePropagation();
    stepSheet(sheet);
    settleSheet();
    return;
  }
  // The browser or the swipe already moved the page; sliding it again would animate twice.
  moves = !quiet && !event.hasUAVisualTransition;
  quiet = false;
  keptSub = event.state?.sub ?? "";
  settleSheet();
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

/** The entries a page needs, from its tab root up to itself. `parent` is for a page opened from another one, such as a wallet's transactions. */
export function pageChain(view, sub = "", parent = PARENT[view]) {
  const pages = [[view, ""]];
  for (let above = parent; above; above = PARENT[pages[0][0]]) {
    const [name, part = ""] = above.split("/");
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
    if (index) {push(entry, path);}
    else {swap(entry, path);}
  });
}

/** @param {string} view @param {{ sub?: string, url?: string, replace?: boolean, parent?: string }} [options] */
export function recordPage(view, { sub = "", url, replace = false, parent } = {}) {
  if (dropping) {
    afterDrop = () => recordPage(view, { sub, url, replace, parent });
    return;
  }
  const current = window.history.state;
  if (!window.matchMedia("(width < 1024px)").matches) {
    const state = nextEntry(current, view, sub, replace);
    if (replace) {swap(state, url);}
    else {push(state, url);}
    return;
  }
  const entries = pageChain(view, sub, parent);
  const top = entries.at(-1);
  if (pending) {pending = { entries, url }; return;}
  if (top.depth && entryKey(current) === top.from && (current.depth ?? 0) === top.depth - 1) {
    push(top, url);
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
  || pageChain("transactions", "", "accounts").map((entry) => entry.view).join() !== "accounts,transactions"
  || pageChain("transactions", "", "planner").map((entry) => entry.view).join() !== "dashboard,planner,transactions"
  || pageChain("transactions", "", "dashboard/insights")[2].from !== "dashboard/insights"
) {
  throw new Error("a tab is a root, and a page with a Back button sits on its parents");
}

// One history entry per page: { view, sub, from }. `from` names the entry below it, so a Back arrow
// can tell whether going back lands on its parent.

let keptSub = "";
let quiet = false;
let moves = true;

function entryKey(state) {
  if (!state?.view) {return "";}
  return state.sub ? `${state.view}/${state.sub}` : state.view;
}

export function nextEntry(state, view, sub = "", replace = false) {
  return { view, sub, from: replace ? state?.from ?? "" : entryKey(state) };
}

// Registered on import, so it runs before the page listeners that read popMoves() and dashboardSub().
window.addEventListener("popstate", (event) => {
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

/** @param {string} view @param {{ sub?: string, url?: string, replace?: boolean }} [options] */
export function recordPage(view, { sub = "", url, replace = false } = {}) {
  const state = nextEntry(window.history.state, view, sub, replace);
  if (replace) {window.history.replaceState(state, "", url);}
  else {window.history.pushState(state, "", url);}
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

/** Past 30% of the sheet, or a short flick. Speed is px per ms at release, negative when pulled back up. */
export function sheetDismisses(dy, height, speed) {
  if (height <= 0 || speed < -0.2) {return false;}
  return dy >= height * 0.3 || (dy >= 30 && speed >= 0.5);
}
if (sheetDismisses(29, 100, 0) || !sheetDismisses(30, 100, 0) || !sheetDismisses(40, 800, 0.6) || sheetDismisses(80, 100, -0.5)) {
  throw new Error("sheet dismisses past 30% of its height or on a flick");
}

// The browser only lets touchmove be cancelled if a blocking listener already existed when the finger landed.
// shortcut: it covers every page; bind it to the open sheet if scrolling ever feels heavy.
if (typeof window !== "undefined") {window.addEventListener("touchmove", () => {}, { passive: false });}

/** Text fields, anything that turned panning off (step tracks, slide to delete), and content that is scrolled down keep the gesture. */
function ownsDrag(target, card) {
  if (!card.contains(target) || target.closest("input, textarea, select")) {return true;}
  if (target.closest(".at2-handle")) {return false;}
  for (let node = target; node && node !== card; node = node.parentElement) {
    if (node.scrollTop > 0 || getComputedStyle(node).touchAction === "none") {return true;}
  }
  return false;
}

/** onPointerDown for a bottom sheet under 1024px: swipe down to close. */
export function startSheetDrag(event, onClose) {
  if (event.button || !event.isPrimary) {return;}
  if (!window.matchMedia("(width < 1024px)").matches) {return;}
  const card = event.currentTarget;
  if (ownsDrag(event.target, card)) {return;}
  // Touch is read from touch events: pointer events are cancelled as soon as the browser starts panning.
  const touch = event.pointerType === "touch";
  const [moveType, ...endTypes] = touch ? ["touchmove", "touchend", "touchcancel"] : ["pointermove", "pointerup", "pointercancel"];
  const { clientX: startX, clientY: startY } = event;
  let dy = 0;
  let dragging = false;
  let samples = [];

  function stop() {
    window.removeEventListener(moveType, move);
    for (const type of endTypes) {window.removeEventListener(type, end);}
  }
  function move(moved) {
    if (touch && moved.touches.length !== 1) {end(moved); return;}
    const point = touch ? moved.touches[0] : moved;
    const dx = point.clientX - startX;
    dy = point.clientY - startY;
    if (!dragging) {
      // Upward or sideways belongs to scrolling or a slider.
      if (dy < -4 || Math.abs(dx) > Math.max(8, Math.abs(dy))) {stop(); return;}
      // Claimed on the first downward move; once the browser pans, it cannot be taken back.
      if (dy > 0 && dy >= Math.abs(dx) && moved.cancelable) {moved.preventDefault();}
      if (dy < 8) {return;}
      dragging = true;
      card.classList.add("is-dragging");
      card.style.transition = "none";
    }
    if (moved.cancelable) {moved.preventDefault();}
    samples = [...samples.filter((sample) => moved.timeStamp - sample.at < 100), { y: point.clientY, at: moved.timeStamp }];
    card.style.transform = `translateY(${Math.max(0, dy)}px)`;
  }
  function end(ended) {
    stop();
    if (!dragging) {return;}
    // A mouse drag that ends on a button must not press it.
    if (!touch) {
      const swallow = (click) => { click.stopPropagation(); click.preventDefault(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    }
    // A finger that rests before lifting has no recent samples, so it is not a flick.
    const first = samples.find((sample) => ended.timeStamp - sample.at < 100);
    const last = samples.at(-1);
    const speed = first ? (last.y - first.y) / Math.max(1, ended.timeStamp - first.at) : 0;
    const cancelled = ended.type.endsWith("cancel") || ended.type === "touchmove";
    card.style.animation = "none";
    card.classList.remove("is-dragging");
    if (cancelled || !sheetDismisses(dy, card.getBoundingClientRect().height, speed)) {
      card.style.transition = "transform 0.15s ease-out";
      card.style.transform = "";
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.classList.add("is-drag-out");
    card.style.transition = reduce ? "opacity 0.2s ease-out" : "transform 0.2s ease-out, opacity 0.2s ease-out";
    if (!reduce) {card.style.transform = `translateY(${Math.max(dy + 48, card.offsetHeight)}px)`;}
    card.style.opacity = "0";
    onClose?.();
  }
  window.addEventListener(moveType, move, { passive: false });
  for (const type of endTypes) {window.addEventListener(type, end);}
}

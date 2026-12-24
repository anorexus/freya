/** Leaves the strip where iOS and Android run their own back gesture. */
const EDGE = 24;

/** Decides a touch once it has moved 10px: a clear rightward drag swipes, anything else is left to scroll. */
export function swipeLock(dx, dy) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) {return "wait";}
  return dx > Math.abs(dy) * 1.5 ? "swipe" : "drop";
}

/** Speed is px per ms at release, so a short flick counts and a drag pulled back left does not. */
export function swipeCommits(dx, width, speed) {
  if (width <= 0 || speed < -0.2) {return false;}
  return dx >= width * 0.35 || (dx >= 30 && speed >= 0.5);
}

if (
  swipeLock(6, 6) !== "wait" || swipeLock(20, 5) !== "swipe" || swipeLock(20, 18) !== "drop" || swipeLock(-20, 0) !== "drop"
  || swipeCommits(34, 100, 0) || !swipeCommits(35, 100, 0) || !swipeCommits(40, 400, 0.6) || swipeCommits(80, 100, -0.5)
) {
  throw new Error("swipe back locks on a clear rightward drag and commits past 35% or on a flick");
}

/** Sheets own their gestures, and so does anything that turned touch panning off (chart scrubbers, step tracks). */
function ownsDrag(target, page) {
  if (!page.contains(target) || target.closest("input, textarea, select, .at2-overlay")) {return true;}
  for (let node = target; node && node !== page; node = node.parentElement) {
    // A row already scrolled sideways takes a rightward drag to scroll back.
    if (getComputedStyle(node).touchAction === "none" || node.scrollLeft > 0) {return true;}
  }
  return false;
}

/** onPointerDown for a paged strip under 1024px: `step(1)` on a swipe left, `step(-1)` on a swipe right. The strip needs `touch-action: pan-y`. */
export function startSwipeStep(event, step) {
  if (event.pointerType !== "touch" || !event.isPrimary || !window.matchMedia("(width < 1024px)").matches) {return;}
  // The strip owns this drag, so the page's swipe back must not also take it.
  event.stopPropagation();
  const { pointerId, clientX: startX, clientY: startY } = event;
  function stop() {
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", stop);
  }
  function up(pointer) {
    if (pointer.pointerId !== pointerId) {return;}
    stop();
    const dx = pointer.clientX - startX;
    if (Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(pointer.clientY - startY) * 1.5) {step(dx < 0 ? 1 : -1);}
  }
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", stop);
}

/** onPointerDown for a sub-page's root element. `onBack({ still: true })` runs once the page is off screen. */
export function startSwipeBack(event, onBack) {
  const page = event.currentTarget;
  if (event.pointerType !== "touch" || !event.isPrimary || page.dataset.swiping) {return;}
  if (!window.matchMedia("(width < 1024px)").matches) {return;}
  if (event.clientX < EDGE || event.clientX > window.innerWidth - EDGE) {return;}
  // React events bubble out of portals, and a sheet blocks the page behind it.
  if (ownsDrag(event.target, page) || document.querySelector(".at2-overlay")) {return;}

  const { pointerId, clientX: startX, clientY: startY } = event;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Afford and Insights keep the Dashboard mounted but hidden, so it can show under the drag.
  const under = page.classList.contains("af") ? page.parentElement?.querySelector(":scope > .is-dashboard") : null;
  let swiping = false;
  let samples = [];

  function place(x, transition) {
    if (reduce) {return;}
    page.style.transition = transition;
    page.style.transform = `translateX(${x}px)`;
  }
  function begin() {
    swiping = true;
    page.dataset.swiping = "true";
    if (!under || reduce) {return;}
    // Above .dash-bar, which sits at 5 and comes later in the document.
    Object.assign(page.style, { position: "absolute", inset: "0", zIndex: "6" });
    under.style.display = "";
  }
  function reset() {
    delete page.dataset.swiping;
    Object.assign(page.style, { transition: "", transform: "", position: "", inset: "", zIndex: "" });
    if (under && !reduce) {under.style.display = "none";}
  }
  function stop() {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
  }
  function snap() {
    stop();
    if (!swiping) {return;}
    place(0, "transform 0.2s ease-out");
    window.setTimeout(reset, reduce ? 0 : 200);
  }
  function move(pointer) {
    if (pointer.pointerId !== pointerId) {return;}
    const dx = pointer.clientX - startX;
    if (!swiping) {
      const lock = swipeLock(dx, pointer.clientY - startY);
      if (lock === "wait") {return;}
      if (lock === "drop") {stop(); return;}
      begin();
    }
    samples = [...samples.filter((sample) => pointer.timeStamp - sample.at < 100), { x: pointer.clientX, at: pointer.timeStamp }];
    place(Math.max(0, dx), "none");
  }
  function up(pointer) {
    if (pointer.pointerId !== pointerId) {return;}
    // A finger that rests before lifting has no recent samples, so it is not a flick.
    const first = samples.find((sample) => pointer.timeStamp - sample.at < 100);
    const speed = first ? (pointer.clientX - first.x) / Math.max(1, pointer.timeStamp - first.at) : 0;
    const width = page.offsetWidth;
    if (!swiping || !swipeCommits(pointer.clientX - startX, width, speed)) {snap(); return;}
    stop();
    // The page unmounts on the way back, which drops the inline styles with it.
    place(width, "transform 0.2s ease-out");
    window.setTimeout(() => onBack({ still: true }), reduce ? 0 : 200);
  }
  function cancel(pointer) {
    if (pointer.pointerId === pointerId) {snap();}
  }
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
}

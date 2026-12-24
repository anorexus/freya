import { useRef, useState } from "react";
import { startSwipeStep } from "../swipeBack.js";
import { chooseMonth } from "../viewMonth.js";
import { Button, buttonIcons, useDismiss } from "./Button.jsx";
import { useResetPresence } from "./SpendingCard.jsx";
import "./DatePickerCard.css";
import "./MonthPicker.css";

/** Months from the viewed month to `month` of `year`, on top of the viewed offset. */
function offsetOf(view, offset, year, month) {
  return offset + (year - view.getFullYear()) * 12 + month - view.getMonth();
}

if (offsetOf(new Date(2026, 11, 1), -1, 2027, 0) !== 0 || offsetOf(new Date(2026, 0, 1), 0, 2025, 10) !== -2) {
  throw new Error("month picker offsets cross the year");
}

/** The month title between the arrows. It opens a year of months; `min` and `max` are the offsets the arrows stop at. On phones a swipe steps the month, or the year while the menu is open. */
export function MonthPicker({ view, offset, min, max, range }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(view.getFullYear());
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const state = useResetPresence(open);

  function close() {
    setOpen(false);
    if (rootRef.current?.querySelector(".mp-menu")?.contains(document.activeElement)) {triggerRef.current?.focus({ preventScroll: true });}
  }
  useDismiss(open, rootRef, close);

  // Slides the new text in from the side it comes from.
  function slide(by, selector) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {return;}
    rootRef.current?.querySelectorAll(selector).forEach((node) => node.animate(
      [{ transform: `translateX(${by * 32}px)`, opacity: 0.4, filter: "blur(var(--transition-blur-side))" }, { transform: "none", opacity: 1, filter: "blur(0)" }],
      { duration: 200, easing: "ease-out" },
    ));
  }
  function canStepYear(by) {
    return by < 0 ? offsetOf(view, offset, year - 1, 11) >= min : offsetOf(view, offset, year + 1, 0) <= max;
  }
  function stepYear(by) {
    if (!canStepYear(by)) {return;}
    setYear(year + by);
    slide(by, ".dp-month h3, .mp-grid .dp-day");
  }
  function swipeMonth(by) {
    if (offset + by < min || offset + by > max) {return;}
    chooseMonth(offset + by);
    slide(by, ".dash-month, .dash-range");
  }

  return (
    <div className="dash-period-copy" ref={rootRef} onPointerDown={(event) => startSwipeStep(event, open ? stepYear : swipeMonth)}>
      <button
        type="button"
        className="mp-trigger"
        ref={triggerRef}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (open) {
            close();
            return;
          }
          setYear(view.getFullYear());
          setOpen(true);
        }}
      >
        <span className="dash-month">
          {view.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
          <span className="fy-glyph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: buttonIcons.arrowDown }} />
        </span>
        <span className="dash-range">{range}</span>
      </button>
      {state ? (
        <div className="dp-card mp-menu" role="dialog" aria-label="Choose month" data-state={state}>
          <div className="dp-body">
            <header className="dp-month">
              <Button variant="navigation" iconOnly icon={buttonIcons.arrowLeft} aria-label="Previous year" disabled={!canStepYear(-1)} onClick={() => stepYear(-1)} />
              <h3 aria-live="polite">{year}</h3>
              <Button variant="navigation" iconOnly icon={buttonIcons.arrowRight} aria-label="Next year" disabled={!canStepYear(1)} onClick={() => stepYear(1)} />
            </header>
            <div className="dp-well mp-grid">
              {Array.from({ length: 12 }, (_, month) => {
                const target = offsetOf(view, offset, year, month);
                const date = new Date(year, month, 1);
                const selected = target === offset;
                return (
                  <button
                    key={month}
                    type="button"
                    className={["dp-day", target === 0 ? "is-today" : "", selected ? "is-selected" : ""].filter(Boolean).join(" ")}
                    aria-label={date.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
                    aria-pressed={selected}
                    aria-current={target === 0 ? "date" : undefined}
                    autoFocus={selected}
                    disabled={target < min || target > max}
                    onClick={() => {
                      close();
                      chooseMonth(target);
                    }}
                  >
                    {date.toLocaleDateString("en-US", { month: "short" })}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Button, buttonIcons } from "./Button.jsx";
import "./AddTransactionCardV2.css";

const LOADER_ICON = `<svg class="at2-spin" width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="8" stroke="#E8E8E8" stroke-width="1.5" stroke-linecap="round"/></svg>`;

function slideCommit(dx, max) {
  return max > 0 && dx / max >= 0.75;
}

function slideAgainHint(mobile) {
  return mobile ? "Tap twice to keep it" : "Click twice to keep it";
}
if (slideAgainHint(true) !== "Tap twice to keep it" || slideAgainHint(false) !== "Click twice to keep it") {
  throw new Error("second hint follows the viewport");
}
if (slideCommit(74, 100) || !slideCommit(75, 100) || slideCommit(10, 0)) {
  throw new Error("slide commits once the drag passes 75%");
}

/**
 * A footer row: the bin opens a track to slide, and `children` are the buttons it covers meanwhile.
 * `onDelete` throws when it fails, which slides the bin back. `busyRef` is true while it runs.
 */
export function SlideDelete({ className = "", busyRef, marking = false, onDelete, onSlideChange, children }) {
  const trackRef = useRef(null);
  const dragged = useRef(false);
  const lastTap = useRef(0);
  const canceling = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [slide, setSlideState] = useState(false);
  const [phase, setPhase] = useState(0);
  const [parked, setParked] = useState(true);

  function setSlide(next) {
    setSlideState(next);
    onSlideChange?.(next);
  }

  useEffect(() => {
    if (!slide) {
      setPhase(0);
      setParked(true);
      return undefined;
    }
    const timer = window.setInterval(() => {
      setParked(false);
      setPhase((current) => (current + 1) % 2);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [slide]);

  useEffect(() => {
    if (!slide) {return undefined;}
    const timer = window.setTimeout(() => setParked(true), 450);
    return () => window.clearTimeout(timer);
  }, [phase, slide]);

  const again = slideAgainHint(window.matchMedia("(width < 1024px)").matches);
  const hint = phase === 0 ? "Slide to delete" : again;
  function lineClass(index) {
    if (phase === index) {return "at2-slide-line is-on";}
    return parked ? "at2-slide-line is-next" : "at2-slide-line is-out";
  }

  async function commitDelete() {
    if (busyRef.current) {return;}
    busyRef.current = true;
    setDeleting(true);
    try {
      await onDelete?.();
    } catch {
      busyRef.current = false;
      setDeleting(false);
      trackRef.current?.style.setProperty("--dx", "0px");
      trackRef.current?.style.setProperty("--slide", "0");
    }
  }

  function cancelSlide() {
    if (busyRef.current) {return;}
    canceling.current = true;
    trackRef.current?.style.removeProperty("--dx");
    trackRef.current?.style.removeProperty("--slide");
    setSlide(false);
    window.setTimeout(() => { canceling.current = false; }, 500);
  }

  return (
    <div
      className={["at2-footer at2-detail-actions", className, slide ? "is-slide" : "", deleting ? "is-deleting" : "", marking ? "is-marking" : ""].filter(Boolean).join(" ")}
      ref={(node) => { trackRef.current = node; }}
      onPointerDown={(event) => {
        if (!slide) {return;}
        dragged.current = false;
        if (Date.now() - lastTap.current < 400) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onDoubleClick={(event) => {
        if (!slide || dragged.current) {return;}
        event.preventDefault();
        event.stopPropagation();
        cancelSlide();
      }}
      onPointerUp={(event) => {
        if (!slide || dragged.current) {return;}
        const now = Date.now();
        if (now - lastTap.current < 400) {
          event.preventDefault();
          event.stopPropagation();
          lastTap.current = 0;
          cancelSlide();
          return;
        }
        lastTap.current = now;
      }}
    >
      {slide ? <span className="at2-slide-fill" aria-hidden="true" /> : null}
      {slide ? <span className={deleting ? "at2-deleting is-busy" : "at2-deleting"} data-text="Deleting">Deleting</span> : null}
      <Button
        variant="nude"
        iconOnly
        className="at2-detail-delete"
        icon={deleting ? LOADER_ICON : buttonIcons.delete}
        aria-label={deleting ? "Deleting" : slide ? hint : "Delete"}
        aria-busy={deleting || undefined}
        // Keys and screen readers can't drag, so a second press confirms. A held key only counts once.
        onKeyDown={(event) => { if (event.repeat) {event.preventDefault();} }}
        onClick={(event) => {
          if (deleting) {return;}
          if (!slide) {setSlide(true); return;}
          if (event.detail === 0) {
            const track = trackRef.current;
            track.style.setProperty("--dx", `${track.clientWidth - event.currentTarget.offsetWidth - 8}px`);
            track.style.setProperty("--slide", "1");
            void commitDelete();
          }
        }}
        onPointerDown={slide && !deleting ? (event) => {
          if (event.button) {return;}
          dragged.current = false;
          const thumb = event.currentTarget;
          const track = trackRef.current;
          const startX = event.clientX;
          const max = track ? track.clientWidth - thumb.offsetWidth - 8 : 0;
          let dx = 0;
          track?.classList.add("is-grabbed");
          function place(next) {
            track?.style.setProperty("--dx", `${next}px`);
            track?.style.setProperty("--slide", String(max ? next / max : 0));
          }
          function move(pointer) {
            dx = Math.min(max, Math.max(0, pointer.clientX - startX));
            if (dx > 4) {dragged.current = true;}
            place(dx);
          }
          function end() {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", end);
            window.removeEventListener("pointercancel", end);
            const commit = slideCommit(dx, max);
            track?.classList.remove("is-grabbed");
            track?.classList.add("is-snapping");
            const dest = commit ? max : 0;
            place(dest);
            let done = false;
            const finish = () => {
              if (done) {return;}
              done = true;
              track?.classList.remove("is-snapping");
              if (commit) {void commitDelete();}
              else {place(0);}
            };
            const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            if (reduce || Math.abs(dx - dest) < 1) {finish(); return;}
            window.setTimeout(finish, 420);
            track?.addEventListener("transitionend", (event) => {
              if (event.propertyName === "--dx") {finish();}
            });
          }
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", end);
          window.addEventListener("pointercancel", end);
        } : undefined}
      />
      <div className="at2-detail-slot" onClickCapture={(event) => {
        // The second click that keeps it must not press the button underneath.
        if (canceling.current) {event.preventDefault(); event.stopPropagation();}
      }}>
        <p className="at2-slide-label">
          <span className={lineClass(0)} data-text="Slide to delete">Slide to delete</span>
          <span className={lineClass(1)} data-text={again}>{again}</span>
        </p>
        <div className={marking ? "at2-detail-edit at2-detail-btns is-marking" : "at2-detail-edit at2-detail-btns"} inert={slide}>
          {children}
        </div>
      </div>
    </div>
  );
}

import "./StepTrack.css";

export function StepTrack({ steps, index, label, onChange }) {
  const count = Math.max(0, steps);
  const current = count === 0 ? 0 : Math.min(count - 1, Math.max(0, index));
  const visible = count > 1;
  const interactive = typeof onChange === "function" && visible;

  function seek(event) {
    if (!interactive) {return;}
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.width === 0 ? 0 : (event.clientX - rect.left) / rect.width;
    onChange(Math.round(Math.min(1, Math.max(0, ratio)) * (count - 1)));
  }

  // Capturing the pointer keeps the thumb following a drag that leaves the track.
  function grab(event) {
    event.currentTarget.setPointerCapture(event.pointerId);
    seek(event);
  }

  function drag(event) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {seek(event);}
  }

  function key(event) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) {return;}
    event.preventDefault();
    onChange(Math.min(count - 1, Math.max(0, current + by)));
  }

  return (
    <div
      className={["step-track", interactive ? "is-interactive" : "", visible ? "" : "is-hidden"].filter(Boolean).join(" ")}
      aria-hidden={interactive ? undefined : true}
      role={interactive ? "slider" : undefined}
      aria-label={interactive ? label : undefined}
      aria-valuemin={interactive ? 0 : undefined}
      aria-valuemax={interactive ? count - 1 : undefined}
      aria-valuenow={interactive ? current : undefined}
      tabIndex={interactive ? 0 : undefined}
      onPointerDown={interactive ? grab : undefined}
      onPointerMove={interactive ? drag : undefined}
      onKeyDown={interactive ? key : undefined}
    >
      {count > 0 ? (
        <span
          className="step-thumb"
          style={{
            width: `calc((100% - 4px) / ${count})`,
            left: `calc(2px + (100% - 4px) * ${current} / ${count})`,
          }}
        />
      ) : null}
    </div>
  );
}

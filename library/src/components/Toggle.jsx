import { useState } from "react";
import "./Toggle.css";

/** An on/off switch. Children are the label and sit left of the track; without them pass aria-label. */
export function Toggle({ checked = false, onChange, className = "", children, ...props }) {
  // Blur only plays after a click, never when the switch first appears.
  const [moved, setMoved] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={["fy-toggle", moved ? "has-moved" : "", className].filter(Boolean).join(" ")}
      onClick={() => { setMoved(true); onChange?.(!checked); }}
      {...props}
    >
      {children ? <span className="fy-toggle-label">{children}</span> : null}
      <span className="fy-toggle-track" aria-hidden="true">
        <span className="fy-toggle-thumb" />
      </span>
    </button>
  );
}

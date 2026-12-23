import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { numericValue } from "../numericCopy.js";
import { Odometer } from "./Odometer.jsx";
import "./CopyAmount.css";

function RollingAmount({ text, base, once, play, intro }) {
  const first = useRef(text);
  const playRef = useRef(play);
  if (playRef.current !== play) {
    playRef.current = play;
    first.current = text;
  }
  if (once && text !== first.current) {return text;}
  const shown = once ? first.current : text;
  return (
    <span className="at2-amount-fit" role="img" aria-label={shown}>
      <span className="at2-amount-ghost">{shown}</span>
      <Odometer key={play} text={shown} base={base} intro={intro} />
    </span>
  );
}

export function CopyAmount({ children, odometer = false, once = false, play, intro = false, base }) {
  const text = children == null ? "" : String(children);
  const [toast, setToast] = useState(null);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <span
      className="fy-amount"
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const numeric = numericValue(text);
        if (!numeric || !navigator.clipboard) {return;}
        const x = Math.min(event.clientX + 12, window.innerWidth - 96);
        const y = Math.min(event.clientY + 16, window.innerHeight - 36);
        navigator.clipboard.writeText(numeric).then(() => {
          setToast({ x, y });
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setToast(null), 1200);
        });
      }}
    >
      {odometer ? <RollingAmount text={text} base={base} once={once} play={play} intro={intro} /> : children}
      {toast
        ? createPortal(
            <span className="fy-copied" style={{ left: toast.x, top: toast.y }} role="status">
              Copied !
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}

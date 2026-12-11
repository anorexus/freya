import { useEffect, useState } from "react";
import { ChartTip } from "./ChartTip.jsx";
import "./ExpenseCard.css";

export function SegmentBar({ slices, label = "Breakdown" }) {
  const key = slices.map((slice) => `${slice.name}:${slice.amount}`).join("|");
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [shown, setShown] = useState(reduce);
  useEffect(() => {
    if (reduce) {
      setShown(true);
      return undefined;
    }
    setShown(false);
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, [key, reduce]);

  return (
    <div className={shown ? "ex-track is-shown" : "ex-track"} role="img" aria-label={label}>
      {slices.map((slice) => (
        <div key={slice.id || slice.name} className="ex-seg" style={{ flexGrow: Math.max(slice.amount, 0), "--seg": slice.color }}>
          {slice.tip ? <ChartTip>{slice.tip}</ChartTip> : null}
        </div>
      ))}
    </div>
  );
}

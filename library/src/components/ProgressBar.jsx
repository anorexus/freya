import { useEffect, useState } from "react";
import "./ProgressBar.css";

const LEVELS = {
  positive: "is-positive",
  warning: "is-warning",
  negative: "is-negative",
};

export function ProgressBar({ value = 0, level = "positive" }) {
  const width = Math.min(100, Math.max(0, value));
  const tone = LEVELS[level] || LEVELS.positive;
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [shown, setShown] = useState(reduce ? width : 0);
  const [meter, setMeter] = useState(false);
  useEffect(() => {
    if (reduce) {
      setShown(width);
      return undefined;
    }
    setMeter(false);
    setShown(0);
    let second = 0;
    const first = requestAnimationFrame(() => {
      setMeter(true);
      second = requestAnimationFrame(() => setShown(width));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [width, reduce]);

  return (
    <div className="progress-bar">
      <div className={`progress-bar-fill meter ${tone}${meter ? " is-meter" : ""}`} style={{ width: `${shown}%` }} />
    </div>
  );
}

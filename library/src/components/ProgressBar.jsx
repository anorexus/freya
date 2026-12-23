import { useEffect, useState } from "react";
import { useFirstDraw } from "../firstDraw.js";
import "./ProgressBar.css";

const LEVELS = {
  positive: "is-positive",
  warning: "is-warning",
  negative: "is-negative",
};

export function ProgressBar({ value = 0, level = "positive" }) {
  const width = Math.min(100, Math.max(0, value));
  const tone = LEVELS[level] || LEVELS.positive;
  const drawing = useFirstDraw("progress-bar");
  const [shown, setShown] = useState(0);
  const [meter, setMeter] = useState(false);
  useEffect(() => {
    if (!drawing) {return undefined;}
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
  }, [width, drawing]);

  return (
    <div className="progress-bar">
      <div className={`progress-bar-fill meter ${tone}${drawing && meter ? " is-meter" : ""}`} style={{ width: `${drawing ? shown : width}%` }} />
    </div>
  );
}

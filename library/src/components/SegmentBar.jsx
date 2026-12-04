import { ChartTip } from "./ChartTip.jsx";
import "./ExpenseCard.css";

export function SegmentBar({ slices, label = "Breakdown" }) {
  return (
    <div className="ex-track" role="img" aria-label={label}>
      {slices.map((slice) => (
        <div key={slice.id || slice.name} className="ex-seg" style={{ flexGrow: Math.max(slice.amount, 0), "--seg": slice.color }}>
          {slice.tip ? <ChartTip>{slice.tip}</ChartTip> : null}
        </div>
      ))}
    </div>
  );
}

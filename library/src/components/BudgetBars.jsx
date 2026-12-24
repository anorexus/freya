import { ChartTip } from "./ChartTip.jsx";
import "./PulseChart.css";
import "./BudgetBars.css";

const GRID = [0, 1, 2, 3, 4, 5];
const percent = (part, whole) => `${whole ? (part / whole) * 100 : 0}%`;

/**
 * One bar a month: the outline is the budget, the hatched part is what was spent, and the red cap is what went over.
 * Takes the same props as `PulseChart`, with a `budget` on each point.
 */
export function BudgetBars({ points, selected, onSelect, format, drawing = false, label }) {
  const max = Math.max(1, ...points.map((point) => Math.max(point.amount, point.budget)));
  const at = Math.max(0, points.findIndex((point) => point.key === selected));
  const place = { "--bb-x": percent(at + 0.5, points.length), "--bb-y": percent(points[at].amount, max) };
  return (
    <div className={drawing ? "bb is-draw" : "bb"} style={place}>
      <div className="bb-plot">
        {GRID.map((step) => <span key={step} className="bb-grid" style={{ bottom: percent(step, GRID.length - 1) }} />)}
        <div className="bb-bars">
          {points.map((point, index) => {
            const top = Math.max(point.amount, point.budget);
            const over = point.budget ? Math.max(0, point.amount - point.budget) : 0;
            return (
              // Keyed by place, so bars glide to their new height while the window pages.
              <span key={index} className="bb-cell">
                <span className={point.key === selected ? "bb-bar is-on" : "bb-bar"} style={{ height: percent(top, max), animationDelay: `${index * 60}ms` }}>
                  <span className="bb-over" style={{ height: percent(over, top) }} />
                  <span className="bb-spent" style={{ height: percent(point.amount - over, top) }} />
                </span>
              </span>
            );
          })}
        </div>
        <span className="bb-dot" />
        <ChartTip>{format(points[at].amount)}</ChartTip>
      </div>
      <div className="pc-points" role="listbox" aria-label={label}>
        {points.map((point, index) => (
          <button
            key={index}
            type="button"
            role="option"
            aria-selected={point.key === selected}
            aria-label={point.label}
            className={point.key === selected ? "pc-point is-on" : "pc-point"}
            onClick={() => onSelect(point.key)}
          >
            <span key={point.key} className="pc-labels">
              <span className="pc-top">{point.top}</span>
              <span className="pc-low">{point.low}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

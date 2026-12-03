import { useState } from "react";
import { Button, buttonIcons } from "./Button.jsx";
import "./DatePickerCard.css";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function monthLabel(date) {
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function fieldLabel(date) {
  return `${date.getMonth() + 1} / ${date.getDate()} / ${date.getFullYear()}`;
}

function parseField(text) {
  const match = text.trim().match(/^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})$/);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

function weeksFor(cursor) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const weeks = [];
  for (let week = 0; week < 6; week += 1) {
    const days = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + week * 7 + index);
      return day;
    });
    if (days.some((day) => day.getMonth() === month)) weeks.push(days);
  }
  return weeks;
}

export function DatePickerCard({ value, defaultValue = new Date(), onApply, onCancel }) {
  const initial = startOfDay(value ?? defaultValue);
  const [committed, setCommitted] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [cursor, setCursor] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const [field, setField] = useState(fieldLabel(initial));

  const shown = value ? startOfDay(value) : committed;
  const selected = value ? shown : draft;

  function focusMonth(date) {
    setCursor(new Date(date.getFullYear(), date.getMonth(), 1));
  }

  function choose(date) {
    const next = startOfDay(date);
    if (value === undefined) setDraft(next);
    setField(fieldLabel(next));
    focusMonth(next);
  }

  function commitField() {
    const next = parseField(field);
    if (!next) {
      setField(fieldLabel(selected));
      return;
    }
    choose(next);
  }

  function cancel() {
    if (value === undefined) {
      setDraft(committed);
      setField(fieldLabel(committed));
      focusMonth(committed);
    }
    onCancel?.();
  }

  function apply() {
    const next = parseField(field) ?? selected;
    if (value === undefined) setCommitted(next);
    setField(fieldLabel(next));
    onApply?.(next);
  }

  const weeks = weeksFor(cursor);
  const today = startOfDay(new Date());

  return (
    <section className="dp-card" aria-label="Calendar card">
      <div className="dp-body">
        <header className="dp-month">
          <Button
            variant="navigation"
            iconOnly
            icon={buttonIcons.arrowLeft}
            aria-label="Previous month"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          />
          <h3>{monthLabel(cursor)}</h3>
          <Button
            variant="navigation"
            iconOnly
            icon={buttonIcons.arrowRight}
            aria-label="Next month"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          />
        </header>
        <div className="dp-tools">
          <input
            className="dp-field"
            aria-label="Date"
            value={field}
            onChange={(event) => setField(event.target.value)}
            onBlur={commitField}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
          <Button
            variant="secondary"
            onClick={() => choose(today)}
          >
            Today
          </Button>
        </div>
        <div className="dp-well">
        <div className="dp-weekdays" aria-hidden="true">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="dp-grid" role="grid" aria-label={monthLabel(cursor)}>
          {weeks.map((week) => (
            <div className="dp-week" role="row" key={week[0].getTime()}>
              {week.map((day) => {
                const outside = day.getMonth() !== cursor.getMonth();
                const isSelected = sameDay(day, selected);
                const isToday = sameDay(day, today);
                return (
                  <button
                    key={day.getTime()}
                    type="button"
                    role="gridcell"
                    aria-selected={isSelected}
                    aria-current={isToday ? "date" : undefined}
                    className={["dp-day", outside ? "is-outside" : "", isSelected ? "is-selected" : "", isToday ? "is-today" : ""].filter(Boolean).join(" ")}
                    onClick={() => choose(day)}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        </div>
      </div>
      <footer className="dp-foot">
        <Button variant="secondary" onClick={cancel}>Cancel</Button>
        <Button variant="primary" onClick={apply}>Apply</Button>
      </footer>
    </section>
  );
}

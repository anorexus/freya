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

const TIME_MASK = "##:##";
const DATE_MASK = "## / ## / ####";

function fieldLabel(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${month} / ${day} / ${date.getFullYear()}`;
}

function timeLabel(date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function parseTime(text) {
  const match = text.trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) {return null;}
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {return null;}
  return { hours, minutes };
}

function maskSlots(template) {
  const slots = [];
  for (let index = 0; index < template.length; index += 1) {if (template[index] === "#") slots.push(index);}
  return slots;
}

function formatMask(template, digits) {
  let index = 0;
  return template.replaceAll('#', () => digits[index++] ?? "0");
}

function slotAt(slots, caret) {
  const found = slots.findIndex((pos) => pos >= caret);
  return found === -1 ? slots.length - 1 : found;
}

function slotBefore(slots, caret) {
  let index = -1;
  for (let i = 0; i < slots.length; i += 1) {if (slots[i] < caret) index = i;}
  return index;
}

function editMask(event, template, current, accept, apply) {
  const input = event.currentTarget;
  const slots = maskSlots(template);
  if (event.key === "Enter") {
    input.blur();
    return;
  }
  const digit = /^\d$/.test(event.key);
  if (!digit && event.key !== "Backspace") {
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {event.preventDefault();}
    return;
  }
  event.preventDefault();
  const chars = current.replaceAll(/\D/g, "").padStart(slots.length, "0").slice(-slots.length).split("");
  if (digit) {
    const index = slotAt(slots, input.selectionStart);
    chars[index] = event.key;
    const next = formatMask(template, chars.join(""));
    if (!accept(next)) {return;}
    apply(next);
    const caret = slots[index + 1] ?? template.length;
    requestAnimationFrame(() => input.setSelectionRange(caret, caret));
    return;
  }
  const index = slotBefore(slots, input.selectionStart);
  if (index < 0) {return;}
  chars[index] = "0";
  const next = formatMask(template, chars.join(""));
  if (!accept(next)) {return;}
  apply(next);
  requestAnimationFrame(() => input.setSelectionRange(slots[index], slots[index]));
}

function pasteMask(text, template, accept, apply) {
  const slots = maskSlots(template);
  const next = formatMask(template, text.replaceAll(/\D/g, "").slice(0, slots.length).padStart(slots.length, "0"));
  if (!accept(next)) {return;}
  apply(next);
}

function withTime(date, time) {
  const next = startOfDay(date);
  next.setHours(time.hours, time.minutes, 0, 0);
  return next;
}

function parseField(text) {
  const match = text.trim().match(/^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})$/);
  if (!match) {return null;}
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {return null;}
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
    if (days.some((day) => day.getMonth() === month)) {weeks.push(days);}
  }
  return weeks;
}

export function DatePickerCard({ value, defaultValue = new Date(), onApply, onCancel }) {
  const source = value ?? defaultValue;
  const initial = withTime(source, { hours: source.getHours(), minutes: source.getMinutes() });
  const [committed, setCommitted] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [cursor, setCursor] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const [field, setField] = useState(fieldLabel(initial));
  const [time, setTime] = useState({ hours: initial.getHours(), minutes: initial.getMinutes() });
  const [timeField, setTimeField] = useState(timeLabel(initial));

  const shown = value ? startOfDay(value) : committed;
  const selected = value ? shown : draft;

  function focusMonth(date) {
    setCursor(new Date(date.getFullYear(), date.getMonth(), 1));
  }

  function choose(date) {
    const next = startOfDay(date);
    if (value === undefined) {setDraft(next);}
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

  function commitTime() {
    const next = parseTime(timeField);
    if (!next) {
      setTimeField(timeLabel(withTime(selected, time)));
      return;
    }
    setTime(next);
    setTimeField(timeLabel(withTime(selected, next)));
  }

  function editTime(event) {
    editMask(event, TIME_MASK, timeField, parseTime, (next) => {
      setTimeField(next);
      setTime(parseTime(next));
    });
  }

  function editDate(event) {
    editMask(event, DATE_MASK, field, parseField, (next) => {
      setField(next);
      choose(parseField(next));
    });
  }

  function cancel() {
    if (value === undefined) {
      setDraft(committed);
      setField(fieldLabel(committed));
      setTime({ hours: committed.getHours(), minutes: committed.getMinutes() });
      setTimeField(timeLabel(committed));
      focusMonth(committed);
    }
    onCancel?.();
  }

  function apply() {
    const next = withTime(parseField(field) ?? selected, parseTime(timeField) ?? time);
    if (value === undefined) {setCommitted(next);}
    setField(fieldLabel(next));
    setTime({ hours: next.getHours(), minutes: next.getMinutes() });
    setTimeField(timeLabel(next));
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
            className="dp-field dp-time"
            aria-label="Time"
            inputMode="numeric"
            maxLength={5}
            value={timeField}
            onChange={() => {}}
            onBlur={commitTime}
            onPaste={(event) => {
              event.preventDefault();
              pasteMask(event.clipboardData.getData("text"), TIME_MASK, parseTime, (next) => {
                setTimeField(next);
                setTime(parseTime(next));
              });
            }}
            onKeyDown={editTime}
          />
          <input
            className="dp-field"
            aria-label="Date"
            inputMode="numeric"
            maxLength={DATE_MASK.length}
            value={field}
            onChange={() => {}}
            onBlur={commitField}
            onPaste={(event) => {
              event.preventDefault();
              pasteMask(event.clipboardData.getData("text"), DATE_MASK, parseField, (next) => {
                setField(next);
                choose(parseField(next));
              });
            }}
            onKeyDown={editDate}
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function utcDay(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export const PERIOD_START_DAY = 25;

function clampDay(startDay) {
  const day = Math.trunc(Number(startDay));
  if (!Number.isFinite(day)) {return PERIOD_START_DAY;}
  return Math.min(28, Math.max(1, day));
}

/** Company payday is the 25th, or the Friday before when that date is a weekend. Other start days stay put. */
export function paydayDate(year, monthIndex, startDay = PERIOD_START_DAY) {
  const day = clampDay(startDay);
  const date = new Date(year, monthIndex, day);
  if (day !== PERIOD_START_DAY) {return date;}
  const weekday = date.getDay();
  if (weekday === 6) {date.setDate(day - 1);}
  else if (weekday === 0) {date.setDate(day - 2);}
  return date;
}

export function periodForMonth(year, monthIndex, startDay = PERIOD_START_DAY) {
  const day = clampDay(startDay);
  if (day === 1) {
    return {
      start: new Date(year, monthIndex, 1),
      end: new Date(year, monthIndex + 1, 0),
    };
  }
  const payday = paydayDate(year, monthIndex, day);
  const prev = new Date(year, monthIndex - 1, 1);
  const start = paydayDate(prev.getFullYear(), prev.getMonth(), day);
  const end = new Date(payday.getFullYear(), payday.getMonth(), payday.getDate() - 1);
  return { start, end };
}

export function activeMonth(now, startDay = PERIOD_START_DAY) {
  const day = clampDay(startDay);
  const payday = paydayDate(now.getFullYear(), now.getMonth(), day);
  const shift = day > 1 && utcDay(now) >= utcDay(payday) ? 1 : 0;
  return new Date(now.getFullYear(), now.getMonth() + shift, 1);
}

export function labeledPeriod(now, monthOffset = 0, startDay = PERIOD_START_DAY) {
  const label = activeMonth(now, startDay);
  const view = new Date(label.getFullYear(), label.getMonth() + monthOffset, 1);
  const { start, end } = periodForMonth(view.getFullYear(), view.getMonth(), startDay);
  return { start, end, asOf: monthOffset === 0 ? now : end };
}

export function inLabeledMonth(date, today, startDay = PERIOD_START_DAY) {
  const label = activeMonth(today, startDay);
  const { start, end } = periodForMonth(label.getFullYear(), label.getMonth(), startDay);
  const day = utcDay(date);
  return day >= utcDay(start) && day <= Math.min(utcDay(today), utcDay(end));
}

/**
 * Default period runs from one payday through the day before the next.
 * The 25th moves to Friday when it falls on Saturday or Sunday.
 * startDay 1 is the calendar month.
 */
export function liquidityPeriod(today = new Date(), startDay = PERIOD_START_DAY) {
  const day = clampDay(startDay);
  const label = activeMonth(today, day);
  const { start, end } = periodForMonth(label.getFullYear(), label.getMonth(), day);
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const totalDays = Math.round((utcDay(end) - utcDay(start)) / 86_400_000) + 1;
  const daysLeft = Math.max(0, Math.round((utcDay(end) - utcDay(todayDate)) / 86_400_000));
  const elapsedDays = Math.min(totalDays, totalDays - daysLeft);

  return { startDate: start, endDate: end, totalDays, daysLeft, elapsedDays, calendarMonth: day === 1 };
}

export function formatDay(date) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

const december = periodForMonth(2026, 11);
if (
  december.start.getMonth() !== 10 ||
  december.start.getDate() !== 25 ||
  december.end.getMonth() !== 11 ||
  december.end.getDate() !== 24
) {
  throw new Error("December period must run 25 Nov through 24 Dec");
}

const dec24 = activeMonth(new Date(2026, 11, 24), 25);
const dec25 = activeMonth(new Date(2026, 11, 25), 25);
if (dec24.getFullYear() !== 2026 || dec24.getMonth() !== 11 || dec25.getFullYear() !== 2027 || dec25.getMonth() !== 0) {
  throw new Error("start day 25: the 24th stays in the month that ends that day; the 25th opens the next label");
}

const march = periodForMonth(2026, 2, 1);
if (march.start.getMonth() !== 2 || march.start.getDate() !== 1 || march.end.getMonth() !== 2 || march.end.getDate() !== 31) {
  throw new Error("start day 1: March is 1 Mar–31 Mar");
}

const mid = new Date(2026, 2, 18);
const currentCycle = labeledPeriod(mid, 0, 10);
const previousCycle = labeledPeriod(mid, -1, 10);
const elapsed = Math.round((utcDay(currentCycle.asOf) - utcDay(currentCycle.start)) / 86_400_000) + 1;
const previousEnd = new Date(previousCycle.start.getFullYear(), previousCycle.start.getMonth(), previousCycle.start.getDate() + elapsed - 1);
if (previousEnd.getMonth() !== 1 || previousEnd.getDate() !== 18 || currentCycle.start.getDate() !== 10) {
  throw new Error("previous cycle ends on the same elapsed day");
}

const october = periodForMonth(2026, 9);
const oct22 = activeMonth(new Date(2026, 9, 22));
const oct23 = activeMonth(new Date(2026, 9, 23));
if (
  october.start.getMonth() !== 8 || october.start.getDate() !== 25 ||
  october.end.getMonth() !== 9 || october.end.getDate() !== 22 ||
  oct22.getMonth() !== 9 || oct23.getMonth() !== 10
) {
  throw new Error("Sunday 25 Oct 2026 pays Friday 23 Oct and opens the next label that day");
}

const april = periodForMonth(2026, 3);
const may = periodForMonth(2026, 4);
if (april.end.getMonth() !== 3 || april.end.getDate() !== 23 || may.start.getMonth() !== 3 || may.start.getDate() !== 24 || may.end.getDate() !== 24) {
  throw new Error("Saturday 25 Apr pays Friday 24 Apr; Monday 25 May stays the 25th");
}

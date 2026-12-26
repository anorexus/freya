import { useSyncExternalStore } from "react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HOLIDAY_CACHE_KEY = "freya.holidayYears.v1";

export function utcDay(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export const PERIOD_START_DAY = 25;

function clampDay(startDay) {
  const day = Math.trunc(Number(startDay));
  if (!Number.isFinite(day)) {return PERIOD_START_DAY;}
  return Math.min(28, Math.max(1, day));
}

// Libur nasional from the SKB 3 Menteri for 2025–2027. Cuti bersama is left to the company.
// A year missing here is fetched once from Tanggal Merah and kept in localStorage.
const NATIONAL_HOLIDAYS = new Set([
  "2025-01-01", "2025-01-27", "2025-01-29", "2025-03-29", "2025-03-31", "2025-04-01",
  "2025-04-18", "2025-04-20", "2025-05-01", "2025-05-12", "2025-05-29", "2025-06-01",
  "2025-06-06", "2025-06-27", "2025-08-17", "2025-09-05", "2025-12-25",
  "2026-01-01", "2026-01-16", "2026-02-17", "2026-03-19", "2026-03-21", "2026-03-22",
  "2026-04-03", "2026-04-05", "2026-05-01", "2026-05-14", "2026-05-27", "2026-05-31",
  "2026-06-01", "2026-06-16", "2026-08-17", "2026-08-25", "2026-12-25",
  "2027-01-01", "2027-01-05", "2027-02-06", "2027-03-08", "2027-03-10", "2027-03-11",
  "2027-03-26", "2027-03-28", "2027-05-01", "2027-05-06", "2027-05-17", "2027-05-20",
  "2027-06-01", "2027-06-06", "2027-08-15", "2027-08-17", "2027-12-25", "2027-12-26",
]);

function isoDay(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const EXTRA_HOLIDAYS = new Set();
const LOADED_YEARS = new Set();
const holidayListeners = new Set();

function yearIsBundled(year) {
  const prefix = `${year}-`;
  for (const day of NATIONAL_HOLIDAYS) {
    if (day.startsWith(prefix)) {return true;}
  }
  return false;
}

function readHolidayCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HOLIDAY_CACHE_KEY));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function ensureHolidayYear(year) {
  if (!Number.isInteger(year) || yearIsBundled(year) || LOADED_YEARS.has(year)) {return;}
  LOADED_YEARS.add(year);
  const cached = readHolidayCache()[year];
  if (Array.isArray(cached)) {
    for (const day of cached) {EXTRA_HOLIDAYS.add(day);}
    return;
  }
  if (typeof fetch !== "function") {return;}
  fetch(`https://tanggalmerah.upset.dev/api/holidays?year=${year}&type=holiday`)
    .then((response) => (response.ok ? response.json() : null))
    .then((body) => {
      if (!body?.success || !Array.isArray(body.data)) {return;}
      const dates = body.data
        .map((row) => row.date)
        .filter((day) => typeof day === "string" && day.startsWith(`${year}-`));
      for (const day of dates) {EXTRA_HOLIDAYS.add(day);}
      try {
        const cache = readHolidayCache();
        cache[year] = dates;
        localStorage.setItem(HOLIDAY_CACHE_KEY, JSON.stringify(cache));
      } catch {
        // Private mode keeps the dates for this visit only.
      }
      for (const listener of holidayListeners) {listener();}
    })
    .catch(() => undefined);
}

function isDayOff(date) {
  ensureHolidayYear(date.getFullYear());
  const weekday = date.getDay();
  return weekday === 0 || weekday === 6 || NATIONAL_HOLIDAYS.has(isoDay(date)) || EXTRA_HOLIDAYS.has(isoDay(date));
}

function subscribeHolidays(listener) {
  holidayListeners.add(listener);
  return () => holidayListeners.delete(listener);
}

export function useHolidayYears() {
  return useSyncExternalStore(subscribeHolidays, () => EXTRA_HOLIDAYS.size, () => EXTRA_HOLIDAYS.size);
}

// A salary this many days from the expected payday starts the month. THR and other extra pay lands further away.
const SALARY_WINDOW = 7;
let salaryDates = [];
let salaryText = "";
let paydayMoving = true;

/** Off keeps the start day on its date: no salary, weekend or holiday moves it. */
export function setPaydayMoving(on) {
  paydayMoving = on;
  monthBounds = {};
}

/** Takes the `YYYY-MM-DD` dates of the recorded salaries. */
export function setSalaryDates(days) {
  const text = days.join();
  if (text === salaryText) {return;}
  salaryText = text;
  salaryDates = days.map((day) => new Date(`${day}T00:00:00`));
  monthBounds = {};
}

/**
 * Payday is the day the salary was recorded. Until then it is the start day, walked back over weekends and
 * Indonesian national holidays. Day 1 is the calendar month.
 */
export function paydayDate(year, monthIndex, startDay = PERIOD_START_DAY) {
  const day = clampDay(startDay);
  const date = new Date(year, monthIndex, day);
  if (day === 1 || !paydayMoving) {return date;}
  while (isDayOff(date)) {date.setDate(date.getDate() - 1);}
  const expected = utcDay(date);
  let paid = null;
  let nearest = SALARY_WINDOW + 1;
  for (const salary of salaryDates) {
    const away = Math.abs(utcDay(salary) - expected) / 86_400_000;
    if (away < nearest) {
      nearest = away;
      paid = salary;
    }
  }
  return paid ? new Date(paid) : date;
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
  // A start day early in the month can walk back into this one, so the next payday counts too.
  const next = paydayDate(now.getFullYear(), now.getMonth() + 1, day);
  let shift = 0;
  if (day > 1 && utcDay(now) >= utcDay(payday)) {shift = utcDay(now) >= utcDay(next) ? 2 : 1;}
  // A salary paid late can land in the month after its own, so the month before may still be open.
  else if (day > 1 && utcDay(now) < utcDay(paydayDate(now.getFullYear(), now.getMonth() - 1, day))) {shift = -1;}
  return new Date(now.getFullYear(), now.getMonth() + shift, 1);
}

export function labeledPeriod(now, monthOffset = 0, startDay = PERIOD_START_DAY) {
  const label = activeMonth(now, startDay);
  const view = new Date(label.getFullYear(), label.getMonth() + monthOffset, 1);
  const { start, end } = periodForMonth(view.getFullYear(), view.getMonth(), startDay);
  return { start, end, asOf: monthOffset === 0 ? now : end };
}

// Callers ask this for every row with the same `today`, so the last month's bounds are kept.
let monthBounds = {};

export function inLabeledMonth(date, today, startDay = PERIOD_START_DAY) {
  const asOf = utcDay(today);
  if (monthBounds.asOf !== asOf || monthBounds.startDay !== startDay || monthBounds.holidays !== EXTRA_HOLIDAYS.size) {
    const label = activeMonth(today, startDay);
    const { start, end } = periodForMonth(label.getFullYear(), label.getMonth(), startDay);
    monthBounds = { asOf, startDay, holidays: EXTRA_HOLIDAYS.size, start: utcDay(start), end: Math.min(asOf, utcDay(end)) };
  }
  const day = utcDay(date);
  return day >= monthBounds.start && day <= monthBounds.end;
}

/**
 * Default period runs from one payday through the day before the next.
 * Payday is the recorded salary's date, or the expected one until then (see paydayDate).
 * startDay 1 is the calendar month.
 */
export function liquidityPeriod(today = new Date(), startDay = PERIOD_START_DAY, monthEnd = null) {
  const day = clampDay(startDay);
  const label = activeMonth(today, day);
  const { start, end: cycleEnd } = periodForMonth(label.getFullYear(), label.getMonth(), day);
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = monthEnd
    ? new Date(monthEnd.getFullYear(), monthEnd.getMonth(), monthEnd.getDate())
    : cycleEnd;
  const real = new Date();
  const realDate = new Date(real.getFullYear(), real.getMonth(), real.getDate());
  const cursor = monthEnd && utcDay(realDate) < utcDay(end) ? realDate : (monthEnd ? end : todayDate);

  const totalDays = Math.round((utcDay(end) - utcDay(start)) / 86_400_000) + 1;
  const daysLeft = Math.max(0, Math.round((utcDay(end) - utcDay(cursor)) / 86_400_000));
  const elapsedDays = Math.min(totalDays, totalDays - daysLeft);

  return { startDate: start, endDate: end, totalDays, daysLeft, elapsedDays, calendarMonth: day === 1 };
}

export function formatDay(date) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

setSalaryDates(["2026-12-22"]);
const december = periodForMonth(2026, 11);
if (
  december.start.getMonth() !== 10 ||
  december.start.getDate() !== 25 ||
  december.end.getMonth() !== 11 ||
  december.end.getDate() !== 21
) {
  throw new Error("December 2026 must run 25 Nov through 21 Dec, the day before the early payday");
}

const dec21 = activeMonth(new Date(2026, 11, 21), 25);
const dec22 = activeMonth(new Date(2026, 11, 22), 25);
if (dec21.getFullYear() !== 2026 || dec21.getMonth() !== 11 || dec22.getFullYear() !== 2027 || dec22.getMonth() !== 0) {
  throw new Error("December 2026 paid early on Tuesday 22 Dec and opens the January label that day");
}

const augustPayday = paydayDate(2026, 7);
if (augustPayday.getMonth() !== 7 || augustPayday.getDate() !== 24) {
  throw new Error("Maulid on Tuesday 25 Aug 2026 pays Monday 24 Aug");
}

const boundsDay = new Date(2026, 11, 1);
if (!inLabeledMonth(boundsDay, new Date(2026, 11, 21)) || inLabeledMonth(boundsDay, new Date(2026, 11, 22)) || inLabeledMonth(new Date(2026, 10, 25), new Date(2026, 11, 21), 1) || !inLabeledMonth(boundsDay, new Date(2026, 11, 21))) {
  throw new Error("kept month bounds follow the day and the start day");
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

const pastNovember = liquidityPeriod(new Date(2026, 10, 24), 25, new Date(2026, 10, 30));
if (
  pastNovember.startDate.getMonth() !== 9 || pastNovember.startDate.getDate() !== 23 ||
  pastNovember.endDate.getMonth() !== 10 || pastNovember.endDate.getDate() !== 30
) {
  throw new Error("past November liquidity runs 23 Oct through 30 Nov");
}

const april = periodForMonth(2026, 3);
const may = periodForMonth(2026, 4);
if (april.end.getMonth() !== 3 || april.end.getDate() !== 23 || may.start.getMonth() !== 3 || may.start.getDate() !== 24 || may.end.getDate() !== 24) {
  throw new Error("Saturday 25 Apr pays Friday 24 Apr; Monday 25 May stays the 25th");
}

// 10 May 2026 is a Sunday; 2 May 2026 is a Saturday after the 1 May holiday, so it pays 30 Apr.
if (paydayDate(2026, 4, 10).getDate() !== 8 || paydayDate(2026, 4, 2).getDate() !== 30 || activeMonth(new Date(2026, 3, 30), 2).getMonth() !== 5) {
  throw new Error("any start day walks back over days off, even into the month before");
}
// Paid 24 Mar 2025 against an expected 25 Mar; the 9 Mar 2026 THR is too far from payday to start a month.
setSalaryDates(["2025-02-25", "2025-03-24", "2025-04-25", "2026-03-09"]);
const april2025 = periodForMonth(2025, 3);
if (isoDay(april2025.start) !== "2025-03-24" || isoDay(april2025.end) !== "2025-04-24" || activeMonth(new Date(2025, 2, 24)).getMonth() !== 3 || paydayDate(2026, 2).getDate() !== 25) {
  throw new Error("a recorded salary starts the month; extra pay does not");
}
setSalaryDates(["2026-06-20", "2026-06-24", "2026-09-02"]);
if (paydayDate(2026, 5).getDate() !== 24 || isoDay(paydayDate(2026, 7, 28)) !== "2026-09-02" || activeMonth(new Date(2026, 8, 1), 28).getMonth() !== 7 || activeMonth(new Date(2026, 8, 2), 28).getMonth() !== 8) {
  throw new Error("the salary nearest payday wins, and one paid late keeps the month open");
}
setPaydayMoving(false);
if (paydayDate(2026, 5).getDate() !== 25 || paydayDate(2026, 9).getDate() !== 25) {
  throw new Error("a custom date never moves");
}
setPaydayMoving(true);
setSalaryDates([]);
if (paydayDate(2026, 5).getDate() !== 25 || paydayDate(2026, 11).getDate() !== 24) {
  throw new Error("without a salary, payday goes back to the expected day");
}

import { useSyncExternalStore } from "react";

/** Shared labeled-month offset. Survives page switches in one app load. */
let state = { offset: 0, chosen: false };
const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readViewMonth() {
  return state;
}

/** User picked a month. Later pages must not overwrite it. */
export function chooseMonth(offset) {
  state = { offset, chosen: true };
  emit();
}

export function stepMonth(delta, min, max) {
  chooseMonth(Math.min(max, Math.max(min, state.offset + delta)));
}

/** Default to the latest transaction month until the user picks one. */
export function adoptMonth(offset) {
  if (state.chosen || state.offset === offset) {return;}
  state = { offset, chosen: false };
  emit();
}

export function useViewMonth() {
  return useSyncExternalStore(subscribe, readViewMonth, readViewMonth);
}

adoptMonth(-1);
if (readViewMonth().offset !== -1 || readViewMonth().chosen) {
  throw new Error("view month adopt");
}
chooseMonth(-2);
adoptMonth(0);
if (readViewMonth().offset !== -2 || !readViewMonth().chosen) {
  throw new Error("view month choice");
}
state = { offset: 0, chosen: false };

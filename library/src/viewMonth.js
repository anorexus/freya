import { useState } from "react";

/** The month one page is viewing, as an offset from the current one. It follows `opening` until the user picks a month, and resets when the page closes. */
export function useViewMonth(opening, initial = null) {
  const [chosen, chooseMonth] = useState(initial);
  const offset = chosen ?? opening;
  return {
    offset,
    chooseMonth,
    stepMonth: (delta, min, max) => chooseMonth(Math.min(max, Math.max(min, offset + delta))),
  };
}

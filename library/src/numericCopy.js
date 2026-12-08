export function numericValue(text) {
  const cleaned = String(text).replaceAll(/Rp/gi, "").replaceAll(/\s/g, "");
  const match = cleaned.match(/-?\d[\d.,]*[KkMm]?/);
  if (!match) {return "";}
  let raw = match[0];
  let multiplier = 1;
  if (/[Mm]$/.test(raw)) {
    multiplier = 1_000_000;
    raw = raw.slice(0, -1);
  } else if (/[Kk]$/.test(raw)) {
    multiplier = 1000;
    raw = raw.slice(0, -1);
  }
  const amount = Number(raw.replaceAll(',', ""));
  if (!Number.isFinite(amount)) {return "";}
  return String(Math.round(amount * multiplier));
}

export function blockTextSelection(event) {
  const target = event.target;
  if (target instanceof Element && target.closest("input, textarea, [contenteditable='true']")) {return;}
  event.preventDefault();
}

export function onNumericCopy(event) {
  const target = event.target;
  if (target instanceof Element) {
    const field = target.closest("input, textarea, [contenteditable='true']");
    if (field) {return;}
  }
  const selected = window.getSelection?.()?.toString() ?? "";
  const numeric = numericValue(selected);
  if (!numeric) {
    event.preventDefault();
    return;
  }
  event.preventDefault();
  event.clipboardData?.setData("text/plain", numeric);
}

import { useLayoutEffect, useRef } from "react";
import "./Odometer.css";

const STEP = (50 * Math.PI) / 180;
const ENTER_MS = 60;
const FADE_END = 1.8;
const LAND_AT = 0.6;
const ARRIVE_AT = 0.29;
const CLEAR_MS = 100;

function digitsOnly(text) {
  return [...text].filter((char) => char >= "0" && char <= "9").join("");
}

function places(from, to) {
  const next = digitsOnly(to);
  const prior = digitsOnly(from).padStart(next.length, "0").slice(-next.length);
  return [...next].map((digit, index) => prior[index] + digit).join(",");
}

function rolls(index, count, fromDigit, toDigit, tail) {
  if (fromDigit === toDigit) {return false;}
  return tail ? index === count - 1 : true;
}

if (places("Rp1", "Rp15") !== "01,15" || places("Rp15", "Rp1") !== "51" || places("+Rp401,787,000", "Rp0") !== "00" || places("Rp15", "Rp15") !== "11,55" || !rolls(0, 2, 1, 5, false) || !rolls(1, 2, 1, 5, false) || rolls(0, 1, 3, 3, false) || rolls(0, 2, 1, 5, true) || !rolls(1, 2, 1, 5, true)) {
  throw new Error("drum places match the next amount, aligned from the right; only an input rolls the last digit");
}

function token(el, name, fallback) {
  const value = parseFloat(getComputedStyle(el).getPropertyValue(name));
  return Number.isNaN(value) ? fallback : value;
}

function bezier([x1, y1, x2, y2]) {
  const at = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
  return (x) => {
    if (x <= 0) {return 0;}
    if (x >= 1) {return 1;}
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 20; i += 1) {
      if (at(x1, x2, t) < x) {lo = t;} else {hi = t;}
      t = (lo + hi) / 2;
    }
    return at(y1, y2, t);
  };
}

function smooth(x) {
  const clamped = Math.max(0, Math.min(1, x));
  return clamped * clamped * (3 - 2 * clamped);
}

function wave(s) {
  return s >= 1 ? 0 : Math.exp(-3 * s) * Math.cos(3 * Math.PI * s) * (1 - s);
}

const WAVE_TROUGH = (() => {
  let low = 0;
  for (let i = 1; i < 400; i += 1) {low = Math.min(low, wave(i / 400));}
  return -low;
})();

let cachedTokens = null;

/** The unitless settings are the same for every drum, so one read serves the page. Lengths stay in CSS: reading them back forced a layout per drum. */
function readTokens(el) {
  if (cachedTokens) {return cachedTokens;}
  const curve = getComputedStyle(el).getPropertyValue("--reel-ease").match(/cubic-bezier\(([^)]+)\)/);
  cachedTokens = {
    ease: bezier(curve ? curve[1].split(",").map(parseFloat) : [0.35, -0.02, 0.43, 1]),
    sideScale: token(el, "--reel-side-scale", 0.7),
    sideOpacity: token(el, "--reel-side-opacity", 0.17),
    centerScale: token(el, "--reel-center-scale", 0.9),
    anticDur: token(el, "--reel-antic-dur", 50),
    anticScale: token(el, "--reel-antic-scale", 0.94),
    landDur: token(el, "--reel-land-dur", 370),
    landPeak: token(el, "--reel-land-peak", 1.03),
  };
  return cachedTokens;
}

function buildColumns(el, text) {
  el.replaceChildren();
  const cols = [];
  for (const char of text) {
    if (char < "0" || char > "9") {
      const sep = document.createElement("span");
      sep.className = "odometer-sep";
      sep.textContent = char;
      el.appendChild(sep);
      continue;
    }
    const col = document.createElement("span");
    col.className = "odometer-col";
    const sizer = document.createElement("span");
    sizer.className = "odometer-sizer";
    sizer.textContent = "0";
    col.appendChild(sizer);
    const cells = [];
    for (let digit = 0; digit < 10; digit += 1) {
      const cell = document.createElement("span");
      cell.className = "odometer-digit";
      cell.textContent = String(digit);
      col.appendChild(cell);
      cells.push(cell);
    }
    el.appendChild(col);
    cols.push({ cells, digit: Number(char) });
  }
  return cols;
}

function rest(col, digit) {
  col.cells.forEach((cell, index) => {
    cell.style.transform = "none";
    cell.style.filter = "none";
    cell.style.zIndex = "";
    cell.style.opacity = index === digit ? "1" : "0";
  });
}

function look(dist, middle, tokens) {
  const angle = Math.min(dist * STEP, Math.PI / 2);
  const face = (Math.cos(angle) - Math.cos(STEP)) / (1 - Math.cos(STEP));
  return {
    angle,
    scale: tokens.sideScale + (middle - tokens.sideScale) * face,
    back: dist <= 1 ? 1 + (tokens.sideOpacity - 1) * dist : tokens.sideOpacity * (1 - (dist - 1) / (FADE_END - 1)),
  };
}

function place(col, pos, spread, middle, tokens, land) {
  col.cells.forEach((cell, digit) => {
    let slot = (((digit - pos) % 10) + 10) % 10;
    if (slot > 5) {slot -= 10;}
    const dist = Math.abs(slot);
    if (dist >= FADE_END) {
      cell.style.opacity = "0";
      return;
    }
    const view = look(dist, middle, tokens);
    let offset = ((slot < 0 ? 1 : -1) * Math.sin(view.angle)) / Math.sin(STEP);
    let lift = 0;
    const side = Math.min(dist, 1);
    const away = Math.max(0, Math.min(1, (dist - 0.3) / 0.5));
    let opacity = view.back * (1 - (1 - spread) * away);
    let scale = view.scale;
    let z = 100 - Math.round(dist * 10);
    if (land && digit === col.digit) {
      offset *= land.arrive;
      lift = land.lift;
      scale = land.scale;
      opacity = land.opacity;
      z = 200;
    }
    cell.style.transform = `translateY(calc(var(--reel-side-offset) * ${offset.toFixed(4)} + var(--reel-antic-lift) * ${lift.toFixed(4)})) scale(${scale.toFixed(4)})`;
    cell.style.filter = spread > 0.005 ? `blur(calc(var(--reel-center-blur) * ${((1 - side) * spread).toFixed(4)} + var(--reel-side-blur) * ${(side * spread).toFixed(4)}))` : "none";
    cell.style.opacity = opacity.toFixed(3);
    cell.style.zIndex = String(z);
  });
}

function roll(el, from, to, tail, pace) {
  const stagger = Math.round(pace * (45 / 65));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    buildColumns(el, to).forEach((col) => rest(col, col.digit));
    return () => {};
  }
  const cols = buildColumns(el, to);
  const prior = digitsOnly(from).padStart(cols.length, "0").slice(-cols.length);
  const tokens = readTokens(el);
  cols.forEach((col, index) => {
    col.from = Number(prior[index]);
    if (!rolls(index, cols.length, col.from, col.digit, tail)) {
      rest(col, col.digit);
      col.done = true;
      return;
    }
    rest(col, col.from);
  });
  const started = performance.now();
  let frame = 0;
  const tick = () => {
    const elapsed = performance.now() - started;
    let running = false;
    cols.forEach((col, index) => {
      if (col.done) {return;}
      const local = elapsed - index * stagger;
      if (local <= 0) {
        running = true;
        return;
      }
      const total = (col.digit - col.from + 10) % 10;
      const pos = col.from + total * tokens.ease(local / (total * pace));
      const enter = Math.min(1, local / ENTER_MS);
      if (col.landAt === undefined && col.from + total - pos < LAND_AT) {col.landAt = elapsed;}
      const since = col.landAt === undefined ? -1 : elapsed - col.landAt;
      if (since >= tokens.anticDur + tokens.landDur) {
        rest(col, col.digit);
        col.done = true;
        return;
      }
      running = true;
      const middle = 1 + (tokens.centerScale - 1) * enter;
      let spread = enter;
      let land = null;
      if (since >= 0) {
        if (!col.landFrom) {col.landFrom = look(col.from + total - pos, middle, tokens);}
        const arrive = 1 - smooth(since / (tokens.anticDur + tokens.landDur * ARRIVE_AT));
        if (since < tokens.anticDur) {
          const anticipation = smooth(since / tokens.anticDur);
          land = {
            scale: col.landFrom.scale + (tokens.anticScale - col.landFrom.scale) * anticipation,
            lift: -anticipation,
            opacity: col.landFrom.back + (1 - col.landFrom.back) * anticipation,
            arrive,
          };
        } else {
          const spring = (since - tokens.anticDur) / tokens.landDur;
          const swing = wave(spring);
          land = {
            scale: spring < 1 / 6 ? 1 + (tokens.anticScale - 1) * swing : 1 - ((tokens.landPeak - 1) * swing) / WAVE_TROUGH,
            lift: -swing,
            opacity: 1,
            arrive,
          };
          spread = 1 - Math.min(1, (since - tokens.anticDur) / CLEAR_MS);
        }
      }
      place(col, pos, spread, middle, tokens, land);
    });
    if (running) {frame = requestAnimationFrame(tick);}
  };
  tick();
  return () => cancelAnimationFrame(frame);
}

/** `base` is the resting amount under a hover preview. When given, only a change of `base` rolls; a preview shows at once. */
export function Odometer({ text, base, pace = 65, intro = false, tail = false }) {
  const ref = useRef(null);
  const shown = useRef(null);
  const settled = useRef(base);
  useLayoutEffect(() => {
    const el = ref.current;
    if (shown.current == null && intro && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const cancel = roll(el, text.replace(/\d/g, "0"), text, tail, pace);
      const commit = requestAnimationFrame(() => {
        shown.current = text;
        settled.current = base;
      });
      return () => {
        cancelAnimationFrame(commit);
        cancel();
      };
    }
    const preview = base !== undefined && settled.current === base;
    if (shown.current == null || shown.current === text || preview) {
      buildColumns(el, text).forEach((col) => rest(col, col.digit));
      shown.current = text;
      settled.current = base;
      return undefined;
    }
    const from = shown.current;
    // shortcut: a new value restarts from the last committed text, revisit if fast typing should continue mid-spin
    const cancel = roll(el, from, text, tail, pace);
    const commit = requestAnimationFrame(() => {
      shown.current = text;
      settled.current = base;
    });
    return () => {
      cancelAnimationFrame(commit);
      cancel();
    };
  }, [text, base, pace, intro, tail]);
  return <span ref={ref} className="odometer" aria-hidden="true" />;
}

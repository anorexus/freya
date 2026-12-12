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

function rollTarget(from, to) {
  const fromDigits = digitsOnly(from);
  const toDigits = digitsOnly(to);
  if (fromDigits.length <= toDigits.length) {return to;}
  const padded = toDigits.padStart(fromDigits.length, "0");
  let index = 0;
  return [...from].map((char) => (char >= "0" && char <= "9" ? padded[index++] : char)).join("");
}

function rolls(index, count, fromDigit, toDigit, tail) {
  if (fromDigit === toDigit) {return false;}
  return tail ? index === count - 1 : true;
}

if (places("Rp1", "Rp15") !== "01,15" || places("Rp15", "Rp15") !== "11,55" || rollTarget("+Rp401,787,000", "Rp0") !== "+Rp000,000,000" || !rolls(0, 2, 1, 5, false) || !rolls(1, 2, 1, 5, false) || rolls(0, 1, 3, 3, false) || rolls(0, 2, 1, 5, true) || !rolls(1, 2, 1, 5, true)) {
  throw new Error("drum places align from the right; only an input rolls the last digit");
}

function token(el, name, fallback) {
  const value = parseFloat(getComputedStyle(el).getPropertyValue(name));
  return Number.isNaN(value) ? fallback : value;
}

function length(el, name, fallbackEm) {
  const probe = document.createElement("span");
  probe.style.cssText = `position:absolute;visibility:hidden;width:var(${name})`;
  el.appendChild(probe);
  const px = probe.getBoundingClientRect().width;
  probe.remove();
  return px || fallbackEm * (parseFloat(getComputedStyle(el).fontSize) || 16);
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

function readTokens(el) {
  const curve = getComputedStyle(el).getPropertyValue("--reel-ease").match(/cubic-bezier\(([^)]+)\)/);
  return {
    stepDur: token(el, "--reel-step-dur", 65),
    stagger: token(el, "--reel-stagger", 45),
    ease: bezier(curve ? curve[1].split(",").map(parseFloat) : [0.35, -0.02, 0.43, 1]),
    offset: length(el, "--reel-side-offset", 0.52),
    sideScale: token(el, "--reel-side-scale", 0.7),
    sideBlur: length(el, "--reel-side-blur", 0.083),
    sideOpacity: token(el, "--reel-side-opacity", 0.17),
    centerScale: token(el, "--reel-center-scale", 0.9),
    centerBlur: length(el, "--reel-center-blur", 0.042),
    anticDur: token(el, "--reel-antic-dur", 50),
    anticScale: token(el, "--reel-antic-scale", 0.94),
    anticLift: length(el, "--reel-antic-lift", 0.125),
    landDur: token(el, "--reel-land-dur", 370),
    landPeak: token(el, "--reel-land-peak", 1.03),
  };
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
  const radius = tokens.offset / Math.sin(STEP);
  col.cells.forEach((cell, digit) => {
    let slot = (((digit - pos) % 10) + 10) % 10;
    if (slot > 5) {slot -= 10;}
    const dist = Math.abs(slot);
    if (dist >= FADE_END) {
      cell.style.opacity = "0";
      return;
    }
    const view = look(dist, middle, tokens);
    let y = (slot < 0 ? 1 : -1) * radius * Math.sin(view.angle);
    const blur = (tokens.centerBlur + (tokens.sideBlur - tokens.centerBlur) * Math.min(dist, 1)) * spread;
    const away = Math.max(0, Math.min(1, (dist - 0.3) / 0.5));
    let opacity = view.back * (1 - (1 - spread) * away);
    let scale = view.scale;
    let z = 100 - Math.round(dist * 10);
    if (land && digit === col.digit) {
      y = y * land.arrive + land.lift;
      scale = land.scale;
      opacity = land.opacity;
      z = 200;
    }
    cell.style.transform = `translateY(${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
    cell.style.filter = blur > 0.01 ? `blur(${blur.toFixed(2)}px)` : "none";
    cell.style.opacity = opacity.toFixed(3);
    cell.style.zIndex = String(z);
  });
}

function roll(el, from, to, tail) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    buildColumns(el, to).forEach((col) => rest(col, col.digit));
    return () => {};
  }
  const target = rollTarget(from, to);
  const cols = buildColumns(el, target);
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
      const local = elapsed - index * tokens.stagger;
      if (local <= 0) {
        running = true;
        return;
      }
      const total = (col.digit - col.from + 10) % 10;
      const pos = col.from + total * tokens.ease(local / (total * tokens.stepDur));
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
            lift: -tokens.anticLift * anticipation,
            opacity: col.landFrom.back + (1 - col.landFrom.back) * anticipation,
            arrive,
          };
        } else {
          const spring = (since - tokens.anticDur) / tokens.landDur;
          const swing = wave(spring);
          land = {
            scale: spring < 1 / 6 ? 1 + (tokens.anticScale - 1) * swing : 1 - ((tokens.landPeak - 1) * swing) / WAVE_TROUGH,
            lift: -tokens.anticLift * swing,
            opacity: 1,
            arrive,
          };
          spread = 1 - Math.min(1, (since - tokens.anticDur) / CLEAR_MS);
        }
      }
      place(col, pos, spread, middle, tokens, land);
    });
    if (running) {frame = requestAnimationFrame(tick);}
    else if (target !== to) {buildColumns(el, to).forEach((col) => rest(col, col.digit));}
  };
  tick();
  return () => cancelAnimationFrame(frame);
}

export function Odometer({ text, pace = 65, intro = false, tail = false }) {
  const ref = useRef(null);
  const shown = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    el.style.setProperty("--reel-step-dur", `${pace}ms`);
    el.style.setProperty("--reel-stagger", `${Math.round(pace * (45 / 65))}ms`);
    if (shown.current == null && intro && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const cancel = roll(el, text.replace(/\d/g, "0"), text, tail);
      const commit = requestAnimationFrame(() => { shown.current = text; });
      return () => {
        cancelAnimationFrame(commit);
        cancel();
      };
    }
    if (shown.current == null || shown.current === text) {
      buildColumns(el, text).forEach((col) => rest(col, col.digit));
      shown.current = text;
      return undefined;
    }
    const from = shown.current;
    // shortcut: a new value restarts from the last committed text, revisit if fast typing should continue mid-spin
    const cancel = roll(el, from, text, tail);
    const commit = requestAnimationFrame(() => { shown.current = text; });
    return () => {
      cancelAnimationFrame(commit);
      cancel();
    };
  }, [text, pace, intro, tail]);
  return <span ref={ref} className="odometer" aria-hidden="true" />;
}

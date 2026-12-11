import { useEffect, useRef, useState } from "react";
import "./Odometer.css";

function digitIds(prevIds, prevDigits, nextDigits, startId) {
  const ids = [];
  let id = startId;
  let index = 0;
  while (index < prevDigits.length && index < nextDigits.length && prevDigits[index] === nextDigits[index]) {
    ids.push(prevIds[index]);
    index += 1;
  }
  let prevEnd = prevDigits.length - 1;
  let nextEnd = nextDigits.length - 1;
  const suffix = [];
  while (prevEnd >= index && nextEnd >= index && prevDigits[prevEnd] === nextDigits[nextEnd]) {
    suffix.push(prevIds[prevEnd]);
    prevEnd -= 1;
    nextEnd -= 1;
  }
  suffix.reverse();
  for (let cursor = index; cursor <= nextEnd; cursor += 1) {
    ids.push(id);
    id += 1;
  }
  return { ids: ids.concat(suffix), nextId: id };
}

const typedDigit = digitIds(["a"], "1", "15", 1);
if (typedDigit.ids[0] !== "a" || typedDigit.ids.length !== 2) {
  throw new Error("only the typed digit is a new odometer digit");
}

function odometerSteps(digit) {
  const end = Number(digit);
  return [3, 2, 1, 0].map((back) => (end - back + 10) % 10);
}

if (odometerSteps(0).join("") !== "7890" || odometerSteps(1).join("") !== "8901") {
  throw new Error("a typed digit rolls in across three steps");
}

function OdometerDigit({ digit, step = 0, pace = 120 }) {
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [shown, setShown] = useState(digit);
  const [atEnd, setAtEnd] = useState(reduce);
  if (shown !== digit) {
    setShown(digit);
    setAtEnd(reduce);
  }
  useEffect(() => {
    if (reduce) {return undefined;}
    const frame = requestAnimationFrame(() => setAtEnd(true));
    return () => cancelAnimationFrame(frame);
  }, [digit, reduce]);
  return (
    <span className="odometer-digit">
      <span
        className={atEnd ? "odometer-strip is-set" : "odometer-strip"}
        style={{
          "--n": atEnd ? 3 : 0,
          "--pace": `${pace}ms`,
          "--delay": `${step * pace}ms`,
          transitionDelay: atEnd ? `${step * pace}ms` : "0ms",
        }}
      >
        {odometerSteps(digit).map((item, index) => (
          <span key={item} className={index < 3 ? "is-passing" : undefined}>{item}</span>
        ))}
      </span>
    </span>
  );
}

export function Odometer({ text, pace = 120 }) {
  const digits = text.replaceAll(/\D/g, "");
  const reel = useRef({ digits: "", ids: [], nextId: 1, steps: new Map() });
  if (reel.current.digits !== digits) {
    const previous = new Set(reel.current.ids);
    const next = digitIds(reel.current.ids, reel.current.digits, digits, reel.current.nextId);
    const steps = new Map();
    let step = 0;
    next.ids.forEach((id) => {
      if (!previous.has(id)) {steps.set(id, step); step += 1;}
    });
    reel.current = { digits, ids: next.ids, nextId: next.nextId, steps };
  }
  let digitIndex = 0;
  return (
    <span className="odometer" aria-hidden="true">
      {[...text].map((char, index) => {
        if (!/\d/.test(char)) {return <span key={`m${index}`}>{char}</span>;}
        const id = reel.current.ids[digitIndex++];
        return <OdometerDigit key={id} digit={char} step={reel.current.steps.get(id) ?? 0} pace={pace} />;
      })}
    </span>
  );
}

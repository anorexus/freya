import { useEffect, useState } from "react";

const DRAW_MS = 1500;
const drawn = new Set();

/** True while a chart plays its entrance, once per app load for each `id`. Charts mounted together all play. */
export function useFirstDraw(id) {
  const [drawing, setDrawing] = useState(() => !drawn.has(id) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    drawn.add(id);
    if (!drawing) {return undefined;}
    const timer = window.setTimeout(() => setDrawing(false), DRAW_MS);
    return () => window.clearTimeout(timer);
  }, [id, drawing]);
  return drawing;
}

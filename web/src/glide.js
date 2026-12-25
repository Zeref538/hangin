import { useEffect, useRef, useState } from "react";

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const mix = (from, to, k) => (k >= 1 ? to : from.map((a, i) => a + (to[i] - a) * (1 - (1 - k) ** 4)));

/* Height of a line through [x, y] points (x rising) at any x. */
export function along(pts, x) {
  const i = pts.findIndex((p) => p[0] >= x);
  if (i <= 0) return (i ? pts.at(-1) : pts[0])[1];
  const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
  return ay + ((by - ay) * (x - ax)) / (bx - ax);
}

/* A list of numbers that eases to its new values instead of jumping. A new target takes over mid-way. */
export function useGlide(to, ms = 500) {
  const [now, setNow] = useState(to);
  const at = useRef(to);
  useEffect(() => {
    const from = at.current;
    const show = (v) => { at.current = v; setNow(v); };
    if (from.join() === to.join()) return;
    if (from.length !== to.length || calm()) return show(to);
    let raf, t0;
    const step = (t) => {
      t0 ??= t;
      const k = (t - t0) / ms;
      show(mix(from, to, k));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to.join()]);
  return now.length === to.length ? now : to;
}

export const Num = ({ v, digits = 0 }) => +useGlide([v])[0].toFixed(digits);

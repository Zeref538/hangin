import { useEffect, useRef } from "react";

export const SPECK_UG = 0.1;  // one speck stands for this much PM2.5, in µg/m³
const MAX = 3000;             // ponytail: drawn count stops at 300 µg/m³, raise it if a city ever gets there
const PX_PER_KMH = 5;         // drift: 10 km/h of wind crosses 50 px in a second

/* The air itself: more dust, more specks; more wind, faster drift. */
export default function Specks({ pm, wind, color }) {
  const ref = useRef(null);
  const live = useRef({});
  live.current = { count: Math.min(Math.round(pm / SPECK_UG), MAX), wind: wind ?? 0 };
  const redraw = useRef(() => {});

  useEffect(() => {
    const cv = ref.current, ctx = cv.getContext("2d");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0, h = 0, raf = 0, seen = false, last = 0;
    const mouse = { x: -1e4, y: -1e4 };
    // x and y are 0..1 so a resize keeps the field; z is depth: near specks are bigger and faster
    const specks = Array.from({ length: MAX }, () => {
      const z = Math.random() ** 2.2;
      return { x: Math.random(), y: Math.random(), z, r: 0.7 + z * 2.3, p: Math.random() * 7, a: 0, dx: 0, dy: 0 };
    });

    const draw = (dt, t) => {
      const { count, wind } = live.current;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = getComputedStyle(cv).color; // follows the CSS colour transition and the theme
      for (let i = 0; i < MAX; i++) {
        const s = specks[i], want = i < count ? 1 : 0;
        s.a = still.matches ? want : s.a + (want - s.a) * Math.min(1, dt * 3);
        if (s.a < 0.01) continue;
        s.x = (s.x + (wind * PX_PER_KMH * (0.35 + s.z) * dt) / w) % 1;
        const x0 = s.x * w, y0 = s.y * h + Math.sin(t * 0.5 + s.p) * 5;
        const mx = x0 - mouse.x, my = y0 - mouse.y, d = Math.hypot(mx, my);
        const push = d < 110 ? (1 - d / 110) * 46 : 0;
        s.dx += ((push * mx) / (d || 1) - s.dx) * Math.min(1, dt * 6);
        s.dy += ((push * my) / (d || 1) - s.dy) * Math.min(1, dt * 6);
        ctx.globalAlpha = s.a * (0.3 + s.z * 0.5);
        ctx.beginPath();
        ctx.arc(x0 + s.dx, y0 + s.dy, s.r, 0, 6.2832);
        ctx.fill();
      }
    };
    const loop = (ms) => {
      const t = ms / 1000;
      draw(Math.min(t - last, 0.05), t);
      last = t;
      raf = requestAnimationFrame(loop);
    };
    const wake = () => {
      cancelAnimationFrame(raf);
      if (still.matches) draw(0, 0);
      else if (seen) raf = requestAnimationFrame(loop);
    };
    redraw.current = () => { if (still.matches) draw(0, 0); };

    const size = new ResizeObserver(([e]) => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = e.contentRect.width; h = e.contentRect.height;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wake();
    });
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); });
    const move = (e) => {
      const b = cv.getBoundingClientRect();
      mouse.x = e.pointerType === "mouse" ? e.clientX - b.left : -1e4;
      mouse.y = e.clientY - b.top;
    };
    const themed = new MutationObserver(() => redraw.current());
    size.observe(cv); view.observe(cv);
    themed.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    still.addEventListener("change", wake);
    addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect(); view.disconnect(); themed.disconnect();
      still.removeEventListener("change", wake);
      removeEventListener("pointermove", move);
    };
  }, []);

  useEffect(() => redraw.current(), [pm, color]);

  return <canvas className="specks" ref={ref} style={{ color }} aria-hidden="true" />;
}

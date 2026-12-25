import { useEffect, useRef } from "react";

const LINES = 80, STEPS = 18;

/* Wind over the headline. Faster when the cities are windier; bends around the mouse. */
export default function Wind({ kmh }) {
  const ref = useRef(null);
  const speed = useRef(0);
  speed.current = 60 + 9 * (kmh ?? 8); // px per second

  useEffect(() => {
    const cv = ref.current, ctx = cv.getContext("2d");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0, h = 0, raf = 0, seen = false, last = 0;
    const mouse = { x: -1e4, y: -1e4, k: 0, on: false };
    const lines = Array.from({ length: LINES }, () => ({
      x: Math.random(), y: Math.random(), z: 0.3 + Math.random() ** 2 * 0.7, p: Math.random() * 6.3,
    }));

    const draw = (dt, t) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = getComputedStyle(cv).color;
      ctx.lineCap = "round";
      mouse.k += ((mouse.on ? 1 : 0) - mouse.k) * Math.min(1, dt * 5);
      for (const s of lines) {
        const len = 90 + 260 * s.z, run = w + len;
        s.x = (s.x + (speed.current * s.z * dt) / run) % 1;
        const head = s.x * run;
        ctx.lineWidth = 0.6 + s.z;
        let px, py;
        for (let i = 0; i <= STEPS; i++) {
          const x = head - len * (1 - i / STEPS);
          let y = s.y * h + Math.sin(x * 0.006 + s.p + t * 0.25) * 14 * s.z + Math.sin(x * 0.0021 + s.p) * 22;
          const dx = x - mouse.x, dy = y - mouse.y;
          y += Math.sign(dy || 1) * 46 * mouse.k * Math.exp(-(dx * dx + dy * dy) / 9000);
          if (i) {
            ctx.globalAlpha = (i / STEPS) ** 2 * s.z * 0.55;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
          }
          px = x; py = y;
        }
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
    const size = new ResizeObserver(([e]) => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = e.contentRect.width; h = e.contentRect.height;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wake();
    });
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); });
    const themed = new MutationObserver(() => { if (still.matches) draw(0, 0); });
    const move = (e) => {
      if (!seen || e.pointerType !== "mouse") return;
      const b = cv.getBoundingClientRect();
      mouse.on = e.clientY < b.bottom;
      if (mouse.on) { mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; }
    };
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

  return <canvas className="wind" ref={ref} aria-hidden="true" />;
}

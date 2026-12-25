import { useLayoutEffect, useRef, useState } from "react";
import { catMeta, fmtTime, horizonLabel, upcoming } from "./aqi.js";
import { along, calm, useGlide } from "./glide.js";

const LIMIT = 9; // µg/m³, top of the EPA "Good" band
const phHour = (iso) => +iso.slice(11, 13);

/* worse / better / steady against the last reading */
function Trend({ from, to }) {
  const d = to - from;
  const word = Math.abs(d) < 0.5 ? "steady" : d > 0 ? "worse" : "better";
  return (
    <span className={`trend ${word}`}>
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8"
           strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 6h9M7 2.5 10.5 6 7 9.5" /></svg>
      {word}
    </span>
  );
}

/* Two measured days and one predicted day on a true time axis. Only real points can be picked. */
export default function Timeline({ city, points: real, sel, onSel }) {
  const plot = useRef(null), slider = useRef(null);
  // "" = plain, "wait" = below the screen, "draw" = drawing itself, once, when first seen
  const [stage, setStage] = useState("");
  useLayoutEffect(() => {
    if (calm() || plot.current.getBoundingClientRect().top < innerHeight) return;
    setStage("wait");
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setStage("draw"); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(plot.current);
    return () => io.disconnect();
  }, []);

  // the curve bends from one city's shape to the next; labels and picking use the real numbers
  const n = real.length;
  const flat = useGlide([
    Math.max(LIMIT * 1.4, ...real.map((p) => p.high ?? p.pm2_5)) * 1.18,
    ...real.map((p) => p.pm2_5), ...real.map((p) => p.low ?? p.pm2_5), ...real.map((p) => p.high ?? p.pm2_5),
  ], 650);
  const top = flat[0];
  const points = real.map((p, i) => ({ ...p, pm2_5: flat[1 + i], low: flat[1 + n + i], high: flat[1 + 2 * n + i] }));
  const start = points[0].h, span = points.at(-1).h - start;
  const x = (h) => ((h - start) / span) * 100;
  const y = (ug) => 100 - (ug / top) * 100;
  const line = (ps, val = (p) => p.pm2_5) => ps.map((p) => `${x(p.h).toFixed(2)},${y(val(p)).toFixed(2)}`);

  const measured = points.filter((p) => p.kind === "measured");
  const ahead = [measured.at(-1), ...points.filter((p) => p.kind === "predicted")];
  const band = [...line(ahead, (p) => p.high), ...line(ahead, (p) => p.low).reverse()];
  const nowH = (Date.now() - Date.parse(`${city.now.time}+08:00`)) / 36e5;
  const p = real[sel], meta = catMeta(p.category);
  const lastI = measured.length - 1;
  const next = upcoming(city);

  const [hx] = useGlide([x(p.h)], 260);
  const hy = along(points.map((q) => [x(q.h), y(q.pm2_5)]), hx); // the handle rides the line
  const jump = [lastI, ...next.map((f) => points.findIndex((q) => q.horizon_h === f.horizon_h))].indexOf(sel);

  const pickAt = (e) => {
    const b = plot.current.getBoundingClientRect();
    const h = start + ((e.clientX - b.left) / b.width) * span;
    onSel(points.reduce((best, q, i) => (Math.abs(q.h - h) < Math.abs(points[best].h - h) ? i : best), 0));
  };

  return (
    <div className="timeline">
      <div className="tlhead">
        <h3>The last 2 days, and the next 24 hours</h3>
        <ul className="keys">
          <li><i className="k measured" />Measured</li>
          <li><i className="k predicted" />Predicted</li>
          <li><i className="k band" />80% likely range</li>
          <li><i className="k limit" />Clean-air limit, {LIMIT} µg/m³</li>
        </ul>
      </div>

      <div className={`plot ${stage}`} ref={plot}
           onPointerDown={(e) => { plot.current.setPointerCapture(e.pointerId); slider.current.focus({ preventScroll: true }); if (e.pointerType === "mouse") pickAt(e); }}
           onPointerMove={(e) => e.buttons && pickAt(e)} onClick={pickAt}>
        <input ref={slider} type="range" className="vh" min="0" max={points.length - 1} value={sel}
               onChange={(e) => onSel(+e.target.value)} aria-label={`Hour to show for ${city.name}`}
               aria-valuetext={`${fmtTime(p.time)}, ${p.kind}: ${p.pm2_5} µg/m³, score ${p.aqi}, ${meta.word}`} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="airfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" /><stop offset="1" /></linearGradient></defs>
          <polygon className="area" points={[`${x(start)},100`, ...line(measured), `${x(0)},100`].join(" ")} />
          <polygon className="band" points={band.join(" ")} />
          <line className="limit" x1="0" x2="100" y1={y(LIMIT)} y2={y(LIMIT)} />
          {nowH > 0 && nowH < points.at(-1).h &&
            <line className="nowline" x1={x(nowH)} x2={x(nowH)} y1="0" y2="100" />}
          <polyline className="measured" points={line(measured).join(" ")} />
          <polyline className="predicted" points={line(ahead).join(" ")} />
        </svg>
        {nowH > 0 && nowH < points.at(-1).h &&
          <span className="nowlbl" style={{ left: `${x(nowH)}%` }}>now</span>}
        {ahead.slice(1).map((q) => (
          <i className="pt" key={q.h} style={{ left: `${x(q.h)}%`, top: `${y(q.pm2_5)}%`, "--at": x(q.h) / 100 }} />
        ))}
        <div className="handle" style={{ left: `${hx}%`, "--at": hx / 100 }}>
          <i style={{ top: `${hy}%` }} />
          <span>{p.pm2_5} µg/m³</span>
        </div>
      </div>
      <div className="hours" aria-hidden="true">
        {points.filter((q) => q.kind === "measured").concat(
          // hours after the last reading that have no point of their own still get a label
          Array.from({ length: points.at(-1).h }, (_, i) => ({
            h: i + 1, time: new Date(Date.parse(`${city.now.time}Z`) + (i + 1) * 36e5).toISOString().slice(0, 16),
          })))
          .filter((q) => phHour(q.time) % 12 === 0 && x(q.h) > 3 && x(q.h) < 97)
          .map((q) => (
            <span key={q.h} className={phHour(q.time) ? "noon" : ""} style={{ left: `${x(q.h)}%` }}>
              {phHour(q.time) ? "noon" : fmtTime(q.time).split(",")[0]}
            </span>
          ))}
      </div>
      <p className="hint">Drag across the chart, or use the arrow keys, to see any hour.</p>

      <div className={`jumps ${jump < 0 ? "off" : ""}`} style={{ "--i": Math.max(jump, 0), "--n": next.length + 1 }}>
        <button aria-pressed={sel === lastI} onClick={() => onSel(lastI)}>
          <span>Last reading</span>
          <b style={{ color: catMeta(city.now.category).ink }}>{catMeta(city.now.category).word}</b>
          <small>score {city.now.aqi}, {fmtTime(city.now.time)}</small>
        </button>
        {next.map((f) => {
          const i = points.findIndex((q) => q.horizon_h === f.horizon_h);
          return (
            <button key={f.horizon_h} aria-pressed={sel === i} onClick={() => onSel(i)}>
              <span>{horizonLabel(f.left)} <Trend from={city.now.pm2_5} to={f.pm2_5} /></span>
              <b style={{ color: catMeta(f.category).ink }}>{catMeta(f.category).word}</b>
              <small>score {f.aqi}, {fmtTime(f.time)}</small>
            </button>
          );
        })}
      </div>
      {!next.length && <p className="note">The last forecast has run out. A new one is on its way.</p>}
    </div>
  );
}

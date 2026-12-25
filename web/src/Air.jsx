import { useState } from "react";
import Specks, { SPECK_UG } from "./Specks.jsx";
import Timeline from "./Timeline.jsx";
import { Num } from "./glide.js";
import { agoLabel, catMeta, fmtTime, horizonLabel, scorePct, severity, timeline, upcoming } from "./aqi.js";

/* ---------- activity guide: concrete go / caution / skip advice ---------- */
// thresholds are severity ranks: [max OK, max CAUTION]; above that = skip
const ACTIVITIES = [
  { label: "Jogging or outdoor exercise", ok: 1, caution: 2, icon: "M14.5 4.5a1.5 1.5 0 1 0 0-.01M4 13l3-4.5 4.5-1.5 3.5 4 4 .5M11.5 7 10 13l4 3-1 5.5M10 13l-1.5 4L4 18.5" },
  { label: "Kids playing outside", ok: 1, caution: 2, icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM5 6.5c3 2.5 4.5 6 4 14M3.2 13.5c5-1.5 11-1 16 2.5M12 3c1 4 4 6.5 8.8 7" },
  { label: "Windows open at home", ok: 1, caution: 3, icon: "M5 3.5h14v15H5zM12 3.5v15M5 11h14M3 21h18" },
  { label: "Open-air commute (jeepney, moto)", ok: 1, caution: 3, icon: "M2.5 17V8.5L5 6h15.5v11h-1.5M2.5 17H5M9 17h6M2.5 12h18M9.5 6v6M15 6v6M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" },
  { label: "Hanging laundry outside", ok: 2, caution: 3, icon: "M8.5 4 3 7l1.8 4L7.5 10v10.5h9V10l2.7 1L21 7l-5.5-3a3.5 3.5 0 0 1-7 0Z" },
  { label: "Errands if asthmatic, elderly or pregnant", ok: 0, caution: 2, icon: "M12 20.5 4.2 12.8a4.8 4.8 0 0 1 6.8-6.8l1 1 1-1a4.8 4.8 0 0 1 6.8 6.8ZM6 12.5h3.5l1.5-3 2 5.5 1.5-2.5H18" },
];
const STATUS = {
  ok: { word: "Go", color: "var(--cat-good)" },
  caution: { word: "Take it easy", color: "var(--cat-moderate)" },
  skip: { word: "Skip it", color: "var(--cat-unhealthy)" },
};
const BANDS = ["Good", "Moderate", "Unhealthy for Sensitive Groups", "Unhealthy", "Very Unhealthy", "Hazardous"];
const STOPS = [0, 50, 100, 150, 200, 300];

const weatherLine = (wx = {}) => [
  wx.temperature_2m != null && `${wx.temperature_2m}°C`,
  wx.relative_humidity_2m != null && `${wx.relative_humidity_2m}% humidity`,
  wx.wind_speed_10m != null && `wind ${wx.wind_speed_10m} km/h`,
  wx.precipitation != null && (wx.precipitation > 0 ? `${wx.precipitation} mm rain` : "no rain"),
].filter(Boolean).join(", ");

// Which hour are we talking about, and do we know or only expect it?
const tense = (p, city) => {
  if (p.h === 0) return ["was", `At the last check, ${fmtTime(p.time)}, ${agoLabel(p.time)}.`];
  if (p.kind === "measured") return ["was", `Measured ${fmtTime(p.time)}.`];
  const f = upcoming(city).find((u) => u.horizon_h === p.horizon_h);
  // the 1-hour range holds far less often than 80% on live forecasts (see the scorecard), so it makes no promise
  const range = p.low == null ? "" : p.horizon_h === 1 ? ` Our range is ${p.low} to ${p.high} µg/m³, but this one is often too narrow.`
    : ` We're 80% sure it lands between ${p.low} and ${p.high} µg/m³.`;
  return f
    ? ["should be", `${horizonLabel(f.left)}, ${fmtTime(p.time)}.${range}`]
    : ["should have been", `Our prediction for ${fmtTime(p.time)}. That hour has passed, and no newer reading is in yet.`];
};

export default function Air({ city, cities, onPick }) {
  const points = timeline(city);
  const last = points.findIndex((p) => p.h === 0);
  const [picked, setPicked] = useState({});
  const sel = picked.id === city.id ? picked.i : last; // a new city starts at its last reading
  const p = points[sel], meta = catMeta(p.category), sev = severity(p.category);
  const [verb, note] = tense(p, city);
  const wx = city.weather ?? {};
  // cleanest moment still ahead in our own forecast
  const best = upcoming(city).reduce((a, b) => (a && a.pm2_5 <= b.pm2_5 ? a : b), null);

  return (
    <section className="air" id="air" style={{ "--air": meta.bg }}>
      <Specks pm={p.pm2_5} wind={wx.wind_speed_10m} color={meta.ink} />
      <div className="inner">
        <div className="verdict">
          <p className="lead">
            The air in{" "}
            <span className="cityselect">
              <span aria-hidden="true">{city.name}</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                   strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 9 7 7 7-7" /></svg>
              <select value={city.id} onChange={(e) => onPick(e.target.value)} aria-label="City">
                {[...cities].sort((a, b) => a.name.localeCompare(b.name))
                  .map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </span>{" "}
            {verb}
          </p>
          <div className="fit">
            <h2 key={city.id + meta.word} style={{ color: meta.ink, "--len": meta.word.length }}>
              <span className="vh">Air in {city.name}: </span>{meta.word}
            </h2>
          </div>
          <p className="score">
            Air score <b><Num v={p.aqi} /></b> out of 500, from <b><Num v={p.pm2_5} digits={1} /> µg/m³</b> of PM2.5.
          </p>
          <p className="when" aria-live="polite">{note}</p>
          <p className="advice">{meta.plain}</p>
          <p className="note">
            Officially "{p.category}" on the US EPA scale. General guidance, not medical advice: if you
            have a health condition, follow your doctor.
          </p>
          {weatherLine(wx) && <p className="note">Weather at the last check: {weatherLine(wx)}.</p>}
        </div>

        <div className="acts">
          <h3>{p.h === 0 ? "Can I go outside?" : `Going outside, ${fmtTime(p.time)}`}</h3>
          <ul>
            {ACTIVITIES.map((a) => {
              const s = sev <= a.ok ? STATUS.ok : sev <= a.caution ? STATUS.caution : STATUS.skip;
              return (
                <li key={a.label}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
                       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={a.icon} /></svg>
                  <span>{a.label}</span>
                  <b key={s.word} style={{ color: s.color }}>{s.word}</b>
                </li>
              );
            })}
          </ul>
          {best && <p className="note">
            {best.pm2_5 >= city.now.pm2_5
              ? "We don't expect the air to get cleaner than it was at the last check, so there's no reason to wait."
              : `The cleanest air still ahead is ${horizonLabel(best.left).toLowerCase()} (${fmtTime(best.time)}, about ${best.pm2_5} µg/m³), a good window for that run or errand.`}
          </p>}
        </div>

        <Timeline city={city} points={points} sel={sel} onSel={(i) => setPicked({ id: city.id, i })} />

        <div className="scale">
          <div className="bands" aria-hidden="true">
            {BANDS.map((b, i) => (
              <span key={b} className={i === sev ? "on" : ""} style={{ "--c": catMeta(b).bg }}>
                <i /><em>{STOPS[i]}</em><b>{catMeta(b).word}</b>
              </span>
            ))}
            <i className="mark" style={{ left: `${scorePct(p.aqi)}%` }} />
          </div>
          <p className="note">
            <b>What's this score?</b> It's the US air-quality index. It tracks the tiny
            smoke and dust particles (PM2.5) that get deep into your lungs.{" "}
            <b>Up to 50 is clean air</b>; the further right, the worse it gets.
          </p>
        </div>

        <div className="why">
          <p className="note">
            Each drifting speck is {SPECK_UG} µg/m³ of fine dust, moving at the wind speed from the last
            check. The real wind direction isn't shown.
          </p>
          <details>
            <summary>Wait, why does it look cleaner than it feels outside?</summary>
            <p>
              Three honest reasons. <b>Weather:</b>{" "}
              {(wx.precipitation ?? 0) > 0
                ? "it was raining there at the last check, and rain physically washes smoke and dust out of the sky, but "
                : (wx.wind_speed_10m ?? 0) >= 15
                ? "it was windy there at the last check, and wind blows pollution away before it builds up, but "
                : "in the rainy season, monsoon rain and wind regularly scrub the air clean, but "}
              the notorious smog months are the cool, windless ones (December to April).{" "}
              <b>Coverage:</b> our source measures an average over a wide area (about 10 to 40 km),
              so a jeepney-choked road can be much worse than the city's average.{" "}
              <b>What we track:</b> this score follows fine particles (PM2.5). A lot of
              what makes traffic air <i>feel</i> awful (fumes, gases, smell) is other
              pollutants, which you can see in the next section.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}

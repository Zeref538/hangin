import { catMeta } from "./aqi.js";

/* ---------- what's in the air (pollutant breakdown vs WHO guideline) ---------- */
const POLLUTANTS = [
  { key: "pm2_5", name: "PM2.5", plain: "fine smoke and dust", who: 15 },
  { key: "pm10", name: "PM10", plain: "coarse dust", who: 45 },
  { key: "nitrogen_dioxide", name: "NO₂", plain: "traffic gas", who: 25 },
  { key: "ozone", name: "O₃", plain: "sunlight smog", who: 100 },
  { key: "sulphur_dioxide", name: "SO₂", plain: "industrial fumes", who: 40 },
  { key: "carbon_monoxide", name: "CO", plain: "exhaust gas", who: 4000 },
];
const RAIL = 2.5; // the bar's right end is 2.5 times the guideline, so the guideline sits at 40%

export function Pollutants({ city }) {
  const values = { pm2_5: city.now.pm2_5, ...(city.pollutants ?? {}) };
  return (
    <section className="sec split">
      <div>
        <h2>What was in {city.name}'s air</h2>
        <p>
          Each bar compares one pollutant at the last check to the <b>World Health Organization's
          daily safe guideline</b>. Left of the marker is within the guideline.
        </p>
      </div>
      <ul className="pols">
        {POLLUTANTS.filter((p) => values[p.key] != null).map((p) => {
          const ratio = values[p.key] / p.who;
          const color = ratio <= 1 ? "good" : ratio <= 2 ? "moderate" : "usg";
          return (
            <li key={p.key}>
              <b>{p.name}</b><span>{p.plain}</span>
              <em style={{ color: `var(--cat-${color})` }}>{Math.round(ratio * 100)}% of the guideline</em>
              <div className="rail">
                <i style={{ transform: `scaleX(${Math.min(ratio / RAIL, 1)})`, background: `var(--cat-${color})` }} />
              </div>
              <small>{values[p.key]} µg/m³, guideline {p.who.toLocaleString()}</small>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- ranking: every city, cleanest to haziest ---------- */
export function CityRanking({ cities, activeId, onPick }) {
  const rows = [...cities].sort((a, b) => a.now.pm2_5 - b.now.pm2_5);
  const max = Math.max(9, rows.at(-1).now.pm2_5);
  return (
    <section className="sec band" id="cities">
      <h2>All {cities.length} cities, cleanest to haziest</h2>
      <p>
        PM2.5 in µg/m³ at the last check. The small tick on each line is the clean-air limit, 9 µg/m³.
        Pick a city to see its next 24 hours.
      </p>
      <ol className="rank" style={{ "--limit": `${(9 / max) * 100}%` }}>
        {rows.map((c) => {
          const meta = catMeta(c.now.category);
          return (
            <li key={c.id}>
              <button aria-current={c.id === activeId || undefined} onClick={() => onPick(c.id)}>
                <span>{c.name}</span>
                <b><span className="vh">{meta.word}, </span>{c.now.pm2_5}</b>
                <i style={{ "--w": c.now.pm2_5 / max, background: meta.ink }} />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

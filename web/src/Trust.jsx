import { useState } from "react";
import { fmtTime } from "./aqi.js";

export function Learned({ backtest, model }) {
  const signals = backtest.features?.length ?? 33;
  return (
    <section className="sec split band">
      <div>
        <h2>What it learned from</h2>
        <p>
          The model trained on <b>hour-by-hour history since mid-2022</b> (when Open-Meteo's
          air archive begins) for Manila, Quezon City, Cebu, Davao and Baguio, pulled
          from <a href="https://open-meteo.com/">Open-Meteo</a>'s free public archives. The air
          readings come from CAMS, the European Copernicus atmosphere model, not from street-level
          sensors. It's retrained every month (latest data used: {model.trained_through}).
        </p>
        <p>
          For every prediction it weighs the pollution in the air right then (PM2.5, PM10, ozone, and
          other gases), the weather (wind direction and speed, rain, humidity, temperature, air
          pressure, and how well the atmosphere can flush pollution away), the rhythm of the clock and
          calendar (rush hours, weekends, seasons, even New Year fireworks), and how the air has been
          trending over the past two days in that specific city.
        </p>
      </div>
      <dl className="facts">
        <div><dt>{model.n_rows?.toLocaleString() ?? "n/a"}</dt><dd>hourly air snapshots, {model.data_start?.slice(0, 4)} to now</dd></div>
        <div><dt>{signals}</dt><dd>signals behind every prediction</dd></div>
        <div><dt>5</dt><dd>metros learned together, so patterns in one help the others</dd></div>
        <div><dt>4</dt><dd>horizons (1, 6, 12 and 24 hours), each with its own model plus a likely-range pair</dd></div>
      </dl>
    </section>
  );
}

// slope of the EPA "Good" band (0-9 ug/m3 -> 0-50 points, 2024 table)
const toPoints = (ug) => Math.round(ug * (50 / 9));

function LiveScore({ live }) {
  const rows = live?.horizons ?? [];
  if (!rows.length) return (
    <p className="note">
      <b>Live scorecard:</b> every forecast is logged, then graded once
      that hour actually arrives. Scores appear here as they come in.
    </p>
  );
  return (
    <>
      <h3>Live scorecard: forecasts graded after the fact</h3>
      <div className="scroll" tabIndex={0}><table>
        <thead>
          <tr><th>Ahead</th><th>Our miss</th>
              <th>"Stays the same" miss</th><th>Inside our band</th><th>Graded</th></tr>
        </thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.horizon_h}>
              <td>+{h.horizon_h}h</td>
              <td>{h.model_mae.toFixed(2)}</td>
              <td>{h.naive_mae.toFixed(2)}</td>
              <td>{h.band_coverage_pct}%</td>
              <td>{h.n}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <p className="note">
        Average miss in µg/m³ (lower is better) since {fmtTime(live.since)}, 5 main
        cities. Small counts early on are noisy, so give it a few weeks. We don't show
        a column for Open-Meteo's own forecast: the "real" values here come from the
        same CAMS model behind that forecast, so it would be graded against itself.
      </p>
    </>
  );
}

export function Trust({ data }) {
  const [expert, setExpert] = useState(false);
  const wf = data.walkforward;
  const band = Object.fromEntries(data.intervals.horizons.map((h) => [h.horizon_h, h]));
  const h1 = wf.horizons.find((h) => h.horizon_h === 1);
  const h12 = wf.horizons.find((h) => h.horizon_h === 12);
  const covs = data.intervals.horizons.map((h) => h.coverage_pct);
  // where the live record breaks the promise the hidden year made
  const loose = (data.live?.horizons ?? []).filter((h) => h.n >= 100 && h.band_coverage_pct < 70);
  const [from, to] = wf.test_period.split("..");
  return (
    <section className="sec trust" id="trust">
      <div className="sechead">
        <h2>Can you trust these predictions?</h2>
        <span className={`mode ${expert ? "second" : ""}`} role="tablist" aria-label="Explanation level">
          <button role="tab" aria-selected={!expert} onClick={() => setExpert(false)}>
            Simple
          </button>
          <button role="tab" aria-selected={expert} onClick={() => setExpert(true)}>
            Expert
          </button>
        </span>
      </div>

      {!expert ? (
        <div className="settle simple" key="simple">
          <p>
            We hid a whole year of air ({from} to {to}, every season) from the model,
            then made it forecast that year and checked its answers. Half a day ahead,
            it was off by about <b>{toPoints(h12.retrained_mae_mean)} points out of 500</b> on
            the air score, and <b>{h12.retrained_lift_pct}% closer</b> than just assuming
            "the air will stay like it is now".
          </p>
          <p>
            The shaded band on the chart is the range we're 80% sure about. On that
            hidden year, reality landed inside it <b>{Math.min(...covs)} to {Math.max(...covs)}%</b> of
            the time.{" "}
            {loose.length === 0 ? "Live forecasts are keeping that promise so far."
              : <>Live forecasts are less tidy: {loose.map((h) => <span key={h.horizon_h}>the {h.horizon_h}-hour range has held
                only <b>{h.band_coverage_pct}%</b> of the time ({h.n} graded), so read it as too narrow. </span>)}</>}
          </p>
          <p>
            We retrain every month. We learned the hard way: a model trained once on
            2022 to 2024 had lost almost all of its 1-hour edge by 2026 ({h1.shipped_lift_pct}%
            better than the simple guess, vs {h1.retrained_lift_pct}% after retraining).
          </p>
        </div>
      ) : (
        <div className="settle" key="expert">
          <p>
            Walk-forward test: same hyperparameters, trained on all hours before {from},
            tested on the full year after (purged so no target crosses the split),
            3 seeds. "2024 model" = the original model, never retrained.
          </p>
          <div className="scroll" tabIndex={0}><table>
            <thead>
              <tr>
                <th>Horizon</th><th>Retrained MAE (± seeds)</th><th>2024 model MAE</th>
                <th>Persistence MAE</th><th>Lift</th><th>80% band hit</th>
              </tr>
            </thead>
            <tbody>
              {wf.horizons.map((h) => (
                <tr key={h.horizon_h}>
                  <td>+{h.horizon_h}h</td>
                  <td>{h.retrained_mae_mean.toFixed(2)} ± {h.retrained_mae_std.toFixed(3)}</td>
                  <td>{h.shipped_mae.toFixed(2)}</td>
                  <td>{h.naive_mae.toFixed(2)}</td>
                  <td className="lift">+{h.retrained_lift_pct}%</td>
                  <td>{band[h.horizon_h]?.coverage_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="note">
            Band = 10th/90th-percentile HistGradientBoosting models, widened by a
            conformal margin fitted on the 90 days before the test year. Live model
            trained through {data.model.trained_through}; retrained monthly, shipped
            only if it beats the current model on the latest 30 days. Metrics are
            for the 5 training metros; the other cities use the same pooled model
            without city-specific verification.
          </p>
        </div>
      )}
      <LiveScore live={data.live} />
    </section>
  );
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addHours, agoLabel, fmtTime, pmToAqi, scorePct, timeline, upcoming } from "./aqi.js";

const city = { now: { time: "2026-12-24T11:00" }, forecast: [1, 6, 12, 24].map((horizon_h) => ({ horizon_h })) };
const at = (iso) => Date.parse(`${iso}+08:00`);
const left = (iso) => upcoming(city, at(iso)).map((f) => f.left);

test("a fresh reading keeps all four forecasts", () => {
  assert.deepEqual(left("2026-12-24T11:44"), [1, 5, 11, 23]);
});
test("a forecast for a time already past is dropped", () => {
  assert.deepEqual(left("2026-12-24T18:02"), [5, 17]);
  assert.deepEqual(left("2026-12-24T17:00"), [6, 18]); // due exactly now counts as past
  assert.deepEqual(left("2026-12-25T13:00"), []);
});
test("times are Manila time wherever the visitor is", () => {
  assert.match(fmtTime("2026-12-24T11:00"), /24.*11/);
  assert.equal(fmtTime("2026-12-24T03:44:12Z"), fmtTime("2026-12-24T11:00"));
  assert.equal(addHours("2026-12-31T23:00", 6), "2027-01-01T05:00");
});
test("the age of a reading", () => {
  assert.equal(agoLabel(city.now.time, at("2026-12-24T11:44")), "less than an hour ago");
  assert.equal(agoLabel(city.now.time, at("2026-12-24T12:30")), "1 hour ago");
  assert.equal(agoLabel(city.now.time, at("2026-12-24T18:02")), "7 hours ago");
});
test("the page and the Python forecast give the same score", () => {
  const { cities } = JSON.parse(readFileSync(new URL("../public/forecasts.json", import.meta.url)));
  for (const c of cities) for (const p of [c.now, ...c.forecast]) {
    assert.ok(Math.abs(pmToAqi(p.pm2_5).aqi - p.aqi) <= 1, `${c.name} ${p.pm2_5}`); // PM2.5 is rounded in the file
  }
  // bands today's clean air never reaches, worked out by hand from ml/common.py
  assert.deepEqual(pmToAqi(35.5), { aqi: 101, category: "Unhealthy for Sensitive Groups" });
  assert.deepEqual(pmToAqi(125.4), { aqi: 200, category: "Unhealthy" });
  assert.deepEqual(pmToAqi(900), { aqi: 500, category: "Hazardous" });
});
test("the timeline is measured hours, then predictions, in order", () => {
  const { cities } = JSON.parse(readFileSync(new URL("../public/forecasts.json", import.meta.url)));
  const pts = timeline(cities[0]);
  const last = pts.findLastIndex((p) => p.kind === "measured");
  assert.equal(pts[last].aqi, cities[0].now.aqi); // the published score, not a recomputed one
  assert.equal(pts[last].h, 0);
  assert.deepEqual(pts.slice(last + 1).map((p) => p.h), [1, 6, 12, 24]);
  assert.ok(pts.every((p, i) => !i || p.h > pts[i - 1].h));
});
test("the score marker lands in its own band", () => {
  assert.equal(scorePct(0), 0);
  assert.ok(Math.abs(scorePct(50) - 100 / 6) < 1e-9);
  assert.ok(scorePct(59) > 100 / 6 && scorePct(59) < 200 / 6); // the old bar drew 59 left of the 50 tick
  assert.equal(scorePct(500), 100);
  assert.equal(scorePct(900), 100);
});

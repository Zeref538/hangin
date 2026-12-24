import { test } from "node:test";
import assert from "node:assert/strict";
import { addHours, agoLabel, fmtTime, upcoming } from "./aqi.js";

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

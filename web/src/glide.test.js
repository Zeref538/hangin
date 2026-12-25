import { test } from "node:test";
import assert from "node:assert/strict";
import { along, mix } from "./glide.js";

test("mix starts at the old values and lands exactly on the new ones", () => {
  assert.deepEqual(mix([1, 10], [3, 0.1], 0), [1, 10]);
  assert.deepEqual(mix([1, 10], [3, 0.1], 1.2), [3, 0.1]);
  const [m] = mix([0], [10], 0.5);
  assert.ok(m > 5 && m < 10);
});

test("along follows the line and holds at both ends", () => {
  const pts = [[0, 4], [10, 8], [20, 0]];
  assert.equal(along(pts, 5), 6);
  assert.equal(along(pts, 10), 8);
  assert.equal(along(pts, 15), 4);
  assert.equal(along(pts, -3), 4);
  assert.equal(along(pts, 99), 0);
});

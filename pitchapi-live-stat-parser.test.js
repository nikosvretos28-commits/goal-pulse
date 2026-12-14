"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parsePitchLiveStat } = require("./pitchapi-live-stat-parser");

test("PitchAPI parser preserves explicit zero and decimal formats", () => {
  for (const raw of [0, "0", "0%", "12,5", "45%"]) {
    assert.notEqual(parsePitchLiveStat(raw), null, String(raw));
  }
  assert.equal(parsePitchLiveStat(0), 0);
  assert.equal(parsePitchLiveStat("0"), 0);
  assert.equal(parsePitchLiveStat("0%"), 0);
  assert.equal(parsePitchLiveStat("12,5"), 12.5);
  assert.equal(parsePitchLiveStat("45%"), 45);
});

test("PitchAPI parser rejects absent, malformed, non-finite, negative and structured values", () => {
  for (const raw of [null, undefined, "", " ", "N/A", "-", "abc", "3abc", NaN, Infinity, -Infinity, -1, {}, []]) {
    assert.equal(parsePitchLiveStat(raw), null, String(raw));
  }
});

test("PitchAPI possession rejects values outside the percentage range", () => {
  assert.equal(parsePitchLiveStat("100%", { max: 100 }), 100);
  assert.equal(parsePitchLiveStat("100.1%", { max: 100 }), null);
  assert.equal(parsePitchLiveStat("-1%", { max: 100 }), null);
});

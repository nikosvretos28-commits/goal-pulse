"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeLiveMinute, getLiveMinuteNumber } = require("./live-minute");

test("normalizes regular provider clocks", () => {
  assert.equal(normalizeLiveMinute("67:32"), "67′");
  assert.equal(normalizeLiveMinute("68'"), "68′");
  assert.equal(normalizeLiveMinute("68"), "68′");
});

test("preserves stoppage-time base minute and added time", () => {
  assert.equal(normalizeLiveMinute("45+2'"), "45+2′");
  assert.equal(normalizeLiveMinute("90 + 5′"), "90+5′");
  assert.equal(normalizeLiveMinute("45+"), "45+′");
  assert.equal(normalizeLiveMinute("90+"), "90+′");
});

test("uses the first explicit clock when earlier status fields are labels", () => {
  assert.equal(normalizeLiveMinute("2nd Half", "73'"), "73′");
  assert.equal(normalizeLiveMinute("HT", "45+1'"), "45+1′");
});

test("does not invent a minute from status labels", () => {
  assert.equal(normalizeLiveMinute("HT", "2nd Half", "LIVE"), null);
});

test("converts provider clocks into usable match-minute numbers", () => {
  assert.equal(getLiveMinuteNumber("67:32"), 67);
  assert.equal(getLiveMinuteNumber("45:00"), 45);
  assert.equal(getLiveMinuteNumber("90+3"), 93);
  assert.equal(getLiveMinuteNumber("45+2′"), 47);
  assert.ok(Number.isNaN(getLiveMinuteNumber("HT")));
  assert.ok(Number.isNaN(getLiveMinuteNumber(null)));
});

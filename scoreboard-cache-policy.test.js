"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  LIVE_SCOREBOARD_CACHE_TTL_MS,
  HISTORICAL_SCOREBOARD_CACHE_TTL_MS,
  getAthensDateKey,
  getScoreboardCacheTtl
} = require("./scoreboard-cache-policy");

test("past Athens dates receive the historical cache TTL", () => {
  const now = Date.UTC(2026, 11, 4, 12, 0, 0);
  assert.equal(getScoreboardCacheTtl("20261202", now), HISTORICAL_SCOREBOARD_CACHE_TTL_MS);
});

test("today and future dates retain the live cache TTL", () => {
  const now = Date.UTC(2026, 11, 4, 12, 0, 0);
  assert.equal(getScoreboardCacheTtl("20261203", now), LIVE_SCOREBOARD_CACHE_TTL_MS);
  assert.equal(getScoreboardCacheTtl("20261204", now), LIVE_SCOREBOARD_CACHE_TTL_MS);
  assert.equal(getScoreboardCacheTtl("20261205", now), LIVE_SCOREBOARD_CACHE_TTL_MS);
});

test("Athens calendar date is used across the UTC midnight boundary", () => {
  const now = Date.UTC(2026, 11, 3, 23, 30, 0);
  assert.equal(getAthensDateKey(now), "20261204");
  assert.equal(getScoreboardCacheTtl("20261204", now), LIVE_SCOREBOARD_CACHE_TTL_MS);
});

test("invalid date keys safely retain the live cache TTL", () => {
  assert.equal(getScoreboardCacheTtl("2026-12-03", Date.UTC(2026, 11, 4)), LIVE_SCOREBOARD_CACHE_TTL_MS);
});

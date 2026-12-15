"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { pickSettlementLookup } = require("./settlement-lookup-planner");

const needs = Array.from({ length: 30 }, (_, i) => ({ date: "2026-12-01", teamSlugs: ["home-" + i, "away-" + i] }));
const today = "2026-12-14";

function run(scans, list = needs, attempts = new Map()) {
  const picked = [];
  for (let scan = 1; scan <= scans; scan++) {
    const key = pickSettlementLookup({ needs: list, today, attempts });
    attempts.set(key, scan * 60_000);
    picked.push(key);
  }
  return picked;
}

test("every team and adjacent date of a 30-alert backlog is checked once before any repeat", () => {
  assert.equal(new Set(run(180)).size, 180);
});

test("the signal date is tried for both teams of every alert before adjacent dates", () => {
  assert.ok(run(60).every(key => key.startsWith("2026-12-01|")));
});

test("after a full sweep the key checked longest ago is retried", () => {
  const picked = run(181);
  assert.equal(picked[180], picked[0]);
});

test("a newly pending alert is checked on the next scan", () => {
  const attempts = new Map();
  run(100, needs, attempts);
  const added = [{ date: "2026-12-13", teamSlugs: ["new-home", "new-away"] }, ...needs];
  assert.equal(pickSettlementLookup({ needs: added, today, attempts }), "2026-12-13|new-home");
});

test("future dates and keys that are still cached are not requested", () => {
  const list = [{ date: today, teamSlugs: ["a", "b"] }];
  const attempts = new Map();
  const isCached = key => key === today + "|a";
  assert.equal(pickSettlementLookup({ needs: list, today, attempts, isCached }), today + "|b");
  assert.ok(run(6, list).every(key => key.slice(0, 10) <= today));
});

test("nothing pending means no request, and stale attempts are dropped", () => {
  const attempts = new Map([["2026-11-01|gone", 1]]);
  assert.equal(pickSettlementLookup({ needs: [], today, attempts }), null);
  assert.equal(attempts.size, 0);
});

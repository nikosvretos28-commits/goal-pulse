"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ALLOWED_MARKETS, filterHistoryAsOf, evaluateAllowedMarkets, selectPrimaryMarket } = require("../pregame-domain");

test("Pregame market allowlist is closed to the four approved markets", () => {
  assert.deepEqual(ALLOWED_MARKETS, ["full_time_over_1_5", "full_time_over_2_5", "first_half_over_0_5", "both_teams_to_score"]);
});

test("history is strictly pre-kickoff and requires verified finished scores", () => {
  const rows = [
    { state: "post", date: "2026-12-14T12:00:00Z", home: { score: 1 }, away: { score: 0 } },
    { state: "post", date: "2026-12-15T12:00:00Z", home: { score: 1 }, away: { score: 1 } },
    { state: "post", date: "2026-12-14T13:00:00Z", home: { score: null }, away: { score: 0 } },
    { state: "in", date: "2026-12-14T14:00:00Z", home: { score: 0 }, away: { score: 0 } }
  ];
  assert.equal(filterHistoryAsOf(rows, "2026-12-15T12:00:00Z").length, 1);
});

test("first-half market stays unavailable without verified first-half-specific evidence", () => {
  const rows = evaluateAllowedMarkets({ fullTimeProbabilities: { over15: 0.9, over25: 0.7, btts: 0.65 } });
  const firstHalf = rows.find((row) => row.marketId === "first_half_over_0_5");
  assert.equal(firstHalf.modelProbability, null);
  assert.equal(firstHalf.evidenceStatus, "missing");
});

test("BTTS requires independent two-sided evidence", () => {
  const rows = evaluateAllowedMarkets({ fullTimeProbabilities: { btts: 0.8 } });
  const btts = rows.find((row) => row.marketId === "both_teams_to_score");
  assert.equal(btts.evidenceStatus, "insufficient_market_evidence");
  assert.equal(btts.modelProbability, 0.8);
});

test("no numeric qualification policy means no picks are emitted", () => {
  const rows = evaluateAllowedMarkets({ fullTimeProbabilities: { over15: 0.95, over25: 0.8, btts: 0.7 }, bttsEvidence: { bothSidesSupported: true } });
  const decision = selectPrimaryMarket(rows);
  assert.equal(decision.status, "no_pick");
  assert.equal(decision.reason, "qualification_policy_not_approved");
});

test("caller cannot introduce disallowed markets into selector output", () => {
  const decision = selectPrimaryMarket([{ marketId: "home_win", evidenceStatus: "usable", modelProbability: 0.99 }], { qualifies: () => true });
  assert.equal(decision.status, "no_pick");
  assert.deepEqual(decision.evaluatedMarkets, []);
});

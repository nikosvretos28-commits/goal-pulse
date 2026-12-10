"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildSettledAlertPayloadPatch } = require("./settlement-history-sync");

const evidence = {
  provider: "sofascore", fixtureId: "fixture-123", date: "2026-12-08",
  league: "UEFA Champions League", sourceUrl: "https://www.sofascore.com/football/match/example/fixture-123",
  homeHtScore: 2, awayHtScore: 1
};

test("builds a legacy AI history patch from verified ledger evaluation", () => {
  const patch = buildSettledAlertPayloadPatch(evidence, {
    outcome: "won", evaluationPeriod: "first_half", evaluationScore: "2-1", finalScore: "4-2"
  }, "2026-12-10T03:00:00.000Z");
  assert.equal(patch.betOutcome, "won");
  assert.equal(patch.betFinalScore, "4-2");
  assert.equal(patch.betHalfTimeScore, "2-1");
  assert.equal(patch.betScoreScope, "first_half");
  assert.equal(patch.evaluationRule, "universal_settlement_ledger_verified");
  assert.equal(patch.betSettlementAudit.provider, "sofascore");
});

test("rejects non-terminal outcomes and missing half-time evidence", () => {
  assert.throws(() => buildSettledAlertPayloadPatch(evidence, {
    outcome: "pending", evaluationPeriod: "first_half", finalScore: "4-2"
  }), /terminal/);
  assert.throws(() => buildSettledAlertPayloadPatch({...evidence, homeHtScore: null}, {
    outcome: "lost", evaluationPeriod: "second_half", finalScore: "4-2"
  }), /half-time/);
});

test("rejects unsupported period and incomplete source evidence", () => {
  assert.throws(() => buildSettledAlertPayloadPatch(evidence, {
    outcome: "won", evaluationPeriod: "full_time", finalScore: "4-2"
  }), /period/);
  assert.throws(() => buildSettledAlertPayloadPatch({...evidence, sourceUrl: ""}, {
    outcome: "won", evaluationPeriod: "first_half", finalScore: "4-2"
  }), /incomplete/);
});

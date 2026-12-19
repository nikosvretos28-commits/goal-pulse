"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { getMarketPolicy } = require("../pregames-260-registry");
const { scanPregames260Candidate } = require("../pregames-260-scanner");
const { evaluateFamily } = require("../pregames-260-evaluators");

const input = {
  decisionId: "decision-undefined-gates",
  fixtureId: "fixture-undefined-gates",
  marketFamily: "DRAW_1X2",
  fields: {},
  provenance: {},
  leagueProfile: {}
};
const configured = {
  minEV: 0.01,
  minConfidence: 0.6,
  uncertaintyPenaltyFunction: () => 0,
  minSampleSize: 100
};

test("scanner returns SKIPPED and performs zero writes for every undefined gate", async () => {
  const cases = [
    ["minEV", null],
    ["minConfidence", undefined],
    ["uncertaintyPenaltyFunction", null],
    ["minSampleSize", null]
  ];
  for (const [gateName, missingValue] of cases) {
    const policy = { ...getMarketPolicy("DRAW_1X2"), ...configured, [gateName]: missingValue };
    let writes = 0;
    const result = await scanPregames260Candidate({
      input,
      policy,
      record: async () => { writes++; }
    });
    assert.equal(result.status, "SKIPPED", gateName);
    assert.equal(result.skipped, true, gateName);
    assert.equal(result.reason, "GATE_UNDEFINED:" + gateName, gateName);
    assert.equal(result.pgWrites, 0, gateName);
    assert.equal(writes, 0, gateName);
  }
});

test("scanner reports all four undefined gates and never calls the ledger writer", async () => {
  let writes = 0;
  const result = await scanPregames260Candidate({
    input,
    policy: getMarketPolicy("DRAW_1X2"),
    record: async () => { writes++; }
  });
  assert.equal(result.status, "SKIPPED");
  assert.deepEqual(result.reasons, [
    "GATE_UNDEFINED:minEV",
    "GATE_UNDEFINED:minConfidence",
    "GATE_UNDEFINED:uncertaintyPenaltyFunction",
    "GATE_UNDEFINED:minSampleSize"
  ]);
  assert.equal(result.pgWrites, 0);
  assert.equal(writes, 0);
});

test("evaluator itself fails closed instead of silently passing undefined gates", () => {
  const result = evaluateFamily({
    marketFamily: "DRAW_1X2",
    fields: { odds: { value: 3.1 }, drawProbability: { value: 0.32 } },
    selection: "draw"
  });
  assert.equal(result.skipped, true);
  assert.deepEqual(result.reasons, [
    "GATE_UNDEFINED:minEV",
    "GATE_UNDEFINED:minConfidence",
    "GATE_UNDEFINED:uncertaintyPenaltyFunction",
    "GATE_UNDEFINED:minSampleSize"
  ]);
});

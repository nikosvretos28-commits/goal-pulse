"use strict";

const { gateDecision } = require("./pregames-260-gatekeeper");
const { evaluateFamily } = require("./pregames-260-evaluators");

async function scanPregames260Candidate({
  input, policy, nowMs = Date.now(), record
} = {}) {
  if (typeof record !== "function") throw new TypeError("record callback is required");

  const gate = gateDecision(input, policy, nowMs);
  if (gate.skipped) {
    return {
      status: "SKIPPED",
      skipped: true,
      reason: gate.reason,
      reasons: gate.reasons,
      publicAlertCreated: false,
      pgWrites: 0
    };
  }

  const evaluation = evaluateFamily({
    ...input,
    minEV: policy.minEV,
    minConfidence: policy.minConfidence,
    minSampleSize: policy.minSampleSize,
    uncertaintyPenaltyFunction: policy.uncertaintyPenaltyFunction
  });

  if (evaluation.skipped) {
    return {
      status: "SKIPPED",
      skipped: true,
      reason: evaluation.reasons[0],
      reasons: evaluation.reasons,
      publicAlertCreated: false,
      pgWrites: 0
    };
  }

  const row = await record({
    input,
    gate,
    evaluation,
    thresholdVersion: policy.version,
    leagueProfileVersion: input.leagueProfile?.version || null
  });

  return {
    status: gate.accepted && evaluation.accepted ? "RECORDED" : "REJECTED",
    skipped: false,
    publicAlertCreated: false,
    pgWrites: 0,
    gate,
    evaluation,
    row
  };
}

module.exports = { scanPregames260Candidate };

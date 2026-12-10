"use strict";

const TERMINAL_OUTCOMES = new Set(["won", "lost", "push", "void"]);

function buildSettledAlertPayloadPatch(evidence = {}, evaluation = {}, settledAt = new Date().toISOString()) {
  const outcome = String(evaluation.outcome || "").trim().toLowerCase();
  if (!TERMINAL_OUTCOMES.has(outcome)) throw new Error("A terminal goal-market outcome is required");
  const period = String(evaluation.evaluationPeriod || "").trim();
  if (!["first_half", "second_half"].includes(period)) throw new Error("A supported settlement period is required");
  const finalScore = String(evaluation.finalScore || "").trim();
  if (!/^\d{1,2}-\d{1,2}$/.test(finalScore)) throw new Error("A verified final score is required");
  const halfTimeScore = Number.isInteger(evidence.homeHtScore) && Number.isInteger(evidence.awayHtScore)
    ? evidence.homeHtScore + "-" + evidence.awayHtScore : null;
  if (!halfTimeScore) throw new Error("A verified half-time score is required");
  const provider = String(evidence.provider || "").trim();
  const fixtureId = String(evidence.fixtureId || "").trim();
  const fixtureDate = String(evidence.date || "").trim();
  const sourceUrl = String(evidence.sourceUrl || "").trim();
  if (!provider || !fixtureId || !/^\d{4}-\d{2}-\d{2}$/.test(fixtureDate) || !sourceUrl) {
    throw new Error("Verified fixture evidence is incomplete");
  }
  return {
    betOutcome: outcome,
    betFinalScore: finalScore,
    betScoreScope: period,
    betSettlementProvider: provider,
    betSettlementFixtureId: fixtureId,
    betSettlementFixtureDate: fixtureDate,
    betSettlementLeague: evidence.league || null,
    betScoreSource: sourceUrl,
    betHalfTimeScore: halfTimeScore,
    betSettledAt: settledAt,
    evaluatedAt: settledAt,
    evaluationRule: "universal_settlement_ledger_verified",
    betSettlementAudit: {
      method: "universal_settlement_ledger",
      outcome,
      evaluationPeriod: period,
      evaluationScore: String(evaluation.evaluationScore || ""),
      finalScore,
      provider,
      fixtureId,
      fixtureDate,
      sourceUrl,
      settledAt
    }
  };
}

module.exports = { buildSettledAlertPayloadPatch };

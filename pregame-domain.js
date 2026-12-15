"use strict";

const ALLOWED_MARKETS = Object.freeze([
  "full_time_over_1_5",
  "full_time_over_2_5",
  "first_half_over_0_5",
  "both_teams_to_score"
]);

function filterHistoryAsOf(history, kickoffAt) {
  const cutoff = Date.parse(kickoffAt);
  if (!Number.isFinite(cutoff)) return [];
  return (Array.isArray(history) ? history : []).filter((match) => {
    const date = Date.parse(match?.date || "");
    return Number.isFinite(date) && date < cutoff &&
      match?.state === "post" &&
      match?.home?.score != null && match?.home?.score !== "" &&
      match?.away?.score != null && match?.away?.score !== "" &&
      Number.isFinite(Number(match.home.score)) &&
      Number.isFinite(Number(match.away.score));
  });
}

function evaluateAllowedMarkets({ fullTimeProbabilities = null, firstHalfEvidence = null, bttsEvidence = null } = {}) {
  const p = fullTimeProbabilities || {};
  const markets = [
    { marketId: "full_time_over_1_5", modelProbability: finiteProbability(p.over15), evidenceStatus: finiteProbability(p.over15) == null ? "missing" : "unvalidated_model", missingInputs: [] },
    { marketId: "full_time_over_2_5", modelProbability: finiteProbability(p.over25), evidenceStatus: finiteProbability(p.over25) == null ? "missing" : "unvalidated_model", missingInputs: [] },
    { marketId: "first_half_over_0_5", modelProbability: finiteProbability(firstHalfEvidence?.modelProbability), evidenceStatus: firstHalfEvidence?.verified === true ? "unvalidated_model" : "missing", missingInputs: firstHalfEvidence?.verified === true ? [] : ["verified_first_half_specific_evidence"] },
    { marketId: "both_teams_to_score", modelProbability: finiteProbability(p.btts), evidenceStatus: bttsEvidence?.bothSidesSupported === true && finiteProbability(p.btts) != null ? "unvalidated_model" : "insufficient_market_evidence", missingInputs: bttsEvidence?.bothSidesSupported === true ? [] : ["independent_scoring_and_conceding_support_for_both_teams"] }
  ];
  return markets;
}

function selectPrimaryMarket(evaluations, qualificationPolicy) {
  const rows = Array.isArray(evaluations) ? evaluations : [];
  const allowed = rows.filter((row) => ALLOWED_MARKETS.includes(row?.marketId));
  if (!qualificationPolicy || typeof qualificationPolicy.qualifies !== "function") {
    return { status: "no_pick", reason: "qualification_policy_not_approved", evaluatedMarkets: allowed };
  }
  const eligible = allowed.filter((row) => row.evidenceStatus === "usable" && qualificationPolicy.qualifies(row) === true);
  if (!eligible.length) return { status: "no_pick", reason: "no_market_passed_policy", evaluatedMarkets: allowed };
  eligible.sort((a, b) => Number(b.modelProbability) - Number(a.modelProbability));
  return { status: "selected", primaryMarketId: eligible[0].marketId, evaluatedMarkets: allowed };
}

function finiteProbability(value) {
  const n = Number(value);
  return value == null || !Number.isFinite(n) || n < 0 || n > 1 ? null : n;
}

const api = { ALLOWED_MARKETS, filterHistoryAsOf, evaluateAllowedMarkets, selectPrimaryMarket };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.GoalMatrixPregame = api;

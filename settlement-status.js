"use strict";
const PENDING_STATUSES = new Set(["", "pending", "εκκρεμει", "σε εκκρεμοτητα", "εκκρεμες"]);
const PENDING_OUTCOME_SQL_VALUES = "('', 'pending', 'εκκρεμεί', 'εκκρεμει', 'σε εκκρεμότητα', 'σε εκκρεμοτητα', 'εκκρεμές', 'εκκρεμες')";
function normalizeSettlementStatus(value) {
  return String(value ?? "").trim().toLowerCase().normalize("NFD").replace(/\\p{M}/gu, "");
}
function isPendingSettlementStatus(value) {
  return PENDING_STATUSES.has(normalizeSettlementStatus(value));
}
function isPendingAlertSettlement(payload = {}) {
  return isPendingSettlementStatus(payload.betOutcome) || isPendingSettlementStatus(payload.outcome);
}
module.exports = { PENDING_STATUSES, PENDING_OUTCOME_SQL_VALUES, normalizeSettlementStatus, isPendingSettlementStatus, isPendingAlertSettlement };

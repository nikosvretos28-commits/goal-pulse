"use strict";
const PENDING_STATUSES = new Set(["", "pending", "εκκρεμει", "σε εκκρεμοτητα", "εκκρεμες"]);
const TERMINAL_STATUSES = new Set(["won", "lost", "push", "void", "confirmed", "not_confirmed"]);
const PENDING_OUTCOME_SQL_VALUES = "('', 'pending', 'εκκρεμεί', 'εκκρεμει', 'σε εκκρεμότητα', 'σε εκκρεμοτητα', 'εκκρεμές', 'εκκρεμες')";
function normalizeSettlementStatus(value) {
  return String(value ?? "").trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}
function isPendingSettlementStatus(value) {
  return PENDING_STATUSES.has(normalizeSettlementStatus(value));
}
function isTerminalSettlementStatus(value) {
  const normalized = normalizeSettlementStatus(value);
  return TERMINAL_STATUSES.has(normalized) ||
    /επιβεβαιωθηκε|δεν επιβεβαιωθηκε|κερδισμενο|χαμενο|επιστροφη|cancelled|canceled/.test(normalized);
}
function isPendingAlertSettlement(payload = {}) {
  const values = [payload.betOutcome, payload.outcomeStatus, payload.settlementStatus, payload.outcome, payload.status]
    .filter(value => value != null && String(value).trim() !== "");
  if (!values.length) return true;
  return values.some(value => isPendingSettlementStatus(value) || !isTerminalSettlementStatus(value));
}
module.exports = {
  PENDING_STATUSES, TERMINAL_STATUSES, PENDING_OUTCOME_SQL_VALUES,
  normalizeSettlementStatus, isPendingSettlementStatus, isTerminalSettlementStatus,
  isPendingAlertSettlement
};

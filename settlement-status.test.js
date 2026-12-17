"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isPendingSettlementStatus, isTerminalSettlementStatus, isPendingAlertSettlement,
  PENDING_OUTCOME_SQL_VALUES
} = require("./settlement-status");
test("normalizes accented and unaccented Greek pending statuses", () => {
  for (const value of ["", null, "pending", "εκκρεμεί", "εκκρεμει", "σε εκκρεμότητα", "σε εκκρεμοτητα", "εκκρεμές", "εκκρεμες"]) assert.equal(isPendingSettlementStatus(value), true, String(value));
  for (const value of ["won", "lost", "push", "void", "επιβεβαιώθηκε", "δεν επιβεβαιώθηκε"]) assert.equal(isPendingSettlementStatus(value), false, String(value));
});
test("recognizes terminal English and Greek labels", () => {
  for (const value of ["won", "lost", "push", "void", "Επιβεβαιώθηκε · μπήκε γκολ", "Δεν επιβεβαιώθηκε"]) assert.equal(isTerminalSettlementStatus(value), true, String(value));
});
test("an alert is pending if any persisted outcome field is pending", () => {
  assert.equal(isPendingAlertSettlement({ betOutcome: "won", outcome: "εκκρεμεί" }), true);
  assert.equal(isPendingAlertSettlement({ betOutcome: "εκκρεμει", outcome: "won" }), true);
  assert.equal(isPendingAlertSettlement({ betOutcome: "won" }), false);
  assert.equal(isPendingAlertSettlement({ betOutcome: "won", outcome: "Επιβεβαιώθηκε" }), false);
  assert.equal(isPendingAlertSettlement({ outcomeStatus: "lost" }), false);
  assert.equal(isPendingAlertSettlement({ betOutcome: "", settlementStatus: "lost" }), false);
  assert.equal(isPendingAlertSettlement({ settlementStatus: "pending" }), true);
  assert.equal(isPendingAlertSettlement({}), true);
});
test("SQL vocabulary includes accented and unaccented Greek spellings", () => {
  for (const value of ["pending", "εκκρεμεί", "εκκρεμει", "σε εκκρεμότητα", "σε εκκρεμοτητα", "εκκρεμές", "εκκρεμες"]) assert.ok(PENDING_OUTCOME_SQL_VALUES.includes(value));
});

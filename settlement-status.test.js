"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { isPendingSettlementStatus, isPendingAlertSettlement, PENDING_OUTCOME_SQL_VALUES } = require("./settlement-status");
test("normalizes accented and unaccented Greek pending statuses", () => {
  for (const value of ["", null, "pending", "εκκρεμεί", "εκκρεμει", "σε εκκρεμότητα", "σε εκκρεμοτητα", "εκκρεμές", "εκκρεμες"]) assert.equal(isPendingSettlementStatus(value), true, String(value));
  for (const value of ["won", "lost", "push", "void", "επιβεβαιώθηκε", "δεν επιβεβαιώθηκε"]) assert.equal(isPendingSettlementStatus(value), false, String(value));
});
test("an alert is pending when either persisted outcome field is pending", () => {
  assert.equal(isPendingAlertSettlement({ betOutcome: "won", outcome: "εκκρεμεί" }), true);
  assert.equal(isPendingAlertSettlement({ betOutcome: "εκκρεμει", outcome: "won" }), true);
  assert.equal(isPendingAlertSettlement({ betOutcome: "won", outcome: "Επιβεβαιώθηκε" }), false);
});
test("SQL vocabulary includes accented and unaccented Greek spellings", () => {
  for (const value of ["pending", "εκκρεμεί", "εκκρεμει", "σε εκκρεμότητα", "σε εκκρεμοτητα", "εκκρεμές", "εκκρεμες"]) assert.ok(PENDING_OUTCOME_SQL_VALUES.includes(value));
});

"use strict";

const MARKET_FAMILIES = Object.freeze(["DRAW_1X2","DC_AND_BTTS","TOTAL_GOALS","OUTSIDER_ML","CORNERS_OVER"]);
const REJECTION_REASONS = Object.freeze([
 "unsupported_market_family","invalid_odds","odds_below_floor","missing_required_field","stale_required_field",
 "future_field_timestamp","clock_skew","missing_provenance","fallback_model_forbidden","model_not_calibrated",
 "insufficient_sample","league_family_disabled","league_coverage_insufficient","missing_market_probability",
 "invalid_probability","missing_market_odds","thresholds_not_configured","ev_below_threshold","confidence_below_threshold",
 "no_vig_unavailable","budget_cooldown","invalid_market_line","invalid_settlement_scope",
 "duplicate_decision","invalid_overround","invalid_model_version"
]);
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const finite = value => typeof value === "number" && Number.isFinite(value);
function validateFieldStamp(stamp) {
 return isRecord(stamp) && stamp.value !== undefined && stamp.value !== null &&
  Number.isFinite(Date.parse(stamp.updatedAt)) && typeof stamp.source === "string" && stamp.source.trim().length > 0;
}
function validateProvenance(value) {
 return isRecord(value) && ["modelId","modelVersion","sourceType","calibrationStatus","marketCategory","sportProfile"].every(k =>
  typeof value[k] === "string" && value[k].trim().length > 0) &&
  Number.isInteger(value.sampleSize) && value.sampleSize >= 0 &&
  finite(value.windowCoverage) && value.windowCoverage >= 0 && value.windowCoverage <= 1 && typeof value.isFallback === "boolean";
}
function validateDecisionShape(value) {
 return isRecord(value) && MARKET_FAMILIES.includes(value.marketFamily) &&
  typeof value.fixtureId === "string" && value.fixtureId.trim().length > 0 &&
  typeof value.decisionId === "string" && value.decisionId.trim().length > 0;
}
module.exports={MARKET_FAMILIES,REJECTION_REASONS,isRecord,finite,validateFieldStamp,validateProvenance,validateDecisionShape};

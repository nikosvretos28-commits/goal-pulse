"use strict";

const { MARKET_FAMILIES } = require("./pregames-260-contracts");

const VERSION = "pregames-260-v1.0.0";
const ODDS_FLOOR = 2.6;
const LEAGUE_TIERS = Object.freeze(["TIER_1", "TIER_2", "TIER_3", "DISABLED"]);
const FAMILY_REQUIREMENTS = Object.freeze({
  DRAW_1X2: ["odds", "homeWinProbability", "drawProbability", "awayWinProbability", "confidence"],
  DC_AND_BTTS: ["odds", "jointProbability", "confidence"],
  TOTAL_GOALS: ["odds", "goalDistribution", "line", "confidence"],
  OUTSIDER_ML: ["odds", "selectionWinProbability", "teamStrength", "confidence"],
  CORNERS_OVER: ["odds", "cornerDistribution", "line", "confidence"]
});
const DEFAULT_POLICY = Object.freeze({
  version: VERSION, mode: "SHADOW", publicAlertsEnabled: false,
  enabled: true, oddsFloor: ODDS_FLOOR, minEV: null, minConfidence: null,
  uncertaintyPenaltyFunction: null, minSampleSize: null, minWindowCoverage: 0,
  requireCalibratedModel: true, allowFallback: false, maxClockSkewMs: 5000,
  fieldTtlMs: Object.freeze({ odds: 120000, homeWinProbability: 300000,
    drawProbability: 300000, awayWinProbability: 300000, jointProbability: 300000,
    goalDistribution: 300000, selectionWinProbability: 300000, teamStrength: 86400000,
    cornerDistribution: 300000, line: 120000, confidence: 300000 })
});
const MARKET_POLICIES = Object.freeze(Object.fromEntries(MARKET_FAMILIES.map(family => [
  family, Object.freeze({ ...DEFAULT_POLICY, family, requiredFields: FAMILY_REQUIREMENTS[family] })
])));
function getMarketPolicy(family, overrides = {}) {
  const base = MARKET_POLICIES[family];
  if (!base) throw new TypeError("Unsupported PRE-GAMES 2.60+ market family");
  return Object.freeze({ ...base, ...overrides, family });
}
function validateLeagueProfile(profile) {
  if (!profile || typeof profile !== "object" || typeof profile.leagueId !== "string" ||
      !LEAGUE_TIERS.includes(profile.leagueTier) || !profile.coverageByFamily ||
      !Number.isInteger(profile.sampleSize) || profile.sampleSize < 0 ||
      !Number.isFinite(profile.windowCoverage) || profile.windowCoverage < 0 || profile.windowCoverage > 1 ||
      !Number.isFinite(Date.parse(profile.lastUpdatedAt || ""))) return false;
  return MARKET_FAMILIES.every(family => {
    const row = profile.coverageByFamily[family];
    return row && LEAGUE_TIERS.includes(row.tier) && Number.isInteger(row.sampleSize) &&
      row.sampleSize >= 0 && typeof row.status === "string";
  });
}
module.exports = { VERSION, ODDS_FLOOR, LEAGUE_TIERS, FAMILY_REQUIREMENTS,
  DEFAULT_POLICY, MARKET_POLICIES, getMarketPolicy, validateLeagueProfile };

"use strict";

const { MARKET_FAMILIES } = require("./pregames-260-contracts");

const VERSION = "pregames-260-v1.0.0";
const ODDS_FLOOR = 2.6;
const LEAGUE_TIERS = Object.freeze(["TIER_1", "TIER_2", "TIER_3", "DISABLED"]);
const DEFAULT_POLICY = Object.freeze({
  version: VERSION,
  mode: "SHADOW",
  publicAlertsEnabled: false,
  oddsFloor: ODDS_FLOOR,
  minEV: null,
  minConfidence: null,
  minSampleSize: null,
  minWindowCoverage: null,
  requireCalibratedModel: true,
  allowFallback: false
});

const MARKET_POLICIES = Object.freeze(Object.fromEntries(MARKET_FAMILIES.map(family => [
  family, Object.freeze({ family, enabled: false, ...DEFAULT_POLICY })
])));

function getMarketPolicy(family, overrides = {}) {
  const base = MARKET_POLICIES[family];
  if (!base) throw new TypeError("Unsupported PRE-GAMES 2.60+ market family");
  return Object.freeze({ ...base, ...overrides, family });
}
function validateLeagueProfile(profile) {
  if (!profile || typeof profile !== "object" || !profile.leagueId) return false;
  if (!LEAGUE_TIERS.includes(profile.leagueTier)) return false;
  if (!profile.coverageByFamily || typeof profile.coverageByFamily !== "object") return false;
  return MARKET_FAMILIES.every(family => {
    const row = profile.coverageByFamily[family];
    return row && LEAGUE_TIERS.includes(row.tier) &&
      Number.isInteger(row.sampleSize) && row.sampleSize >= 0 &&
      typeof row.status === "string";
  });
}
module.exports = { VERSION, ODDS_FLOOR, LEAGUE_TIERS, DEFAULT_POLICY, MARKET_POLICIES, getMarketPolicy, validateLeagueProfile };

"use strict";

const MIN_SAMPLE = 8;
const MIN_SUPPORT = 0.70;
const MAX_HISTORY_AGE_MS = 24 * 60 * 60 * 1000;
const ALLOWED_MARKETS = Object.freeze([
  "full_time_over_1_5",
  "full_time_over_2_5",
  "first_half_over_0_5",
  "both_teams_to_score"
]);

function normalizeTeam(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\b(fc|cf|afc|sc|ac|club|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "").trim();
}

function validScore(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

function filterHistoryAsOf(history, kickoffAt) {
  const cutoff = Date.parse(kickoffAt);
  if (!Number.isFinite(cutoff)) return [];
  const seen = new Set();
  return (Array.isArray(history) ? history : []).filter((match) => {
    const date = Date.parse(match?.date || "");
    const home = validScore(match?.home?.score);
    const away = validScore(match?.away?.score);
    const id = String(match?.id || "");
    if (!id || seen.has(id) || !Number.isFinite(date) || date >= cutoff ||
        match?.state !== "post" || home === null || away === null ||
        !String(match?.home?.name || "").trim() || !String(match?.away?.name || "").trim()) return false;
    seen.add(id);
    return true;
  });
}

function venueStats(history, teamName, venue) {
  const key = normalizeTeam(teamName);
  const rows = history.filter((match) => {
    const participant = venue === "home" ? match.home?.name : match.away?.name;
    return normalizeTeam(participant) === key;
  });
  if (!rows.length) return { sample: 0, over15: null, over25: null, btts: null, scored: null, conceded: null };
  let over15 = 0, over25 = 0, btts = 0, scored = 0, conceded = 0;
  for (const match of rows) {
    const home = validScore(match.home.score), away = validScore(match.away.score);
    const gf = venue === "home" ? home : away;
    const ga = venue === "home" ? away : home;
    if (home + away >= 2) over15++;
    if (home + away >= 3) over25++;
    if (home > 0 && away > 0) btts++;
    if (gf > 0) scored++;
    if (ga > 0) conceded++;
  }
  const rate = count => Number((count / rows.length).toFixed(4));
  return {
    sample: rows.length,
    over15: rate(over15),
    over25: rate(over25),
    btts: rate(btts),
    scored: rate(scored),
    conceded: rate(conceded),
    matchIds: rows.map(match => String(match.id))
  };
}

function evaluateFixture({ home, away, kickoffAt, history = [], historyMeta = {}, now = Date.now() } = {}) {
  const noPick = (reason, extra = {}) => ({ status: "no_pick", reason, primaryMarketId: null, candidates: [], ...extra });
  if (!String(home || "").trim() || !String(away || "").trim() || !Number.isFinite(Date.parse(kickoffAt || ""))) {
    return noPick("invalid_fixture_identity_or_kickoff");
  }
  if (historyMeta.stale === true) return noPick("history_is_stale");
  if (historyMeta.partial === true) return noPick("history_is_partial");
  const fetchedAt = Date.parse(historyMeta.fetchedAt || "");
  if (!Number.isFinite(fetchedAt) || fetchedAt > now || now - fetchedAt > MAX_HISTORY_AGE_MS) {
    return noPick("history_freshness_unverified_or_expired");
  }
  if (!["PitchAPI", "ESPN public scoreboard"].includes(String(historyMeta.source || ""))) {
    return noPick("history_source_unverified");
  }
  const usable = filterHistoryAsOf(history, kickoffAt);
  const homeStats = venueStats(usable, home, "home");
  const awayStats = venueStats(usable, away, "away");
  if (homeStats.sample < MIN_SAMPLE || awayStats.sample < MIN_SAMPLE) {
    return noPick("insufficient_venue_sample", { homeStats, awayStats, historyMatches: usable.length });
  }

  const candidates = [];
  const add = (marketId, rates, labels) => {
    if (rates.every(rate => rate !== null && rate >= MIN_SUPPORT)) {
      candidates.push({
        marketId,
        supportRate: Number(Math.min(...rates).toFixed(4)),
        evidence: labels.map((label, index) => ({ label, rate: rates[index] })),
        independentSamples: { homeVenue: homeStats.sample, awayVenue: awayStats.sample }
      });
    }
  };
  add("full_time_over_1_5", [homeStats.over15, awayStats.over15], ["Home team's home Over 1.5 rate", "Away team's away Over 1.5 rate"]);
  add("full_time_over_2_5", [homeStats.over25, awayStats.over25], ["Home team's home Over 2.5 rate", "Away team's away Over 2.5 rate"]);
  add("both_teams_to_score", [homeStats.scored, homeStats.conceded, awayStats.scored, awayStats.conceded],
    ["Home team's home scoring rate", "Home team's home conceding rate", "Away team's away scoring rate", "Away team's away conceding rate"]);

  candidates.sort((a, b) => b.supportRate - a.supportRate);
  const primary = candidates[0] || null;
  return {
    status: primary ? "selected" : "no_pick",
    reason: primary ? "passed_conservative_observed_frequency_policy" : "no_market_passed_policy",
    primaryMarketId: primary?.marketId || null,
    primary,
    candidates,
    homeStats,
    awayStats,
    historyMatches: usable.length,
    policy: { minSamplePerVenue: MIN_SAMPLE, minObservedRate: MIN_SUPPORT, maxHistoryAgeMs: MAX_HISTORY_AGE_MS }
  };
}

const api = { ALLOWED_MARKETS, MIN_SAMPLE, MIN_SUPPORT, filterHistoryAsOf, venueStats, evaluateFixture };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.GoalMatrixPregame = api;

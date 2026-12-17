"use strict";

const MIN_SAMPLE = 6;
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
    // Dotted initials ("A.F.C", "F.C.") are one token. Collapse them first so the
    // club-suffix removal below treats "Sunderland A.F.C" and "Sunderland" alike.
    .toLowerCase().replace(/\b(?:[a-z]\.){2,}[a-z]?/g, match => match.replace(/\./g, ""))
    .replace(/\b(fc|cf|afc|sc|ac|club|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "").trim();
}

// Read-only evidence for a team that has too few venue matches: how many rows it appears in at all,
// and which differently-spelled names in the same history might be the same club. It never changes
// matching: it only makes a name mismatch visible instead of silently losing history.
function teamDiagnostics(history, teamName) {
  const key = normalizeTeam(teamName);
  const rows = Array.isArray(history) ? history : [];
  let anyVenue = 0;
  const near = new Map();
  for (const match of rows) {
    for (const side of [match?.home?.name, match?.away?.name]) {
      const normalized = normalizeTeam(side);
      if (!normalized) continue;
      if (normalized === key) { anyVenue += 1; break; }
      if (key.length >= 4 && normalized.length >= 4 && (normalized.includes(key) || key.includes(normalized))) {
        near.set(String(side), (near.get(String(side)) || 0) + 1);
      }
    }
  }
  return {
    team: String(teamName || ""),
    anyVenue,
    possibleOtherSpellings: [...near.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, matches]) => ({ name, matches }))
  };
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

function buildTrendContext(history, home, away) {
  const teamRows = (team, venue) => history.filter(match => {
    const name = venue === "home" ? match.home?.name : match.away?.name;
    return normalizeTeam(name) === normalizeTeam(team);
  }).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const summarize = (team, venue) => {
    const rows = teamRows(team, venue);
    const recent = rows.slice(-6);
    const count = (items, predicate) => items.filter(predicate).length;
    const outcome = match => {
      const gf = validScore(venue === "home" ? match.home.score : match.away.score);
      const ga = validScore(venue === "home" ? match.away.score : match.home.score);
      return { gf, ga, win: gf > ga, draw: gf === ga, loss: gf < ga };
    };
    const stats = items => ({
      sample: items.length,
      wins: count(items, m => outcome(m).win),
      draws: count(items, m => outcome(m).draw),
      losses: count(items, m => outcome(m).loss),
      cleanSheets: count(items, m => outcome(m).ga === 0),
      failedToScore: count(items, m => outcome(m).gf === 0),
      scoredTwoPlus: count(items, m => outcome(m).gf >= 2),
      concededTwoPlus: count(items, m => outcome(m).ga >= 2),
      over15: count(items, m => validScore(m.home.score) + validScore(m.away.score) >= 2),
      over25: count(items, m => validScore(m.home.score) + validScore(m.away.score) >= 3),
      btts: count(items, m => validScore(m.home.score) > 0 && validScore(m.away.score) > 0)
    });
    return { venue, season: stats(rows), lastSix: stats(recent) };
  };
  const h2h = history.filter(match =>
    (normalizeTeam(match.home?.name) === normalizeTeam(home) && normalizeTeam(match.away?.name) === normalizeTeam(away)) ||
    (normalizeTeam(match.home?.name) === normalizeTeam(away) && normalizeTeam(match.away?.name) === normalizeTeam(home))
  ).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(-6);
  return {
    home: summarize(home, "home"),
    away: summarize(away, "away"),
    headToHead: {
      sample: h2h.length,
      over15: h2h.filter(m => validScore(m.home.score) + validScore(m.away.score) >= 2).length,
      over25: h2h.filter(m => validScore(m.home.score) + validScore(m.away.score) >= 3).length,
      btts: h2h.filter(m => validScore(m.home.score) > 0 && validScore(m.away.score) > 0).length,
      homeWins: h2h.filter(m => normalizeTeam(m.home?.name) === normalizeTeam(home)
        ? validScore(m.home.score) > validScore(m.away.score)
        : validScore(m.away.score) > validScore(m.home.score)).length
    },
    firstHalf: { available: false, reason: "verified_half_time_scores_not_in_competition_history" }
  };
}

// The same freshness / completeness / source rules apply to every history block the engine uses.
function historyMetaProblem(meta, now) {
  const m = meta || {};
  if (m.stale === true) return "history_is_stale";
  if (m.partial === true) return "history_is_partial";
  const fetchedAt = Date.parse(m.fetchedAt || "");
  if (!Number.isFinite(fetchedAt) || fetchedAt > now || now - fetchedAt > MAX_HISTORY_AGE_MS) {
    return "history_freshness_unverified_or_expired";
  }
  if (!["PitchAPI", "ESPN public scoreboard"].includes(String(m.source || ""))) return "history_source_unverified";
  return null;
}

// priorHistory / priorMeta: the previous season of the SAME competition. It is consulted only when the
// current season alone cannot give MIN_SAMPLE verified matches at each venue, and only if it passes the
// same verification as the current history. MIN_SAMPLE and MIN_SUPPORT are never changed.
function evaluateFixture({ home, away, kickoffAt, history = [], historyMeta = {}, priorHistory = null, priorMeta = null, now = Date.now() } = {}) {
  const noPick = (reason, extra = {}) => ({ status: "no_pick", reason, primaryMarketId: null, candidates: [], ...extra });
  if (!String(home || "").trim() || !String(away || "").trim() || !Number.isFinite(Date.parse(kickoffAt || ""))) {
    return noPick("invalid_fixture_identity_or_kickoff");
  }
  const currentProblem = historyMetaProblem(historyMeta, now);
  if (currentProblem) return noPick(currentProblem);

  const current = filterHistoryAsOf(history, kickoffAt);
  const currentHome = venueStats(current, home, "home");
  const currentAway = venueStats(current, away, "away");
  let usable = current;
  let homeStats = currentHome;
  let awayStats = currentAway;
  const sampleWindow = {
    mode: "current_season",
    previousSeasonStatus: "not_needed",
    current: { home: currentHome.sample, away: currentAway.sample },
    previous: { home: 0, away: 0 }
  };
  if (currentHome.sample < MIN_SAMPLE || currentAway.sample < MIN_SAMPLE) {
    if (!Array.isArray(priorHistory)) {
      sampleWindow.previousSeasonStatus = "not_provided";
    } else {
      const priorProblem = historyMetaProblem(priorMeta, now);
      if (priorProblem) {
        sampleWindow.previousSeasonStatus = "rejected:" + priorProblem;
      } else {
        usable = filterHistoryAsOf([...priorHistory, ...history], kickoffAt);
        homeStats = venueStats(usable, home, "home");
        awayStats = venueStats(usable, away, "away");
        sampleWindow.mode = "current_plus_previous_season";
        sampleWindow.previousSeasonStatus = "used";
        sampleWindow.previous = { home: homeStats.sample - currentHome.sample, away: awayStats.sample - currentAway.sample };
      }
    }
  }
  const trends = buildTrendContext(current, home, away);
  if (homeStats.sample < MIN_SAMPLE || awayStats.sample < MIN_SAMPLE) {
    return noPick("insufficient_venue_sample", {
      homeStats, awayStats, trends, historyMatches: usable.length, sampleWindow,
      diagnostics: { home: teamDiagnostics(usable, home), away: teamDiagnostics(usable, away) }
    });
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
    trends,
    historyMatches: usable.length,
    sampleWindow,
    policy: { minSamplePerVenue: MIN_SAMPLE, minObservedRate: MIN_SUPPORT, maxHistoryAgeMs: MAX_HISTORY_AGE_MS }
  };
}

const api = { ALLOWED_MARKETS, MIN_SAMPLE, MIN_SUPPORT, normalizeTeam, teamDiagnostics, historyMetaProblem, filterHistoryAsOf, venueStats, buildTrendContext, evaluateFixture };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.GoalMatrixPregame = api;

"use strict";

function normalizeGoalApiTeamName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^\s*\d+\.?\s+/, "")
    .replace(/\b(women|woman|ladies|female)\b/g, " women ")
    .replace(/\b(fc|cf|sc|afc|fk|kf|club|football|soccer|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function teamName(value) {
  if (typeof value === "string") return value;
  return value?.name || value?.displayName || value?.display_name || "";
}

function numericOrNull(value) {
  if (value == null || typeof value === "boolean" || typeof value === "object") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const normalized = typeof value === "string"
    ? value.trim().replace(/,(?=\\d)/g, ".").replace(/%$/, "").trim()
    : value;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function extractGoalApiLiveFixtures(payload) {
  const candidates = [
    payload?.data,
    payload?.data?.matches,
    payload?.data?.fixtures,
    payload?.matches,
    payload?.fixtures
  ];
  for (const value of candidates) {
    if (Array.isArray(value)) return value;
  }
  return [];
}

function goalApiStatsRows(payload) {
  const candidates = [
    ["data.match.fullTime", payload?.data?.match?.fullTime],
    ["data.match.statistics", payload?.data?.match?.statistics],
    ["data.statistics", payload?.data?.statistics],
    ["data.stats", payload?.data?.stats],
    ["data.fullTime", payload?.data?.fullTime],
    ["statistics", payload?.statistics],
    ["stats", payload?.stats],
    ["data", payload?.data]
  ];
  return candidates.find(([, value]) => Array.isArray(value)) || ["", []];
}

function describeGoalApiFixtureStatsPayload(payload) {
  const [path, rows] = goalApiStatsRows(payload);
  const labelKeys = ["type", "name", "label", "stat", "statName", "stat_name", "statType", "stat_type"];
  const labels = [...new Set(rows.slice(0, 40).map(row => {
    for (const key of labelKeys) {
      const value = row?.[key];
      if (typeof value === "string" || typeof value === "number") return String(value).slice(0, 80);
    }
    return "";
  }).filter(Boolean))].slice(0, 30);
  return {
    rootKeys: Object.keys(payload || {}).slice(0, 20),
    dataKeys: Object.keys(payload?.data || {}).slice(0, 30),
    matchKeys: Object.keys(payload?.data?.match || {}).slice(0, 30),
    statsPath: path || null,
    rowCount: rows.length,
    sampleRowKeys: rows[0] && typeof rows[0] === "object" ? Object.keys(rows[0]).slice(0, 30) : [],
    labels
  };
}

function extractGoalApiFixtureStats(payload) {
  const [, rows] = goalApiStatsRows(payload);
  if (!rows.length) return null;
  const values = { home: {}, away: {} };
  const fields = {
    shotsOnTarget: ["shots on target", "shots on goal", "shotsontarget", "shots_on_target", "sot", "on target"],
    totalShots: ["total shots", "totalshots", "total_shots", "shots"],
    shotsOffTarget: ["shots off target", "shots off goal", "shotsofftarget", "shots_off_target"],
    blockedShots: ["blocked shots", "blockedshots", "blocked_shots"],
    corners: ["corner kicks", "corners", "cornerkicks"],
    possession: ["ball possession", "possession", "ballpossession"],
    attacks: ["attacks", "total attacks", "totalattacks"],
    dangerousAttacks: ["dangerous attacks", "dangerousattacks", "dangerous_attacks"],
    shotsInBox: ["shots in box", "shots inside box", "shots inside penalty area", "shotsinbox", "shotsinsidebox"],
    bigChances: ["big chances", "big chances created", "bigchances", "bigchancescreated"],
    xG: ["expected goals", "expectedgoals", "xg"],
    goalkeeperSaves: ["goalkeeper saves", "saves", "goalkeepersaves"]
  };
  const labelKeys = ["type", "name", "label", "stat", "statName", "stat_name", "statType", "stat_type"];
  for (const row of rows) {
    let rawType = "";
    for (const key of labelKeys) {
      if (row?.[key] != null) { rawType = row[key]; break; }
    }
    const type = String(rawType).trim().toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
    for (const [field, aliases] of Object.entries(fields)) {
      if (!aliases.includes(type)) continue;
      const home = numericOrNull(row?.home ?? row?.homeValue ?? row?.home_value ?? row?.homeTeamValue);
      const away = numericOrNull(row?.away ?? row?.awayValue ?? row?.away_value ?? row?.awayTeamValue);
      if (home !== null) values.home[field] = home;
      if (away !== null) values.away[field] = away;
      break;
    }
  }
  if (!Object.keys(values.home).length && !Object.keys(values.away).length) return null;
  return values;
}

function goalApiFixtureTeams(fixture) {
  return {
    home: teamName(fixture?.homeTeam || fixture?.home_team || fixture?.home),
    away: teamName(fixture?.awayTeam || fixture?.away_team || fixture?.away)
  };
}

function matchGoalApiFixture(match, fixtures) {
  const home = normalizeGoalApiTeamName(match?.home);
  const away = normalizeGoalApiTeamName(match?.away);
  if (!home || !away) return { fixture: null, ambiguous: false };
  const candidates = (Array.isArray(fixtures) ? fixtures : []).filter(fixture => {
    const teams = goalApiFixtureTeams(fixture);
    const fixtureHome = normalizeGoalApiTeamName(teams.home);
    const fixtureAway = normalizeGoalApiTeamName(teams.away);
    return fixture?.id != null && (
      (fixtureHome === home && fixtureAway === away) ||
      (fixtureHome === away && fixtureAway === home)
    );
  });
  if (candidates.length === 1) return { fixture: candidates[0], ambiguous: false };
  return { fixture: null, ambiguous: candidates.length > 1 };
}

function applyGoalApiFixtureStats(match, fixture, stats) {
  if (!match || !fixture || !stats?.home || !stats?.away) {
    return { suppliedFields: 0, suppliedSot: false };
  }
  const fixtureTeams = goalApiFixtureTeams(fixture);
  const fixtureHome = normalizeGoalApiTeamName(fixtureTeams.home);
  const fixtureAway = normalizeGoalApiTeamName(fixtureTeams.away);
  const matchHome = normalizeGoalApiTeamName(match.home);
  const matchAway = normalizeGoalApiTeamName(match.away);
  const same = fixtureHome === matchHome && fixtureAway === matchAway;
  const reverse = fixtureHome === matchAway && fixtureAway === matchHome;
  if (!same && !reverse) return { suppliedFields: 0, suppliedSot: false };

  const home = same ? stats.home : stats.away;
  const away = same ? stats.away : stats.home;
  const teams = [
    match.teams?.find(team => team.homeAway === "home") || match.teams?.[0],
    match.teams?.find(team => team.homeAway === "away") || match.teams?.[1]
  ];
  let suppliedFields = 0;
  let suppliedSot = false;
  for (const [index, team] of teams.entries()) {
    if (!team) continue;
    const source = index === 0 ? home : away;
    for (const [field, value] of Object.entries(source || {})) {
      const parsed = numericOrNull(value);
      if (team[field] == null && parsed !== null) {
        team[field] = parsed;
        suppliedFields++;
        if (field === "shotsOnTarget") suppliedSot = true;
      }
    }
  }
  if (suppliedFields > 0) {
    const sources = String(match.statsSource || "unknown").split("+").filter(Boolean);
    if (!sources.includes("GOALAPI")) sources.push("GOALAPI");
    match.statsSource = sources.filter(value => value !== "unknown").join("+") || "GOALAPI";
    match.statsAvailable = true;
  }
  return { suppliedFields, suppliedSot };
}

function getGoalApiRetryDelayMs(retryAfter, consecutiveFailures = 1) {
  const raw = String(retryAfter || "").trim();
  if (raw) {
    const seconds = Number(raw);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(60 * 60 * 1000, seconds * 1000);
    const date = Date.parse(raw);
    if (Number.isFinite(date)) return Math.max(0, Math.min(60 * 60 * 1000, date - Date.now()));
  }
  const exponent = Math.max(0, Math.min(8, Number(consecutiveFailures) - 1));
  return Math.min(15 * 60 * 1000, 60 * 1000 * (2 ** exponent));
}

module.exports = {
  normalizeGoalApiTeamName,
  extractGoalApiLiveFixtures,
  extractGoalApiFixtureStats,
  describeGoalApiFixtureStatsPayload,
  goalApiFixtureTeams,
  matchGoalApiFixture,
  applyGoalApiFixtureStats,
  getGoalApiRetryDelayMs
};

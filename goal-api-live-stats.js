"use strict";

function normalizeGoalApiTeamName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(women|woman|ladies|female)\b/g, " ")
    .replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function teamName(value) {
  if (typeof value === "string") return value;
  return value?.name || value?.displayName || value?.display_name || "";
}

function numericOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace("%", "").replace(",", "."));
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

function extractGoalApiFixtureStats(payload) {
  const rows = payload?.data?.match?.fullTime;
  if (!Array.isArray(rows)) return null;
  const values = { home: {}, away: {} };
  const fields = {
    shotsOnTarget: ["shots on target", "shots on goal", "shotsontarget", "shots_on_target"],
    totalShots: ["total shots", "totalshots", "total_shots"],
    shotsOffTarget: ["shots off target", "shots off goal", "shotsofftarget", "shots_off_target"],
    blockedShots: ["blocked shots", "blockedshots", "blocked_shots"],
    corners: ["corner kicks", "corners", "cornerkicks"],
    possession: ["ball possession", "possession", "ballpossession"],
    goalkeeperSaves: ["goalkeeper saves", "saves", "goalkeepersaves"]
  };
  for (const row of rows) {
    const type = String(row?.type || row?.name || "").trim().toLowerCase();
    for (const [field, aliases] of Object.entries(fields)) {
      if (!aliases.includes(type)) continue;
      const home = numericOrNull(row?.home);
      const away = numericOrNull(row?.away);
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
  goalApiFixtureTeams,
  matchGoalApiFixture,
  applyGoalApiFixtureStats,
  getGoalApiRetryDelayMs
};

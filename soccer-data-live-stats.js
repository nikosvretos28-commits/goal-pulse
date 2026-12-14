"use strict";

function normalizeSoccerDataTeamName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/(women|woman|ladies|female)\s*$/g, " women ")
    .replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/\b(women|woman|ladies|female)\b/g, " women ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function teamName(value) {
  if (typeof value === "string") return value;
  return value?.name || value?.display_name || value?.displayName || "";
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

const STAT_FIELDS = Object.freeze({
  shotsOnTarget: ["shots_on_target"],
  totalShots: ["total_shots"],
  shotsOffTarget: ["shots_off_target"],
  blockedShots: ["blocked_shots"],
  shotsInBox: ["shots_inside_box"],
  shotsOutsideBox: ["shots_outside_box"],
  bigChances: ["big_chances"],
  corners: ["corner_kicks"],
  possession: ["ball_possession"],
  xG: ["expected_goals"],
  finalThirdEntries: ["final_third_entries"]
});

function hasMissingSoccerDataStats(match) {
  const teams = Array.isArray(match?.teams) ? match.teams.slice(0, 2) : [];
  if (teams.length < 2) return true;
  const fields = Object.keys(STAT_FIELDS);
  return teams.some(team => fields.some(field => team?.[field] == null));
}

function selectNextSoccerDataFixture(items, lastFixtureId = "") {
  const sorted = (Array.isArray(items) ? items : []).slice().sort((a, b) =>
    String(a?.fixture?.id ?? "").localeCompare(String(b?.fixture?.id ?? ""))
  );
  return sorted.find(item =>
    String(item?.fixture?.id ?? "").localeCompare(String(lastFixtureId)) > 0
  ) || sorted[0] || null;
}

function shouldRefreshSoccerDataStatsCache(entry, now, ttlMs) {
  const hasValues = Boolean(entry?.stats) &&
    (Object.keys(entry.stats.home || {}).length > 0 || Object.keys(entry.stats.away || {}).length > 0);
  return !hasValues || !Number.isFinite(entry?.at) || now - entry.at >= ttlMs;
}

function extractSoccerDataLiveStats(payload) {
  const data = payload?.data;
  const stats = data?.stats;
  if (!stats || typeof stats !== "object") return null;

  const readSide = side => {
    const values = {};
    for (const [field, providerKeys] of Object.entries(STAT_FIELDS)) {
      for (const providerKey of providerKeys) {
        const value = numericOrNull(stats?.[providerKey]?.all?.[side]);
        if (value !== null) {
          values[field] = value;
          break;
        }
      }
    }
    return values;
  };

  return {
    matchId: data.match_id == null ? null : String(data.match_id),
    matchStatus: data.meta?.match_status || null,
    elapsedMinutes: numericOrNull(data.meta?.elapsed_minutes),
    homeGoals: numericOrNull(data.meta?.home_goals),
    awayGoals: numericOrNull(data.meta?.away_goals),
    home: readSide("home"),
    away: readSide("away")
  };
}

function applySoccerDataLiveStats(match, fixture, normalizedStats) {
  if (!match || !fixture || !normalizedStats) return { suppliedFields: 0, suppliedSot: false };
  const responseMatchId = normalizedStats.matchId == null ? "" : String(normalizedStats.matchId);
  const requestedFixtureId = fixture.id == null ? "" : String(fixture.id);
  if (responseMatchId && requestedFixtureId && responseMatchId !== requestedFixtureId) {
    return { suppliedFields: 0, suppliedSot: false, rejected: "fixture_id_mismatch" };
  }

  const fixtureHome = normalizeSoccerDataTeamName(teamName(fixture.home_team || fixture.home));
  const fixtureAway = normalizeSoccerDataTeamName(teamName(fixture.away_team || fixture.away));
  const matchHome = normalizeSoccerDataTeamName(match.home);
  const matchAway = normalizeSoccerDataTeamName(match.away);

  const sameOrientation = fixtureHome === matchHome && fixtureAway === matchAway;
  const reverseOrientation = fixtureHome === matchAway && fixtureAway === matchHome;
  if (!sameOrientation && !reverseOrientation) return { suppliedFields: 0, suppliedSot: false };

  const homeStats = sameOrientation ? normalizedStats.home : normalizedStats.away;
  const awayStats = sameOrientation ? normalizedStats.away : normalizedStats.home;
  const sides = [
    match.teams?.find(team => team.homeAway === "home") || match.teams?.[0],
    match.teams?.find(team => team.homeAway === "away") || match.teams?.[1]
  ];

  let suppliedFields = 0;
  let suppliedSot = false;
  for (const [index, team] of sides.entries()) {
    if (!team) continue;
    const values = index === 0 ? homeStats : awayStats;
    for (const [field, value] of Object.entries(values || {})) {
      if (team[field] == null && numericOrNull(value) !== null) {
        team[field] = numericOrNull(value);
        suppliedFields++;
        if (field === "shotsOnTarget") suppliedSot = true;
      }
    }
  }

  if (suppliedFields > 0) {
    const currentSource = String(match.statsSource || "unknown");
    if (!currentSource.split("+").includes("SoccerData")) {
      match.statsSource = currentSource === "unknown" ? "SoccerData" : currentSource + "+SoccerData";
    }
    match.statsAvailable = true;
  }

  return { suppliedFields, suppliedSot };
}

module.exports = {
  normalizeSoccerDataTeamName,
  extractSoccerDataLiveStats,
  applySoccerDataLiveStats,
  hasMissingSoccerDataStats,
  shouldRefreshSoccerDataStatsCache,
  selectNextSoccerDataFixture
};

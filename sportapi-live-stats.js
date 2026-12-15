"use strict";

function normalizeSportApiTeamName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^\s*\d+\.?\s+/, "")
    .replace(/\b(women|woman|ladies|female|w)\b/g, " women ")
    .replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function normalizeSportApiCompetition(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

function sportApiFixtureTeams(fixture) {
  return {
    home: fixture?.home_team?.name || fixture?.home_team || fixture?.home || fixture?.home_short || "",
    away: fixture?.away_team?.name || fixture?.away_team || fixture?.away || fixture?.away_short || ""
  };
}

function sportApiFixtureCompetition(fixture) {
  return fixture?.league?.name || fixture?.league_name || fixture?.competition?.name ||
    fixture?.competition_name || fixture?.tournament?.name || "";
}

function matchSportApiFixture(match, fixtures) {
  const home = normalizeSportApiTeamName(match?.home);
  const away = normalizeSportApiTeamName(match?.away);
  if (!home || !away || home === away || !Array.isArray(fixtures)) {
    return { fixture: null, orientation: "unknown", ambiguous: false };
  }
  const competition = normalizeSportApiCompetition(match?.league);
  const candidates = fixtures.filter(fixture => {
    if (fixture?.id == null) return false;
    const teams = sportApiFixtureTeams(fixture);
    const fixtureHome = normalizeSportApiTeamName(teams.home);
    const fixtureAway = normalizeSportApiTeamName(teams.away);
    const same = fixtureHome === home && fixtureAway === away;
    const reversed = fixtureHome === away && fixtureAway === home;
    if (!same && !reversed) return false;
    const fixtureCompetition = normalizeSportApiCompetition(sportApiFixtureCompetition(fixture));
    return !competition || !fixtureCompetition || competition === fixtureCompetition;
  });
  if (candidates.length !== 1) {
    return { fixture: null, orientation: "unknown", ambiguous: candidates.length > 1 };
  }
  const fixture = candidates[0];
  const teams = sportApiFixtureTeams(fixture);
  const orientation = normalizeSportApiTeamName(teams.home) === home ? "same" : "reversed";
  return { fixture, orientation, ambiguous: false };
}

function numberOrNull(value) {
  if (value == null || typeof value === "boolean" || typeof value === "object") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const normalized = typeof value === "string"
    ? value.trim().replace(/,/g, ".").replace(/%$/, "").trim()
    : value;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function extractSportApiFixtureStats(payload) {
  const normalizeSide = side => {
    const raw = payload?.data?.[side] || {};
    return {
      shotsOnTarget: numberOrNull(raw.shots_on_target ?? raw.shots_on_goal),
      totalShots: numberOrNull(raw.total_shots ?? raw.shots_total ?? raw.shots ?? raw.shot_attempts),
      shotsOffTarget: numberOrNull(raw.shots_off_target ?? raw.off_target_shots ?? raw.shots_off_goal),
      dangerousAttacks: numberOrNull(raw.dangerous_attacks ?? raw.dangerous_attacks_for ?? raw.dangerous_attacks_created),
      shotsInBox: numberOrNull(raw.shots_in_box ?? raw.shots_inside_box ?? raw.shots_in_penalty_area ?? raw.total_shots_inside_box),
      bigChances: numberOrNull(raw.big_chances ?? raw.big_chance ?? raw.big_chances_created),
      corners: numberOrNull(raw.corners ?? raw.corner_kicks),
      possession: numberOrNull(raw.possession ?? raw.ball_possession),
      fouls: numberOrNull(raw.fouls),
      totalPasses: numberOrNull(raw.total_passes ?? raw.passes),
      passAccuracy: numberOrNull(raw.pass_accuracy),
      tackles: numberOrNull(raw.tackles),
      tackleSuccess: numberOrNull(raw.tackle_success),
      saves: numberOrNull(raw.saves ?? raw.goalkeeper_saves),
      yellowCards: numberOrNull(raw.yellow_cards),
      redCards: numberOrNull(raw.red_cards)
    };
  };
  return {
    available: payload?.available === true,
    fixtureId: payload?.fixture_id == null ? null : String(payload.fixture_id),
    values: { home: normalizeSide("home"), away: normalizeSide("away") }
  };
}


function isSportApiStatsCacheEntryFresh(cached, now, ttlMs) {
  return Number.isFinite(cached?.at) && Number.isFinite(now) &&
    Number.isFinite(ttlMs) && ttlMs >= 0 &&
    now - cached.at >= 0 && now - cached.at < ttlMs;
}

function isSportApiStatsCacheFresh(cached, now, ttlMs) {
  return cached?.available === true && isSportApiStatsCacheEntryFresh(cached, now, ttlMs);
}

function applySportApiFixtureStats(match, fixture, cached, orientation = "") {
  if (!match || !fixture || cached?.available !== true || !cached?.values) {
    return { suppliedFields: 0, suppliedSot: false, rejected: "stats_unavailable" };
  }
  const responseFixtureId = cached.fixtureId == null ? "" : String(cached.fixtureId);
  const requestedFixtureId = fixture.id == null ? "" : String(fixture.id);
  if (responseFixtureId && requestedFixtureId && responseFixtureId !== requestedFixtureId) {
    return { suppliedFields: 0, suppliedSot: false, rejected: "fixture_id_mismatch" };
  }
  const fixtureTeams = sportApiFixtureTeams(fixture);
  const matchHome = normalizeSportApiTeamName(match.home);
  const matchAway = normalizeSportApiTeamName(match.away);
  const fixtureHome = normalizeSportApiTeamName(fixtureTeams.home);
  const fixtureAway = normalizeSportApiTeamName(fixtureTeams.away);
  const same = fixtureHome === matchHome && fixtureAway === matchAway;
  const reversed = fixtureHome === matchAway && fixtureAway === matchHome;
  if (!same && !reversed) return { suppliedFields: 0, suppliedSot: false, rejected: "team_identity_mismatch" };
  const resolvedOrientation = orientation || (same ? "same" : "reversed");
  if ((resolvedOrientation === "same" && !same) || (resolvedOrientation === "reversed" && !reversed)) {
    return { suppliedFields: 0, suppliedSot: false, rejected: "orientation_mismatch" };
  }
  const homeStats = resolvedOrientation === "same" ? cached.values.home : cached.values.away;
  const awayStats = resolvedOrientation === "same" ? cached.values.away : cached.values.home;
  const sides = [
    match.teams?.find(team => team.homeAway === "home") || match.teams?.[0],
    match.teams?.find(team => team.homeAway === "away") || match.teams?.[1]
  ];
  let suppliedFields = 0;
  let suppliedSot = false;
  for (const [index, team] of sides.entries()) {
    if (!team) continue;
    const source = index === 0 ? homeStats : awayStats;
    for (const [field, value] of Object.entries(source || {})) {
      if (team[field] == null && numberOrNull(value) !== null) {
        team[field] = numberOrNull(value);
        suppliedFields++;
        if (field === "shotsOnTarget") suppliedSot = true;
      }
    }
  }
  if (suppliedFields) {
    const sources = String(match.statsSource || "unknown").split("+").filter(Boolean);
    if (!sources.includes("SportAPI")) sources.push("SportAPI");
    match.statsSource = sources.filter(value => value !== "unknown").join("+") || "SportAPI";
    match.statsAvailable = true;
  }
  return { suppliedFields, suppliedSot };
}

module.exports = {
  normalizeSportApiTeamName,
  normalizeSportApiCompetition,
  sportApiFixtureTeams,
  matchSportApiFixture,
  extractSportApiFixtureStats,
  applySportApiFixtureStats,
  isSportApiStatsCacheFresh,
  isSportApiStatsCacheEntryFresh
};

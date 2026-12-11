"use strict";

function normalizeApiFootballTeamName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function numericOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace("%", "").replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

const STAT_FIELDS = Object.freeze({
  shotsOnTarget: ["Shots on Goal", "Shots on Target"],
  totalShots: ["Total Shots"],
  shotsOffTarget: ["Shots off Goal", "Shots off Target"],
  blockedShots: ["Blocked Shots"],
  shotsInBox: ["Shots insidebox", "Shots Inside Box"],
  shotsOutsideBox: ["Shots outsidebox", "Shots Outside Box"],
  corners: ["Corner Kicks"],
  possession: ["Ball Possession"],
  redCards: ["Red Cards"],
  yellowCards: ["Yellow Cards"],
  goalkeeperSaves: ["Goalkeeper Saves"]
});

function getApiFootballAccountAccessError(payload) {
  const errors = payload?.errors;
  if (!errors || typeof errors !== "object") return "";
  const message = String(errors.access || errors.account || "").trim();
  return /suspend|access denied|account inactive/i.test(message) ? message : "";
}

function extractApiFootballLiveFixtures(payload) {
  return Array.isArray(payload?.response) ? payload.response : [];
}

function extractApiFootballFixtureStats(payload, fixture = null) {
  const rows = Array.isArray(payload?.response) ? payload.response : [];
  if (rows.length < 2) return null;
  const homeId = fixture?.teams?.home?.id;
  const awayId = fixture?.teams?.away?.id;
  const homeName = normalizeApiFootballTeamName(fixture?.teams?.home?.name);
  const awayName = normalizeApiFootballTeamName(fixture?.teams?.away?.name);
  const ordered = fixture ? [
    rows.find(row => (homeId != null && String(row?.team?.id) === String(homeId)) || (homeName && normalizeApiFootballTeamName(row?.team?.name) === homeName)),
    rows.find(row => (awayId != null && String(row?.team?.id) === String(awayId)) || (awayName && normalizeApiFootballTeamName(row?.team?.name) === awayName))
  ] : rows.slice(0, 2);
  if (ordered.some(row => !row)) return null;
  const sides = ordered.map(row => {
    const values = {};
    for (const stat of Array.isArray(row?.statistics) ? row.statistics : []) {
      const label = String(stat?.type || "").trim().toLowerCase();
      for (const [field, aliases] of Object.entries(STAT_FIELDS)) {
        if (aliases.some(alias => alias.toLowerCase() === label)) {
          const value = numericOrNull(stat.value);
          if (value !== null) values[field] = value;
          break;
        }
      }
    }
    return { teamId: row?.team?.id ?? null, teamName: row?.team?.name || "", values };
  });
  if (sides.length !== 2) return null;
  return { home: sides[0], away: sides[1] };
}

function matchApiFootballFixture(match, fixtures) {
  const home = normalizeApiFootballTeamName(match?.home);
  const away = normalizeApiFootballTeamName(match?.away);
  if (!home || !away) return { fixture: null, ambiguous: false };
  const candidates = (Array.isArray(fixtures) ? fixtures : []).filter(fixture => {
    const fixtureHome = normalizeApiFootballTeamName(fixture?.teams?.home?.name);
    const fixtureAway = normalizeApiFootballTeamName(fixture?.teams?.away?.name);
    return fixture?.fixture?.id != null &&
      ((fixtureHome === home && fixtureAway === away) || (fixtureHome === away && fixtureAway === home));
  });
  if (candidates.length === 1) return { fixture: candidates[0], ambiguous: false };
  return { fixture: null, ambiguous: candidates.length > 1 };
}

function applyApiFootballFixtureStats(match, fixture, stats) {
  if (!match || !fixture || !stats?.home || !stats?.away) return { suppliedFields: 0, suppliedSot: false };
  const fixtureHome = normalizeApiFootballTeamName(fixture?.teams?.home?.name);
  const fixtureAway = normalizeApiFootballTeamName(fixture?.teams?.away?.name);
  const matchHome = normalizeApiFootballTeamName(match.home);
  const matchAway = normalizeApiFootballTeamName(match.away);
  const same = fixtureHome === matchHome && fixtureAway === matchAway;
  const reverse = fixtureHome === matchAway && fixtureAway === matchHome;
  if (!same && !reverse) return { suppliedFields: 0, suppliedSot: false };
  const home = same ? stats.home : stats.away;
  const away = same ? stats.away : stats.home;
  const teams = [
    match.teams?.find(team => team.homeAway === "home") || match.teams?.[0],
    match.teams?.find(team => team.homeAway === "away") || match.teams?.[1]
  ];
  let suppliedFields = 0, suppliedSot = false;
  for (const [index, team] of teams.entries()) {
    if (!team) continue;
    const source = index === 0 ? home.values : away.values;
    for (const [field, value] of Object.entries(source || {})) {
      if (team[field] == null && numericOrNull(value) !== null) {
        team[field] = numericOrNull(value);
        suppliedFields++;
        if (field === "shotsOnTarget") suppliedSot = true;
      }
    }
  }
  if (suppliedFields) {
    const sources = String(match.statsSource || "unknown").split("+");
    if (!sources.includes("APIFootball")) {
      match.statsSource = sources.filter(value => value && value !== "unknown").concat("APIFootball").join("+");
    }
    match.statsAvailable = true;
  }
  return { suppliedFields, suppliedSot };
}

module.exports = {
  normalizeApiFootballTeamName,
  extractApiFootballLiveFixtures,
  getApiFootballAccountAccessError,
  extractApiFootballFixtureStats,
  matchApiFootballFixture,
  applyApiFootballFixtureStats
};

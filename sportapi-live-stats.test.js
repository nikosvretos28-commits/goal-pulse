"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeSportApiTeamName,
  matchSportApiFixture,
  extractSportApiFixtureStats,
  applySportApiFixtureStats
} = require("./sportapi-live-stats");

test("preserves women's team identity while normalizing common suffixes", () => {
  assert.notEqual(normalizeSportApiTeamName("Arsenal Women"), normalizeSportApiTeamName("Arsenal"));
  assert.equal(normalizeSportApiTeamName("Arsenal Ladies"), normalizeSportApiTeamName("Arsenal Women"));
  assert.equal(normalizeSportApiTeamName("1. FC Magdeburg"), normalizeSportApiTeamName("Magdeburg"));
});

test("matches one exact fixture and requires compatible competition when available", () => {
  const fixture = { id: 1, home_team: "Al-Saqer", away_team: "Al Zulfi", league_name: "Saudi Arabia Division 1" };
  assert.equal(matchSportApiFixture({ home: "Al-Saqer", away: "Al Zulfi", league: "Saudi Arabia Division 1" }, [fixture]).fixture, fixture);
  assert.equal(matchSportApiFixture({ home: "Al-Saqer", away: "Al Zulfi", league: "Saudi Arabia Division 2" }, [fixture]).fixture, null);
});

test("rejects duplicate pair candidates instead of silently overwriting one", () => {
  const fixtures = [
    { id: 1, home_team: "Same FC", away_team: "Other SC", league_name: "League A" },
    { id: 2, home_team: "Same", away_team: "Other", league_name: "League B" }
  ];
  const result = matchSportApiFixture({ home: "Same", away: "Other" }, fixtures);
  assert.equal(result.fixture, null);
  assert.equal(result.ambiguous, true);
});

test("returns provider orientation and reverses team stats safely", () => {
  const fixture = { id: 1, home_team: "Away SC", away_team: "Home FC" };
  const match = { home: "Home", away: "Away", statsSource: "ESPN", teams: [
    { homeAway: "home", shotsOnTarget: null }, { homeAway: "away", shotsOnTarget: null }
  ] };
  const result = matchSportApiFixture(match, [fixture]);
  assert.equal(result.orientation, "reversed");
  const applied = applySportApiFixtureStats(match, fixture, {
    values: { home: { shotsOnTarget: 1 }, away: { shotsOnTarget: 4 } }
  }, result.orientation);
  assert.deepEqual(applied, { suppliedFields: 2, suppliedSot: true });
  assert.equal(match.teams[0].shotsOnTarget, 4);
  assert.equal(match.teams[1].shotsOnTarget, 1);
});

test("extracts real zeros and aliases without fabricating missing stats", () => {
  const result = extractSportApiFixtureStats({ available: true, data: {
    home: { shots_on_target: 0, corners: "3", dangerous_attacks: 18 },
    away: { shots_on_goal: 2, ball_possession: "41%" }
  }});
  assert.equal(result.values.home.shotsOnTarget, 0);
  assert.equal(result.values.home.corners, 3);
  assert.equal(result.values.home.dangerousAttacks, 18);
  assert.equal(result.values.away.shotsOnTarget, 2);
  assert.equal(result.values.away.possession, 41);
  assert.equal(result.values.away.corners, null);
});

test("does not overwrite verified existing values", () => {
  const fixture = { id: 1, home_team: "A", away_team: "B" };
  const match = { home: "A", away: "B", teams: [
    { homeAway: "home", shotsOnTarget: 0 }, { homeAway: "away", shotsOnTarget: null }
  ]};
  const result = applySportApiFixtureStats(match, fixture, {
    values: { home: { shotsOnTarget: 5 }, away: { shotsOnTarget: 2 } }
  }, "same");
  assert.equal(result.suppliedFields, 1);
  assert.equal(match.teams[0].shotsOnTarget, 0);
  assert.equal(match.teams[1].shotsOnTarget, 2);
});

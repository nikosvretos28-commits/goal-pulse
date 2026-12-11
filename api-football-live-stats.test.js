"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeApiFootballTeamName, extractApiFootballLiveFixtures, getApiFootballAccountAccessError,
  extractApiFootballFixtureStats, matchApiFootballFixture, applyApiFootballFixtureStats
} = require("./api-football-live-stats");

test("normalizes accents and club suffixes", () => {
  assert.equal(normalizeApiFootballTeamName("FC Zürich"), "zurich");
});

test("extracts only documented numeric fixture statistics and preserves zero", () => {
  const stats = extractApiFootballFixtureStats({ response: [
    { team: { id: 1, name: "Home" }, statistics: [{ type: "Shots on Goal", value: 0 }, { type: "Total Shots", value: 7 }, { type: "Ball Possession", value: "54%" }, { type: "Expected Goals", value: 1.2 }] },
    { team: { id: 2, name: "Away" }, statistics: [{ type: "Shots on Goal", value: 3 }] }
  ]});
  assert.equal(stats.home.values.shotsOnTarget, 0);
  assert.equal(stats.home.values.totalShots, 7);
  assert.equal(stats.home.values.possession, 54);
  assert.equal("xG" in stats.home.values, false);
  assert.equal(stats.away.values.shotsOnTarget, 3);
});

test("returns only API response fixtures", () => {
  assert.equal(extractApiFootballLiveFixtures({ response: [{ fixture: { id: 1 } }] }).length, 1);
  assert.deepEqual(extractApiFootballLiveFixtures({ response: null }), []);
});

test("matches only a unique team pair and rejects ambiguity", () => {
  const fixture = { fixture: { id: 1 }, teams: { home: { name: "FC Zürich" }, away: { name: "Basel" } } };
  assert.equal(matchApiFootballFixture({ home: "Zurich", away: "Basel" }, [fixture]).fixture, fixture);
  assert.equal(matchApiFootballFixture({ home: "Zurich", away: "Basel" }, [fixture, { ...fixture, fixture: { id: 2 } }]).ambiguous, true);
});

test("applies real values to missing fields only and handles reversed orientation", () => {
  const match = { home: "Basel", away: "Zurich", statsSource: "SportScore", teams: [
    { homeAway: "home", shotsOnTarget: null, corners: 1 },
    { homeAway: "away", shotsOnTarget: 2, corners: null }
  ]};
  const fixture = { teams: { home: { name: "Zurich" }, away: { name: "Basel" } } };
  const stats = { home: { values: { shotsOnTarget: 5, corners: 4 } }, away: { values: { shotsOnTarget: 3, corners: 7 } } };
  assert.deepEqual(applyApiFootballFixtureStats(match, fixture, stats), { suppliedFields: 2, suppliedSot: true });
  assert.equal(match.teams[0].shotsOnTarget, 3);
  assert.equal(match.teams[0].corners, 1);
  assert.equal(match.teams[1].shotsOnTarget, 2);
  assert.equal(match.teams[1].corners, 4);
  assert.equal(match.statsSource, "SportScore+APIFootball");
});

test("does not invent values or overwrite verified zeros", () => {
  const match = { home: "A", away: "B", teams: [{ shotsOnTarget: 0 }, { shotsOnTarget: null }] };
  const fixture = { teams: { home: { name: "A" }, away: { name: "B" } } };
  const stats = { home: { values: { shotsOnTarget: 8 } }, away: { values: {} } };
  assert.deepEqual(applyApiFootballFixtureStats(match, fixture, stats), { suppliedFields: 0, suppliedSot: false });
});

test("detects provider account suspension in HTTP-200 error envelopes", () => {
  assert.match(getApiFootballAccountAccessError({ errors: { access: "Your account is suspended" } }), /suspended/i);
  assert.equal(getApiFootballAccountAccessError({ errors: {} }), "");
  assert.equal(getApiFootballAccountAccessError({ errors: { timezone: "Invalid timezone" } }), "");
});

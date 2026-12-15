"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeSportApiTeamName,
  matchSportApiFixture,
  extractSportApiFixtureStats,
  applySportApiFixtureStats,
  isSportApiStatsCacheFresh,
  isSportApiStatsCacheEntryFresh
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
    available: true, values: { home: { shotsOnTarget: 1 }, away: { shotsOnTarget: 4 } }
  }, result.orientation);
  assert.deepEqual(applied, { suppliedFields: 2, suppliedSot: true });
  assert.equal(match.teams[0].shotsOnTarget, 4);
  assert.equal(match.teams[1].shotsOnTarget, 1);
});

test("extracts real zeros and aliases without fabricating missing stats", () => {
  const result = extractSportApiFixtureStats({ available: true, data: {
    home: { shots_on_target: 0, corners: "3", dangerous_attacks: 18, fouls: 12, total_passes: 512, pass_accuracy: 85.3, tackles: 12, tackle_success: 66.7, saves: 4, yellow_cards: 1 },
    away: { shots_on_goal: 2, ball_possession: "41%", fouls: 20, passes: 356, pass_accuracy: 78.9, tackles: 10, tackle_success: 60, saves: 4, yellow_cards: 4 }
  }});
  assert.equal(result.values.home.shotsOnTarget, 0);
  assert.equal(result.values.home.corners, 3);
  assert.equal(result.values.home.dangerousAttacks, 18);
  assert.equal(result.values.away.shotsOnTarget, 2);
  assert.equal(result.values.away.possession, 41);
  assert.equal(result.values.away.corners, null);
  assert.equal(result.values.home.fouls, 12);
  assert.equal(result.values.home.totalPasses, 512);
  assert.equal(result.values.home.passAccuracy, 85.3);
  assert.equal(result.values.home.tackles, 12);
  assert.equal(result.values.home.tackleSuccess, 66.7);
  assert.equal(result.values.home.saves, 4);
  assert.equal(result.values.home.yellowCards, 1);
  assert.equal(result.values.away.totalPasses, 356);
});

test("does not overwrite verified existing values", () => {
  const fixture = { id: 1, home_team: "A", away_team: "B" };
  const match = { home: "A", away: "B", teams: [
    { homeAway: "home", shotsOnTarget: 0 }, { homeAway: "away", shotsOnTarget: null }
  ]};
  const result = applySportApiFixtureStats(match, fixture, {
    available: true, values: { home: { shotsOnTarget: 5 }, away: { shotsOnTarget: 2 } }
  }, "same");
  assert.equal(result.suppliedFields, 1);
  assert.equal(match.teams[0].shotsOnTarget, 0);
  assert.equal(match.teams[1].shotsOnTarget, 2);
});


test("rejects statistics whose documented fixture_id differs from the requested fixture", () => {
  const fixture = { id: 123, home_team: "A", away_team: "B" };
  const match = { home: "A", away: "B", teams: [
    { homeAway: "home", shotsOnTarget: null }, { homeAway: "away", shotsOnTarget: null }
  ] };
  const cached = extractSportApiFixtureStats({ fixture_id: 456, available: true, data: {
    home: { shots_on_target: 3 }, away: { shots_on_target: 2 }
  }});
  assert.equal(cached.fixtureId, "456");
  assert.deepEqual(applySportApiFixtureStats(match, fixture, cached), {
    suppliedFields: 0, suppliedSot: false, rejected: "fixture_id_mismatch"
  });
  assert.equal(match.teams[0].shotsOnTarget, null);
});

test("SportAPI numeric parser rejects blank and malformed values while preserving explicit zero", () => {
  const parsed = extractSportApiFixtureStats({ available: true, data: {
    home: { shots_on_target: " ", corners: "3abc", total_shots: "0" },
    away: { shots_on_target: "2,5" }
  }});
  assert.equal(parsed.values.home.shotsOnTarget, null);
  assert.equal(parsed.values.home.corners, null);
  assert.equal(parsed.values.home.totalShots, 0);
  assert.equal(parsed.values.away.shotsOnTarget, 2.5);
});

test("SportAPI parser rejects all invalid numeric inputs and preserves zero percentages", () => {
  for (const raw of [null, undefined, "", " ", "N/A", "-", "abc", "3abc", NaN, Infinity, -Infinity, -1, {}, []]) {
    const result = extractSportApiFixtureStats({ available: true, data: {
      home: { shots_on_target: raw }, away: { shots_on_target: 0 }
    }});
    assert.equal(result.values.home.shotsOnTarget, null, String(raw));
    assert.equal(result.values.away.shotsOnTarget, 0);
  }
  const pct = extractSportApiFixtureStats({ available: true, data: {
    home: { ball_possession: "0%" }, away: { ball_possession: "12,5%" }
  }});
  assert.equal(pct.values.home.possession, 0);
  assert.equal(pct.values.away.possession, 12.5);
});

test("SportAPI merger preserves existing values and fills only missing fields with valid zero", () => {
  const fixture = { id: "m1", home_team: "A", away_team: "B" };
  const match = { home: "A", away: "B", teams: [
    { homeAway: "home", shotsOnTarget: 2, corners: 0, possession: null },
    { homeAway: "away", shotsOnTarget: null, corners: 4, possession: null }
  ]};
  const result = applySportApiFixtureStats(match, fixture, {
    available: true, values: {
      home: { shotsOnTarget: 9, corners: 7, possession: "0%" },
      away: { shotsOnTarget: "0", corners: null, possession: "N/A" }
    }
  }, "same");
  assert.equal(match.teams[0].shotsOnTarget, 2);
  assert.equal(match.teams[0].corners, 0);
  assert.equal(match.teams[0].possession, 0);
  assert.equal(match.teams[1].shotsOnTarget, 0);
  assert.equal(match.teams[1].corners, 4);
  assert.equal(match.teams[1].possession, null);
  assert.equal(result.suppliedSot, true);
});


test("SportAPI unavailable cache entries never apply values or fabricate zero", () => {
  const fixture = { id: "m2", home_team: "A", away_team: "B" };
  const match = { home: "A", away: "B", teams: [
    { homeAway: "home", shotsOnTarget: null }, { homeAway: "away", shotsOnTarget: null }
  ] };
  for (const cached of [
    { available: false, values: null },
    { available: false, values: { home: { shotsOnTarget: 0 }, away: { shotsOnTarget: 3 } } },
    { available: undefined, values: { home: { shotsOnTarget: 0 }, away: { shotsOnTarget: 3 } } }
  ]) {
    const result = applySportApiFixtureStats(match, fixture, cached, "same");
    assert.equal(result.suppliedFields, 0);
    assert.equal(result.rejected, "stats_unavailable");
    assert.equal(match.teams[0].shotsOnTarget, null);
    assert.equal(match.teams[1].shotsOnTarget, null);
  }
});

test("SportAPI cache freshness rejects unavailable, invalid-time and expired entries", () => {
  const now = 100000;
  const ttl = 300000;
  assert.equal(isSportApiStatsCacheFresh({ available: true, at: now - 1 }, now, ttl), true);
  assert.equal(isSportApiStatsCacheFresh({ available: true, at: now - ttl }, now, ttl), false);
  assert.equal(isSportApiStatsCacheFresh({ available: true, at: now + 1 }, now, ttl), false);
  assert.equal(isSportApiStatsCacheFresh({ available: false, at: now, values: null }, now, ttl), false);
  assert.equal(isSportApiStatsCacheEntryFresh({ available: false, at: now, values: null }, now, ttl), true);
  assert.equal(isSportApiStatsCacheEntryFresh({ available: false, at: now - ttl, values: null }, now, ttl), false);
  assert.equal(isSportApiStatsCacheFresh({ available: false, at: now, values: { home: { shotsOnTarget: 0 } } }, now, ttl), false);
  assert.equal(isSportApiStatsCacheFresh({ available: true, at: NaN }, now, ttl), false);
  assert.equal(isSportApiStatsCacheFresh(null, now, ttl), false);
});

test("does not apply SportAPI cache unless available is exactly true", () => {
  const fixture = { id: 8, home_team: "A", away_team: "B" };
  for (const available of [false, undefined, null, 1, "true"]) {
    const match = { home: "A", away: "B", teams: [
      { homeAway: "home", shotsOnTarget: null }, { homeAway: "away", shotsOnTarget: null }
    ] };
    const result = applySportApiFixtureStats(match, fixture, {
      available, values: { home: { shotsOnTarget: 0 }, away: { shotsOnTarget: 4 } }
    }, "same");
    assert.equal(result.suppliedFields, 0);
    assert.equal(match.teams[0].shotsOnTarget, null);
    assert.equal(match.teams[1].shotsOnTarget, null);
  }
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeSoccerDataTeamName,
  extractSoccerDataLiveStats,
  applySoccerDataLiveStats,
  hasMissingSoccerDataStats,
  shouldRefreshSoccerDataStatsCache,
  selectNextSoccerDataFixture
} = require("./soccer-data-live-stats");

test("normalizes accents and common club suffixes", () => {
  assert.equal(normalizeSoccerDataTeamName("Benevento Calcio FC"), "benevento calcio");
});

test("extracts live cumulative stats and preserves real zero values", () => {
  const result = extractSoccerDataLiveStats({
    data: {
      match_id: "match_test123",
      meta: { match_status: "second_half", elapsed_minutes: 67, home_goals: 1, away_goals: 0 },
      stats: {
        shots_on_target: { all: { home: 4, away: 0 } },
        expected_goals: { all: { home: 1.21, away: null } },
        corner_kicks: { all: { home: 5, away: 2 } },
        ball_possession: { all: { home: 61, away: 39 } }
      }
    }
  });

  assert.equal(result.matchId, "match_test123");
  assert.equal(result.elapsedMinutes, 67);
  assert.deepEqual(result.home, { shotsOnTarget: 4, corners: 5, possession: 61, xG: 1.21 });
  assert.deepEqual(result.away, { shotsOnTarget: 0, corners: 2, possession: 39 });
});

test("returns null when the provider has no stats object", () => {
  assert.equal(extractSoccerDataLiveStats({ data: { match_id: "match_x" } }), null);
});

test("fills only missing values and handles reversed fixture orientation", () => {
  const match = {
    home: "Padova",
    away: "Benevento",
    statsSource: "SportScore",
    statsAvailable: true,
    teams: [
      { team: "Padova", homeAway: "home", shotsOnTarget: null, corners: 1 },
      { team: "Benevento", homeAway: "away", shotsOnTarget: 2, corners: null }
    ]
  };
  const fixture = { home_team: { name: "Benevento" }, away_team: { name: "Padova" } };
  const stats = {
    home: { shotsOnTarget: 5, corners: 7 },
    away: { shotsOnTarget: 3, corners: 4 }
  };

  const result = applySoccerDataLiveStats(match, fixture, stats);
  assert.deepEqual(result, { suppliedFields: 2, suppliedSot: true });
  assert.equal(match.teams[0].shotsOnTarget, 3);
  assert.equal(match.teams[0].corners, 1);
  assert.equal(match.teams[1].shotsOnTarget, 2);
  assert.equal(match.teams[1].corners, 7);
  assert.equal(match.statsSource, "SportScore+SoccerData");
});

test("does not apply stats to a non-matching fixture", () => {
  const match = { home: "A", away: "B", teams: [{}, {}] };
  const fixture = { home_team: { name: "C" }, away_team: { name: "D" } };
  const stats = { home: { shotsOnTarget: 1 }, away: { shotsOnTarget: 2 } };
  assert.deepEqual(applySoccerDataLiveStats(match, fixture, stats), { suppliedFields: 0, suppliedSot: false });
});

test("retries missing or empty stats after the cache freshness window", () => {
  const ttl = 10 * 60 * 1000;
  assert.equal(shouldRefreshSoccerDataStatsCache(null, 1000, ttl), true);
  assert.equal(shouldRefreshSoccerDataStatsCache({ at: 500, stats: null }, 1000, ttl), true);
  assert.equal(shouldRefreshSoccerDataStatsCache({ at: 500, stats: { home: {}, away: {} } }, 1000, ttl), true);
  assert.equal(shouldRefreshSoccerDataStatsCache({
    at: 500, stats: { home: { possession: 55 }, away: {} }
  }, 1000, ttl), false);
  assert.equal(shouldRefreshSoccerDataStatsCache({
    at: 500, stats: { home: { possession: 55 }, away: {} }
  }, 500 + ttl, ttl), true);
});

test("requests provider stats when SOT exists but other metrics are missing", () => {
  const match = {
    teams: [
      { shotsOnTarget: 3, corners: 4, xG: null },
      { shotsOnTarget: 2, corners: 1, xG: null }
    ]
  };
  assert.equal(hasMissingSoccerDataStats(match), true);
});

test("does not request provider stats when every supported metric is already present", () => {
  const fields = [
    "shotsOnTarget", "totalShots", "shotsOffTarget", "blockedShots",
    "shotsInBox", "shotsOutsideBox", "bigChances", "corners",
    "possession", "xG", "finalThirdEntries"
  ];
  const teams = Array.from({ length: 2 }, () =>
    Object.fromEntries(fields.map(field => [field, 0]))
  );
  assert.equal(hasMissingSoccerDataStats({ teams }), false);
});

test("rotates eligible fixtures fairly after an empty or incomplete provider response", () => {
  const items = ["101", "102", "103"].map(id => ({ fixture: { id } }));
  assert.equal(selectNextSoccerDataFixture(items, "").fixture.id, "101");
  assert.equal(selectNextSoccerDataFixture(items, "101").fixture.id, "102");
  assert.equal(selectNextSoccerDataFixture(items, "102").fixture.id, "103");
  assert.equal(selectNextSoccerDataFixture(items, "103").fixture.id, "101");
  assert.equal(selectNextSoccerDataFixture([], "103"), null);
});

test("normalizes women suffixes even when provider omits a separating space", () => {
  assert.equal(
    normalizeSoccerDataTeamName("Altach/VorderlandWomen"),
    normalizeSoccerDataTeamName("Altach/Vorderland Women")
  );
});


test("keeps women's team identity distinct from men's teams", () => {
  assert.notEqual(normalizeSoccerDataTeamName("Arsenal Women"), normalizeSoccerDataTeamName("Arsenal"));
  assert.equal(normalizeSoccerDataTeamName("Arsenal Ladies"), normalizeSoccerDataTeamName("Arsenal Women"));
});

test("normalizes numeric provider match IDs and rejects stats for a different fixture", () => {
  const stats = extractSoccerDataLiveStats({ data: { match_id: 123, stats: { shots_on_target: { all: { home: 2, away: 1 } } } } });
  assert.equal(stats.matchId, "123");
  const match = { home: "A", away: "B", teams: [{ shotsOnTarget: null }, { shotsOnTarget: null }] };
  const fixture = { id: "456", home_team: { name: "A" }, away_team: { name: "B" } };
  assert.deepEqual(applySoccerDataLiveStats(match, fixture, stats), {
    suppliedFields: 0, suppliedSot: false, rejected: "fixture_id_mismatch"
  });
  assert.equal(match.teams[0].shotsOnTarget, null);
});

test("Soccer Data numeric parser rejects blank and malformed values while preserving explicit zero", () => {
  const parsed = extractSoccerDataLiveStats({ data: { stats: {
    shots_on_target: { all: { home: " ", away: "0" } },
    corner_kicks: { all: { home: "3abc", away: "2" } }
  }}});
  assert.deepEqual(parsed.home, {});
  assert.deepEqual(parsed.away, { shotsOnTarget: 0, corners: 2 });
});

test("Soccer Data parser rejects invalid raw values and preserves explicit zero", () => {
  for (const raw of [null, undefined, "", " ", "N/A", "-", "abc", "3abc", NaN, Infinity, -Infinity, -1, {}, []]) {
    const result = extractSoccerDataLiveStats({ data: { stats: {
      shots_on_target: { all: { home: raw, away: 0 } }
    }}});
    assert.equal(result?.home?.shotsOnTarget, undefined, String(raw));
    assert.equal(result?.away?.shotsOnTarget, 0);
  }
  const pct = extractSoccerDataLiveStats({ data: { stats: {
    ball_possession: { all: { home: "0%", away: "12,5%" } }
  }}});
  assert.equal(pct.home.possession, 0);
  assert.equal(pct.away.possession, 12.5);
});

test("Soccer Data merger preserves existing values and fills only missing fields with valid zero", () => {
  const match = { home: "A", away: "B", teams: [
    { homeAway: "home", shotsOnTarget: 2, corners: 0, possession: null },
    { homeAway: "away", shotsOnTarget: null, corners: 4, possession: null }
  ]};
  const fixture = { id: "m1", home_team: { name: "A" }, away_team: { name: "B" } };
  const result = applySoccerDataLiveStats(match, fixture, {
    home: { shotsOnTarget: 9, corners: 7, possession: "0%" },
    away: { shotsOnTarget: "0", corners: null, possession: "N/A" }
  });
  assert.equal(match.teams[0].shotsOnTarget, 2);
  assert.equal(match.teams[0].corners, 0);
  assert.equal(match.teams[0].possession, 0);
  assert.equal(match.teams[1].shotsOnTarget, 0);
  assert.equal(match.teams[1].corners, 4);
  assert.equal(match.teams[1].possession, null);
  assert.equal(result.suppliedSot, true);
});

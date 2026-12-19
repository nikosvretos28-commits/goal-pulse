"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeGoalApiTeamName,
  extractGoalApiLiveFixtures,
  extractGoalApiFixtureStats,
  describeGoalApiFixtureStatsPayload,
  matchGoalApiFixture,
  isGoalApiStatsCacheFresh,
  setGoalApiStatsCacheEntry,
  countGoalApiStatsCached,
  applyGoalApiFixtureStats,
  getGoalApiRetryDelayMs
} = require("./goal-api-live-stats");

test("normalizes accents, numeric club prefixes, federation suffixes and gender labels", () => {
  assert.equal(normalizeGoalApiTeamName("FC Zürich"), "zurich");
  assert.equal(normalizeGoalApiTeamName("Altach Women"), "altach women");
  assert.equal(normalizeGoalApiTeamName("1. FC Magdeburg"), "magdeburg");
  assert.equal(normalizeGoalApiTeamName("KF Drenica Skenderaj"), "drenica skenderaj");
  assert.equal(normalizeGoalApiTeamName("The New Saints"), "new saints");
});

test("extracts GOAL API live fixtures from the documented envelope", () => {
  const fixtures = [{ id: "fixture-1", homeTeam: { name: "Home" }, awayTeam: { name: "Away" } }];
  assert.deepEqual(extractGoalApiLiveFixtures({ data: fixtures }), fixtures);
  assert.deepEqual(extractGoalApiLiveFixtures({ data: { fixtures } }), fixtures);
  assert.deepEqual(extractGoalApiLiveFixtures({ data: null }), []);
});

test("extracts exact match statistics and preserves numeric zero", () => {
  const stats = extractGoalApiFixtureStats({ data: { match: { fullTime: [
    { type: "Shots on Target", home: 0, away: 3 },
    { type: "Total Shots", home: 7, away: 9 },
    { type: "Ball Possession", home: "54%", away: "46%" },
    { type: "Attacks", home: 62, away: 48 },
    { type: "Dangerous Attacks", home: 31, away: 19 },
    { type: "Shots Inside Box", home: 4, away: 2 },
    { type: "Big Chances", home: 2, away: 1 },
    { type: "Expected Goals", home: 1.4, away: 0.8 }
  ] } } });
  assert.deepEqual(stats, {
    home: { shotsOnTarget: 0, totalShots: 7, possession: 54, attacks: 62, dangerousAttacks: 31, shotsInBox: 4, bigChances: 2, xG: 1.4 },
    away: { shotsOnTarget: 3, totalShots: 9, possession: 46, attacks: 48, dangerousAttacks: 19, shotsInBox: 2, bigChances: 1, xG: 0.8 }
  });
  assert.equal(extractGoalApiFixtureStats({ data: { match: { fullTime: [] } } }), null);
});

test("matches only unique home-away pairs and rejects ambiguous matches", () => {
  const fixture = { id: "1", homeTeam: { name: "FC Zürich" }, awayTeam: { name: "Basel" } };
  assert.equal(matchGoalApiFixture({ home: "Zurich", away: "Basel" }, [fixture]).fixture, fixture);
  assert.equal(matchGoalApiFixture({ home: "Zurich", away: "Basel" }, [fixture, { ...fixture, id: "2" }]).ambiguous, true);
});

test("fills only missing values and correctly reverses provider orientation", () => {
  const match = {
    home: "Basel", away: "Zurich", statsSource: "SportScore",
    teams: [
      { homeAway: "home", shotsOnTarget: null, corners: 1 },
      { homeAway: "away", shotsOnTarget: 2, corners: null }
    ]
  };
  const fixture = { id: "1", homeTeam: { name: "Zurich" }, awayTeam: { name: "Basel" } };
  const stats = {
    home: { shotsOnTarget: 5, corners: 4 },
    away: { shotsOnTarget: 3, corners: 7 }
  };
  assert.deepEqual(applyGoalApiFixtureStats(match, fixture, stats), { suppliedFields: 2, suppliedSot: true });
  assert.equal(match.teams[0].shotsOnTarget, 3);
  assert.equal(match.teams[0].corners, 1);
  assert.equal(match.teams[1].shotsOnTarget, 2);
  assert.equal(match.teams[1].corners, 4);
  assert.equal(match.statsSource, "SportScore+GOALAPI");
});

test("does not turn absent SOT into zero or overwrite an existing verified zero", () => {
  const match = { home: "A", away: "B", teams: [{ shotsOnTarget: 0 }, { shotsOnTarget: null }] };
  const fixture = { id: "1", homeTeam: { name: "A" }, awayTeam: { name: "B" } };
  const stats = { home: {}, away: { corners: 3 } };
  assert.deepEqual(applyGoalApiFixtureStats(match, fixture, stats), { suppliedFields: 1, suppliedSot: false });
  assert.equal(match.teams[0].shotsOnTarget, 0);
  assert.equal(match.teams[1].shotsOnTarget, null);
});

test("honours Retry-After seconds and uses capped exponential backoff", () => {
  assert.equal(getGoalApiRetryDelayMs("30", 1), 30000);
  assert.equal(getGoalApiRetryDelayMs("", 1), 60000);
  assert.equal(getGoalApiRetryDelayMs("", 3), 240000);
  assert.equal(getGoalApiRetryDelayMs("", 20), 900000);
});

test("extracts stats from alternate documented-envelope placements and row aliases", () => {
  const payload = { data: { statistics: [
    { stat_name: "Shots on Target", home_value: "4", away_value: "2" },
    { stat_type: "corners", home_value: "3", away_value: "1" }
  ] } };
  assert.deepEqual(extractGoalApiFixtureStats(payload), {
    home: { shotsOnTarget: 4, corners: 3 },
    away: { shotsOnTarget: 2, corners: 1 }
  });
  assert.equal(describeGoalApiFixtureStatsPayload(payload).statsPath, "data.statistics");
  assert.deepEqual(extractGoalApiFixtureStats({ data: { stats: [] } }), null);
});

test("normalizes repeated whitespace in exact SOT labels", () => {
  const stats = extractGoalApiFixtureStats({ data: { match: { fullTime: [
    { type: "On   Target", home: 4, away: 2 }
  ] } } });
  assert.equal(stats.home.shotsOnTarget, 4);
  assert.equal(stats.away.shotsOnTarget, 2);
});


test("keeps women's team identity distinct from the men's team", () => {
  assert.notEqual(normalizeGoalApiTeamName("Arsenal Women"), normalizeGoalApiTeamName("Arsenal"));
  assert.equal(normalizeGoalApiTeamName("Arsenal Ladies"), normalizeGoalApiTeamName("Arsenal Women"));
});

test("GOAL API numeric parser rejects blank and malformed values while preserving explicit zero", () => {
  const parsed = extractGoalApiFixtureStats({ data: { stats: [
    { type: "shots on target", home: " ", away: "0" },
    { type: "corners", home: "3abc", away: "2" }
  ]}});
  assert.equal(parsed.home.shotsOnTarget, undefined);
  assert.equal(parsed.away.shotsOnTarget, 0);
  assert.equal(parsed.home.corners, undefined);
  assert.equal(parsed.away.corners, 2);
});

test("GOAL API parser rejects invalid raw values and preserves zero/percentage values", () => {
  for (const raw of [null, undefined, "", " ", "N/A", "-", "abc", "3abc", NaN, Infinity, -Infinity, -1, {}, []]) {
    const result = extractGoalApiFixtureStats({ data: { match: { fullTime: [
      { type: "Shots on Target", home: raw, away: 0 }
    ]}}});
    assert.equal(result?.home?.shotsOnTarget, undefined, String(raw));
    assert.equal(result?.away?.shotsOnTarget, 0);
  }
  const pct = extractGoalApiFixtureStats({ data: { match: { fullTime: [
    { type: "Ball Possession", home: "0%", away: "12,5%" }
  ]}}});
  assert.equal(pct.home.possession, 0);
  assert.equal(pct.away.possession, 12.5);
});

test("GOAL API merger preserves existing zero/nonzero values and only fills null with explicit zero", () => {
  const match = { home: "A", away: "B", teams: [
    { homeAway: "home", shotsOnTarget: 2, corners: 0, possession: null },
    { homeAway: "away", shotsOnTarget: null, corners: 4, possession: null }
  ]};
  const fixture = { id: "m1", homeTeam: { name: "A" }, awayTeam: { name: "B" } };
  const result = applyGoalApiFixtureStats(match, fixture, {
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

test("matches GOAL API fixtures only when available competition and kickoff metadata are compatible", () => {
  const base = {
    id: "cup-1", homeTeam: { name: "A" }, awayTeam: { name: "B" },
    competition: { name: "National Cup" }, kickoff: "2026-12-14T18:00:00Z"
  };
  const match = { home: "A", away: "B", competition: "National Cup", kickoff: "2026-12-14T19:00:00Z" };
  assert.equal(matchGoalApiFixture(match, [base]).fixture, base);
  assert.equal(matchGoalApiFixture(match, [{ ...base, competition: "League" }]).fixture, null);
  assert.equal(matchGoalApiFixture(match, [{ ...base, kickoff: "2026-12-15T08:00:00Z" }]).fixture, null);
  assert.equal(matchGoalApiFixture({ home: "A", away: "B" }, [{ ...base, competition: undefined, kickoff: undefined }]).fixture.id, "cup-1");
});


test("matches documented GOAL API kickoffUtc metadata", () => {
  const fixture = {
    id: "utc-1",
    homeTeam: { name: "A" },
    awayTeam: { name: "B" },
    league: { name: "League" },
    kickoffUtc: "2026-12-19T08:00:00.000Z",
    matchStatus: "2H"
  };
  const result = matchGoalApiFixture(
    { home: "A", away: "B", competition: "League", kickoff: "2026-12-19T09:00:00.000Z" },
    [fixture]
  );
  assert.equal(result.fixture, fixture);
  assert.equal(result.ambiguous, false);
});

test("keeps ambiguous GOAL API candidates ambiguous after optional metadata filtering", () => {
  const first = { id: "1", homeTeam: "A", awayTeam: "B", competition: "League", kickoff: "2026-12-14T18:00:00Z" };
  const second = { id: "2", homeTeam: "A", awayTeam: "B", competition: "League", kickoff: "2026-12-14T19:00:00Z" };
  const result = matchGoalApiFixture({ home: "A", away: "B", competition: "League" }, [first, second]);
  assert.deepEqual(result, { fixture: null, ambiguous: true });
});

test("GOAL API cache freshness requires non-null stats and an unexpired valid timestamp", () => {
  const now = 1000000, ttl = 180000;
  assert.equal(isGoalApiStatsCacheFresh({ at: now - 1, stats: { home: { shotsOnTarget: 0 }, away: {} } }, now, ttl), true);
  assert.equal(isGoalApiStatsCacheFresh({ at: now, stats: null }, now, ttl), false);
  assert.equal(isGoalApiStatsCacheFresh({ at: NaN, stats: { home: {}, away: { corners: 1 } } }, now, ttl), false);
  assert.equal(isGoalApiStatsCacheFresh({ at: now - ttl, stats: { home: {}, away: { corners: 1 } } }, now, ttl), false);
});


test("GOAL API cache cycle deletes null results, then caches and counts later valid stats", () => {
  const cache = new Map();
  const fixtureId = "fixture-cycle-1";

  assert.equal(setGoalApiStatsCacheEntry(cache, fixtureId, null, 1000), false);
  assert.equal(cache.has(fixtureId), false);
  assert.equal(countGoalApiStatsCached(cache), 0);

  const stats = { home: { shotsOnTarget: 0, corners: 3 }, away: { shotsOnTarget: 2 } };
  assert.equal(setGoalApiStatsCacheEntry(cache, fixtureId, stats, 181000), true);
  assert.equal(cache.has(fixtureId), true);
  assert.deepEqual(cache.get(fixtureId), { at: 181000, stats });
  assert.equal(countGoalApiStatsCached(cache), 1);
  assert.equal(isGoalApiStatsCacheFresh(cache.get(fixtureId), 181001, 180000), true);

  const match = {
    home: "A", away: "B",
    teams: [
      { homeAway: "home", shotsOnTarget: null, corners: 9, possession: null },
      { homeAway: "away", shotsOnTarget: null, corners: null, possession: null }
    ]
  };
  const fixture = { id: fixtureId, homeTeam: "A", awayTeam: "B" };
  const applied = applyGoalApiFixtureStats(match, fixture, cache.get(fixtureId).stats);
  assert.equal(applied.suppliedSot, true);
  assert.equal(match.teams[0].shotsOnTarget, 0);
  assert.equal(match.teams[0].corners, 9);
  assert.equal(match.teams[1].shotsOnTarget, 2);
  assert.equal(match.teams[1].corners, null);
  assert.equal(match.teams[0].possession, null);
  assert.equal(countGoalApiStatsCached(cache), 1);

  assert.equal(setGoalApiStatsCacheEntry(cache, fixtureId, null, 182000), false);
  assert.equal(countGoalApiStatsCached(cache), 0);
});


test("normalizes accented competition names without dropping ordinary letters", () => {
  const fixture = {
    id: "copa-1",
    homeTeam: { name: "A" },
    awayTeam: { name: "B" },
    competition: "Copa Sao Paulo"
  };
  const result = matchGoalApiFixture(
    { home: "A", away: "B", competition: "Copa São Paulo" },
    [fixture]
  );
  assert.equal(result.fixture, fixture);
  assert.equal(result.ambiguous, false);
});

test("parses numeric-string kickoff timestamps and enforces the existing eight-hour window", () => {
  const kickoff = Date.parse("2026-12-14T18:00:00Z");
  const fixture = {
    id: "numeric-kickoff-1",
    homeTeam: { name: "A" },
    awayTeam: { name: "B" },
    kickoff: new Date(kickoff + 12 * 60 * 60 * 1000).toISOString()
  };
  const result = matchGoalApiFixture(
    { home: "A", away: "B", kickoff: String(kickoff) },
    [fixture]
  );
  assert.equal(result.fixture, null);
  assert.equal(result.ambiguous, false);
});

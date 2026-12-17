"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateFixture, filterHistoryAsOf, MIN_SAMPLE } = require("../preview/pregame/pregame-domain");

function historyFor({ homeRate = 0.8, awayRate = 0.8, homeGoals = 2, awayGoals = 2, count = 10 } = {}) {
  const rows = [];
  for (let i = 0; i < count; i++) {
    const homeOver = i < Math.round(count * homeRate);
    const awayOver = i < Math.round(count * awayRate);
    rows.push({
      id: "h" + i, state: "post", date: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
      home: { name: "Home FC", score: homeOver ? homeGoals : 1 },
      away: { name: "Other " + i, score: homeOver ? 1 : 0 }
    });
    rows.push({
      id: "a" + i, state: "post", date: new Date(Date.UTC(2026, 1, i + 1)).toISOString(),
      home: { name: "Other Away " + i, score: awayOver ? 1 : 0 },
      away: { name: "Away FC", score: awayOver ? awayGoals : 1 }
    });
  }
  return rows;
}
const meta = { source: "ESPN public scoreboard", fetchedAt: "2026-12-15T05:00:00.000Z", partial: false, stale: false };
const kickoffAt = "2026-12-15T18:00:00.000Z";
const now = Date.parse("2026-12-15T06:00:00.000Z");

test("Pregame keeps first-half rates informational below six HT samples while retaining the 6+6 proposal gate", () => {
  const rows = historyFor({ count: 5 }).map(match => ({
    ...match,
    halfTime: { home: 1, away: 0 }
  }));
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: rows, historyMeta: meta, now });
  assert.equal(result.status, "no_pick");
  assert.equal(result.reason, "insufficient_venue_sample");
  assert.equal(result.homeStats.firstHalfSample, 5);
  assert.equal(result.awayStats.firstHalfSample, 5);
  assert.equal(result.homeStats.firstHalfOver05, 1);
  assert.equal(result.awayStats.firstHalfOver05, 1);
});

test("Pregame policy requires six verified home and away venue matches", () => {
  assert.equal(MIN_SAMPLE, 6);
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: historyFor({ count: 5 }), historyMeta: meta, now });
  assert.equal(result.status, "no_pick");
  assert.equal(result.reason, "insufficient_venue_sample");
  const boundary = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: historyFor({ count: 6 }), historyMeta: meta, now });
  assert.equal(boundary.homeStats.sample, 6);
  assert.equal(boundary.awayStats.sample, 6);
  assert.equal(boundary.status, "selected");
});

test("Pregame Over 1.5 exposes observed rates without a minimum percentage cutoff", () => {
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: historyFor({ homeRate: 0.8, awayRate: 0.8 }), historyMeta: meta, now });
  assert.equal(result.primaryMarketId, "full_time_over_1_5");
  assert.equal(result.homeStats.sample, 10);
  assert.equal(result.awayStats.sample, 10);
});

test("Pregame selects a supported market below 70% and exposes its observed rate", () => {
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: historyFor({ homeRate: 0.9, awayRate: 0.6 }), historyMeta: meta, now });
  assert.equal(result.status, "selected");
  assert.equal(result.primaryMarketId, "full_time_over_1_5");
  assert.equal(result.primary.supportRate, 0.6);
  assert.equal(result.homeStats.sample, 10);
  assert.equal(result.awayStats.sample, 10);
});

test("Pregame BTTS requires both teams to score and concede in their own venue samples", () => {
  const rows = [];
  for (let i = 0; i < 10; i++) {
    rows.push({ id: "h" + i, state: "post", date: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
      home: { name: "Home FC", score: 2 }, away: { name: "Opponent " + i, score: 1 } });
    rows.push({ id: "a" + i, state: "post", date: new Date(Date.UTC(2026, 1, i + 1)).toISOString(),
      home: { name: "Opponent Away " + i, score: 1 }, away: { name: "Away FC", score: 2 } });
  }
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: rows, historyMeta: meta, now });
  const btts = result.candidates.find(row => row.marketId === "both_teams_to_score");
  assert.ok(btts, "BTTS should qualify when all four independent scoring/conceding rates pass");
  assert.equal(btts.evidence.length, 4);
});

test("Pregame excludes partial, stale, expired, and unverified history", () => {
  const history = historyFor();
  for (const change of [{ partial: true }, { stale: true }, { source: "unknown" }, { fetchedAt: "2026-12-13T00:00:00.000Z" }]) {
    const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history, historyMeta: { ...meta, ...change }, now });
    assert.equal(result.status, "no_pick");
  }
});

test("Pregame history is strictly pre-kickoff, finished, scored, and deduplicated", () => {
  const rows = historyFor();
  rows.push({ id: "after", state: "post", date: "2026-12-15T19:00:00.000Z", home: { name: "Home FC", score: 4 }, away: { name: "X", score: 4 } });
  rows.push({ id: "live", state: "in", date: "2026-12-15T10:00:00.000Z", home: { name: "Home FC", score: 0 }, away: { name: "Y", score: 0 } });
  rows.push({ id: "bad", state: "post", date: "2026-12-15T10:00:00.000Z", home: { name: "Home FC", score: null }, away: { name: "Z", score: 0 } });
  rows.push({ ...rows[0] });
  const result = filterHistoryAsOf(rows, kickoffAt);
  assert.equal(result.some(row => row.id === "after" || row.id === "live" || row.id === "bad"), false);
  assert.equal(result.filter(row => row.id === "h0").length, 1);
});

test("First-half Over 0.5 remains unavailable without verified first-half data", () => {
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: historyFor(), historyMeta: meta, now });
  assert.equal(result.candidates.some(row => row.marketId === "first_half_over_0_5"), false);
});

test("Top Trends context exposes venue form, clean sheets, scoring droughts, 2+ goals, totals, BTTS and H2H", () => {
  const { buildTrendContext } = require("../preview/pregame/pregame-domain");
  const rows = [];
  for (let i = 0; i < 6; i++) {
    rows.push({ id: "home" + i, state: "post", date: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
      home: { name: "Home FC", score: 2 }, away: { name: "Away FC", score: 1 } });
    rows.push({ id: "away" + i, state: "post", date: new Date(Date.UTC(2026, 1, i + 1)).toISOString(),
      home: { name: "Other " + i, score: 2 }, away: { name: "Away FC", score: 2 } });
  }
  const context = buildTrendContext(rows, "Home FC", "Away FC");
  assert.equal(context.home.lastSix.wins, 6);
  assert.equal(context.home.lastSix.scoredTwoPlus, 6);
  assert.equal(context.away.lastSix.concededTwoPlus, 6);
  assert.equal(context.headToHead.sample, 6);
  assert.equal(context.headToHead.btts, 6);
  assert.equal(context.firstHalf.available, false);
});

test("Pregame team-name normalization treats dotted club suffixes like their plain forms", () => {
  const { normalizeTeam } = require("../preview/pregame/pregame-domain");
  assert.equal(normalizeTeam("Sunderland A.F.C"), normalizeTeam("Sunderland"));
  assert.equal(normalizeTeam("F.C. Köln"), normalizeTeam("Koln"));
  assert.equal(normalizeTeam("Chennaiyin FC"), normalizeTeam("Chennaiyin"));
  // Different clubs must still differ.
  assert.notEqual(normalizeTeam("Manchester City"), normalizeTeam("Manchester United"));
  assert.notEqual(normalizeTeam("Sporting Club Delhi"), normalizeTeam("Delhi"));
});

test("Pregame uses history recorded under a dotted spelling of the same club", () => {
  const rows = historyFor({ count: 8 }).map(match => ({
    ...match,
    home: { ...match.home, name: match.home.name === "Home FC" ? "Home A.F.C" : match.home.name }
  }));
  const result = evaluateFixture({ home: "Home", away: "Away FC", kickoffAt, history: rows, historyMeta: meta, now });
  assert.equal(result.homeStats.sample, 8, "dotted spelling must not lose the home venue sample");
  assert.equal(result.status, "selected");
});

test("Pregame explains an insufficient venue sample with counts and possible other spellings", () => {
  const rows = historyFor({ count: 3 }).map(match => ({
    ...match,
    home: { ...match.home, name: match.home.name === "Home FC" ? "Home Town United" : match.home.name }
  }));
  const result = evaluateFixture({ home: "Home Town", away: "Away FC", kickoffAt, history: rows, historyMeta: meta, now });
  assert.equal(result.reason, "insufficient_venue_sample");
  assert.equal(result.diagnostics.home.anyVenue, 0);
  assert.equal(result.diagnostics.home.possibleOtherSpellings[0].name, "Home Town United");
  assert.equal(result.diagnostics.away.anyVenue, 3 + 0);
});

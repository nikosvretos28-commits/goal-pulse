"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateFixture } = require("../preview/pregame/pregame-domain");

const kickoff = "2026-12-17T20:00:00.000Z";
const now = Date.parse("2026-12-17T10:00:00.000Z");
function rows(withHalfTime = 6) {
  const out = [];
  for (let i = 0; i < 10; i++) {
    out.push({
      id: "home-" + i, date: new Date(now - (i + 1) * 86400000).toISOString(), state: "post",
      home: { name: "Home FC", score: 2 }, away: { name: "Opponent H " + i, score: 0 },
      ...(i < withHalfTime ? { halfTime: { home: 1, away: 0 } } : {})
    });
    out.push({
      id: "away-" + i, date: new Date(now - (i + 1) * 86400000).toISOString(), state: "post",
      home: { name: "Opponent A " + i, score: 0 }, away: { name: "Away FC", score: 2 },
      ...(i < withHalfTime ? { halfTime: { home: 0, away: 1 } } : {})
    });
  }
  return out;
}
const historyMeta = { source: "ESPN public scoreboard", fetchedAt: "2026-12-17T09:00:00.000Z", partial: false, stale: false };

test("Pregame evaluates First-Half Over 0.5 only from six verified HT results per venue", () => {
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt: kickoff, history: rows(6), historyMeta, now });
  const candidate = result.candidates.find(item => item.marketId === "first_half_over_0_5");
  assert.ok(candidate);
  assert.equal(candidate.supportRate, 1);
  assert.deepEqual(candidate.independentSamples, { homeVenue: 6, awayVenue: 6 });
});

test("Pregame exposes observed First-Half rates below six HT results without qualifying a proposal", () => {
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt: kickoff, history: rows(5), historyMeta, now });
  assert.equal(result.candidates.some(item => item.marketId === "first_half_over_0_5"), false);
  assert.equal(result.homeStats.firstHalfSample, 5);
  assert.equal(result.awayStats.firstHalfSample, 5);
  assert.equal(result.homeStats.firstHalfOver05, 1);
  assert.equal(result.awayStats.firstHalfOver05, 1);
});

test("Pregame matches verified team IDs when provider display names differ", () => {
  const history = [];
  for (let i = 0; i < 6; i++) {
    history.push({
      id: "identity-home-" + i, date: new Date(now - (i + 1) * 86400000).toISOString(), state: "post",
      home: { name: "Different Provider Home Name " + i, teamId: "espn-home-77", score: 2 },
      away: { name: "Opponent Home " + i, teamId: "opponent-home-" + i, score: 0 }
    });
    history.push({
      id: "identity-away-" + i, date: new Date(now - (i + 1) * 86400000).toISOString(), state: "post",
      home: { name: "Opponent Away " + i, teamId: "opponent-away-" + i, score: 0 },
      away: { name: "Different Provider Away Name " + i, teamId: "espn-away-88", score: 2 }
    });
  }
  const result = evaluateFixture({
    home: "Home FC", away: "Away FC", homeTeamId: "espn-home-77", awayTeamId: "espn-away-88",
    kickoffAt: kickoff, history, historyMeta, now
  });
  assert.equal(result.homeStats.sample, 6);
  assert.equal(result.awayStats.sample, 6);
  assert.equal(result.status, "selected");
});


test("Pregame falls back to exact normalized team names when provider IDs differ", () => {
  const history = [];
  for (let i = 0; i < 6; i++) {
    history.push({
      id: "cross-provider-home-" + i, date: new Date(now - (i + 1) * 86400000).toISOString(), state: "post",
      home: { name: "Home FC", teamId: "espn-home-" + i, score: 2 },
      away: { name: "Opponent Home " + i, teamId: "opp-home-" + i, score: 0 }
    });
    history.push({
      id: "cross-provider-away-" + i, date: new Date(now - (i + 1) * 86400000).toISOString(), state: "post",
      home: { name: "Opponent Away " + i, teamId: "opp-away-" + i, score: 0 },
      away: { name: "Away FC", teamId: "espn-away-" + i, score: 2 }
    });
  }
  const result = evaluateFixture({
    home: "Home FC", away: "Away FC", homeTeamId: "pitch-home-999", awayTeamId: "pitch-away-888",
    kickoffAt: kickoff, history, historyMeta, now
  });
  assert.equal(result.homeStats.sample, 6);
  assert.equal(result.awayStats.sample, 6);
  assert.equal(result.status, "selected");
});

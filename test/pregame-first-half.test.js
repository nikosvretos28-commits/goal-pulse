"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateFixture } = require("../preview/pregame/pregame-domain");

const kickoff = "2026-12-17T20:00:00.000Z";
const now = Date.parse("2026-12-17T10:00:00.000Z");
function rows(withHalfTime = 6) {
  const out = [];
  for (let i = 0; i < 6; i++) {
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

test("Pregame does not fabricate First-Half rates when fewer than six HT results exist", () => {
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt: kickoff, history: rows(5), historyMeta, now });
  assert.equal(result.candidates.some(item => item.marketId === "first_half_over_0_5"), false);
  assert.equal(result.homeStats.firstHalfOver05, null);
  assert.equal(result.awayStats.firstHalfOver05, null);
});

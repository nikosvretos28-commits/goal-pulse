"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPregameRuntime, extractFixtures } = require("../pregame-runtime");

const now = new Date("2026-12-15T06:00:00.000Z");
const kickoff = "2026-12-15T08:00:00.000Z";

function scoreboardEvent({ id, date, state, home, away, homeScore, awayScore, source = "ESPN" }) {
  return {
    id, date, _goalMatrixSource: source,
    status: { type: { state, completed: state === "post" } },
    competitions: [{
      status: { type: { state, completed: state === "post" } },
      competitors: [
        { homeAway: "home", team: { displayName: home }, score: homeScore == null ? undefined : String(homeScore) },
        { homeAway: "away", team: { displayName: away }, score: awayScore == null ? undefined : String(awayScore) }
      ]
    }]
  };
}

function historyRows() {
  const rows = [];
  for (let i = 0; i < 8; i++) {
    const date = new Date(now.getTime() - (i + 1) * 86400000).toISOString();
    rows.push({
      id: "h" + i, date, state: "post",
      home: { name: "Home FC", score: 1 },
      away: { name: "Opponent " + i, score: 1 }
    });
    rows.push({
      id: "a" + i, date, state: "post",
      home: { name: "Opponent away " + i, score: 1 },
      away: { name: "Away FC", score: 1 }
    });
  }
  return rows;
}

test("extractFixtures accepts only future, identified pre-match fixtures", () => {
  const payload = { feeds: [{ code: "eng.1", events: [
    scoreboardEvent({ id: "future", date: kickoff, state: "pre", home: "Home FC", away: "Away FC" }),
    scoreboardEvent({ id: "future-alias", date: kickoff, state: "pre", home: "Home FC", away: "Away FC" }),
    scoreboardEvent({ id: "finished", date: "2026-12-14T08:00:00.000Z", state: "post", home: "Home FC", away: "Away FC", homeScore: 1, awayScore: 0 }),
    scoreboardEvent({ id: "unknown", date: kickoff, state: "pre", home: "Unknown FC", away: "Away FC", source: "unknown" })
  ] }] };
  const fixtures = extractFixtures(payload, now.getTime());
  assert.equal(fixtures.length, 2);
  assert.equal(fixtures[0].id, "future");
  assert.equal(fixtures[0].source, "ESPN public scoreboard");
  assert.equal(fixtures.filter(item => item.homeTeam === "Home FC" && item.awayTeam === "Away FC").length, 1,
    "same teams and kickoff must collapse across provider-specific event IDs");
});

test("scan persists one supported proposal with evidence and remains idempotent", async () => {
  const saved = [];
  const store = {
    async saveProposal(input) { saved.push(input); return { created: saved.length === 1 }; },
    async listPendingProposals() { return []; },
    async settleProposal() { throw new Error("not used"); }
  };
  const runtime = createPregameRuntime({
    store,
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [
      scoreboardEvent({ id: "fixture-1", date: kickoff, state: "pre", home: "Home FC", away: "Away FC" })
    ] }] }),
    fetchHistory: async () => ({
      source: "ESPN public scoreboard",
      fetchedAt: now.toISOString(),
      partial: false,
      matches: historyRows()
    })
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.equal(result.summary.fixtures, 1);
  assert.equal(result.summary.selected, 1);
  assert.equal(result.summary.saved, 1);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].fixtureId, "fixture-1");
  assert.equal(saved[0].market, "over_1_5");
  assert.equal(saved[0].source, "ESPN public scoreboard");
  assert.equal(saved[0].evidence.historyMatches, 16);
});

test("settlement requires exact fixture id, verified final state, scores and source", async () => {
  const settled = [];
  const store = {
    async saveProposal() { throw new Error("not used"); },
    async listPendingProposals() {
      return [{ id: 7, fixture_id: "fixture-final", kickoff_at: kickoff }];
    },
    async settleProposal(input) { settled.push(input); return { created: true }; }
  };
  const runtime = createPregameRuntime({
    store,
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [
      scoreboardEvent({ id: "fixture-final", date: kickoff, state: "post", home: "Home FC", away: "Away FC", homeScore: 2, awayScore: 1 })
    ] }] }),
    fetchHistory: async () => ({ matches: [] })
  });
  const result = await runtime.settlePending();
  assert.deepEqual(result, { pending: 1, settled: 1, skipped: 0, failed: 0 });
  assert.equal(settled[0].fixtureId, "fixture-final");
  assert.equal(settled[0].finalScore.home, 2);
  assert.equal(settled[0].source, "ESPN public scoreboard");
});

test("settlement skips final fixtures without a recognized result source", async () => {
  const store = {
    async saveProposal() {},
    async listPendingProposals() { return [{ id: 8, fixture_id: "unverified", kickoff_at: kickoff }]; },
    async settleProposal() { throw new Error("must not settle"); }
  };
  const runtime = createPregameRuntime({
    store,
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [
      scoreboardEvent({ id: "unverified", date: kickoff, state: "post", home: "Home FC", away: "Away FC", homeScore: 2, awayScore: 1, source: "unrecognized provider" })
    ] }] }),
    fetchHistory: async () => ({ matches: [] })
  });
  const result = await runtime.settlePending();
  assert.deepEqual(result, { pending: 1, settled: 0, skipped: 1, failed: 0 });
});

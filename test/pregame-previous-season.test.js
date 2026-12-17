"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateFixture, MIN_SAMPLE, MIN_SUPPORT } = require("../preview/pregame/pregame-domain");
const { createPregameRuntime } = require("../pregame-runtime");

const now = Date.parse("2026-12-15T06:00:00.000Z");
const kickoffAt = "2026-12-15T18:00:00.000Z";
const meta = { source: "ESPN public scoreboard", fetchedAt: "2026-12-15T05:00:00.000Z", partial: false, stale: false };

// n home matches of "Home FC" and n away matches of "Away FC", every one a 2-1 (Over 1.5, Over 2.5, BTTS).
function season(prefix, year, homeCount, awayCount, homeName = "Home FC", awayName = "Away FC") {
  const rows = [];
  for (let i = 0; i < homeCount; i++) {
    rows.push({ id: prefix + "h" + i, state: "post", date: new Date(Date.UTC(year, 8, i + 1)).toISOString(), home: { name: homeName, score: 2 }, away: { name: prefix + " opp " + i, score: 1 } });
  }
  for (let i = 0; i < awayCount; i++) {
    rows.push({ id: prefix + "a" + i, state: "post", date: new Date(Date.UTC(year, 9, i + 1)).toISOString(), home: { name: prefix + " opp away " + i, score: 1 }, away: { name: awayName, score: 2 } });
  }
  return rows;
}

test("previous season completes a venue sample that the current season alone cannot reach", () => {
  const current = season("c", 2026, 5, 3);
  const prior = season("p", 2025, 4, 4);
  const alone = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: current, historyMeta: meta, now });
  assert.equal(alone.reason, "insufficient_venue_sample");
  assert.equal(alone.sampleWindow.previousSeasonStatus, "not_provided");

  const combined = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: current, historyMeta: meta, priorHistory: prior, priorMeta: meta, now });
  assert.equal(combined.status, "selected");
  assert.equal(combined.sampleWindow.mode, "current_plus_previous_season");
  assert.deepEqual(combined.sampleWindow.current, { home: 5, away: 3 });
  assert.deepEqual(combined.sampleWindow.previous, { home: 4, away: 4 });
  assert.equal(combined.homeStats.sample, 9);
  assert.equal(combined.awayStats.sample, 7);
});

test("thresholds are unchanged: still six per venue and 70% observed support", () => {
  assert.equal(MIN_SAMPLE, 6);
  assert.equal(MIN_SUPPORT, 0.70);
  // 5 current + 0 previous at home stays insufficient.
  const stillShort = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: season("c", 2026, 5, 6), historyMeta: meta, priorHistory: season("p", 2025, 0, 6), priorMeta: meta, now });
  assert.equal(stillShort.reason, "insufficient_venue_sample");
  // Enough sample but low support: the previous season never lowers the 70% bar.
  const lowSupport = season("c", 2026, 3, 3).map(m => ({ ...m, home: { ...m.home, score: 0 }, away: { ...m.away, score: 0 } }));
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: lowSupport, historyMeta: meta, priorHistory: season("p", 2025, 4, 4).map(m => ({ ...m, home: { ...m.home, score: 0 }, away: { ...m.away, score: 0 } })), priorMeta: meta, now });
  assert.equal(result.status, "no_pick");
  assert.equal(result.reason, "no_market_passed_policy");
});

test("previous season is ignored when the current season already has enough matches", () => {
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: season("c", 2026, 6, 6), historyMeta: meta, priorHistory: season("p", 2025, 6, 6), priorMeta: meta, now });
  assert.equal(result.sampleWindow.mode, "current_season");
  assert.equal(result.sampleWindow.previousSeasonStatus, "not_needed");
  assert.equal(result.homeStats.sample, 6);
});

test("previous season history must pass the same verification as the current one", () => {
  const current = season("c", 2026, 5, 3);
  const prior = season("p", 2025, 4, 4);
  for (const [change, reason] of [[{ partial: true }, "history_is_partial"], [{ stale: true }, "history_is_stale"], [{ source: "unknown" }, "history_source_unverified"], [{ fetchedAt: "2026-12-13T00:00:00.000Z" }, "history_freshness_unverified_or_expired"]]) {
    const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: current, historyMeta: meta, priorHistory: prior, priorMeta: { ...meta, ...change }, now });
    assert.equal(result.reason, "insufficient_venue_sample");
    assert.equal(result.sampleWindow.previousSeasonStatus, "rejected:" + reason);
    assert.equal(result.homeStats.sample, 5, "rejected previous season must not contribute");
  }
});

test("only finished, scored matches before kickoff count from the previous season too", () => {
  const prior = season("p", 2025, 4, 4);
  prior.push({ id: "future", state: "post", date: "2026-12-16T10:00:00.000Z", home: { name: "Home FC", score: 3 }, away: { name: "X", score: 3 } });
  prior.push({ id: "live", state: "in", date: "2025-12-01T10:00:00.000Z", home: { name: "Home FC", score: 0 }, away: { name: "Y", score: 0 } });
  const result = evaluateFixture({ home: "Home FC", away: "Away FC", kickoffAt, history: season("c", 2026, 5, 3), historyMeta: meta, priorHistory: prior, priorMeta: meta, now });
  assert.equal(result.homeStats.sample, 9);
});

test("runtime requests the previous season only for a competition that needs it, and stores the sample window", async () => {
  const runtimeNow = new Date("2026-12-15T06:00:00.000Z");
  const event = (id, home, away) => ({
    id, date: kickoffAt, _goalMatrixSource: "ESPN",
    status: { type: { state: "pre" } },
    competitions: [{ status: { type: { state: "pre" } }, competitors: [{ homeAway: "home", team: { displayName: home } }, { homeAway: "away", team: { displayName: away } }] }]
  });
  const saved = [];
  const calls = [];
  const runtime = createPregameRuntime({
    store: {
      async saveProposal(input) { saved.push(input); return { created: true }; },
      async listPendingProposals() { return []; },
      async settleProposal() { throw new Error("unused"); }
    },
    clock: () => runtimeNow,
    fetchScoreboard: async () => ({ feeds: [
      { code: "ind.1", events: [event("short", "Home FC", "Away FC")] },
      { code: "eng.1", events: [event("enough", "Other Home", "Other Away")] }
    ] }),
    fetchHistory: async (league, date, options = {}) => {
      calls.push(league + ":" + (options.seasonOffset || 0));
      const fetchedAt = "2026-12-15T05:00:00.000Z";
      if (league === "ind.1") return { source: "ESPN public scoreboard", fetchedAt, matches: options.seasonOffset === -1 ? season("p", 2025, 4, 4) : season("c", 2026, 5, 3) };
      return { source: "ESPN public scoreboard", fetchedAt, matches: season("c", 2026, 6, 6, "Other Home", "Other Away") };
    }
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.equal(result.summary.saved, 2);
  assert.deepEqual(calls.sort(), ["eng.1:0", "ind.1:-1", "ind.1:0"], "previous season requested only for the short competition");
  const ind = saved.find(item => item.leagueCode === "ind.1");
  assert.equal(ind.evidence.sampleWindow.mode, "current_plus_previous_season");
  assert.equal(saved.find(item => item.leagueCode === "eng.1").evidence.sampleWindow.mode, "current_season");
});

test("a failed previous-season request leaves the fixture rejected, never guessed", async () => {
  const runtimeNow = new Date("2026-12-15T06:00:00.000Z");
  const saved = [];
  const runtime = createPregameRuntime({
    store: { async saveProposal(input) { saved.push(input); return { created: true }; }, async listPendingProposals() { return []; }, async settleProposal() { throw new Error("unused"); } },
    clock: () => runtimeNow,
    fetchScoreboard: async () => ({ feeds: [{ code: "ind.1", events: [{
      id: "short", date: kickoffAt, _goalMatrixSource: "ESPN", status: { type: { state: "pre" } },
      competitions: [{ status: { type: { state: "pre" } }, competitors: [{ homeAway: "home", team: { displayName: "Home FC" } }, { homeAway: "away", team: { displayName: "Away FC" } }] }]
    }] }] }),
    fetchHistory: async (league, date, options = {}) => {
      if (options.seasonOffset === -1) throw new Error("provider down");
      return { source: "ESPN public scoreboard", fetchedAt: "2026-12-15T05:00:00.000Z", matches: season("c", 2026, 5, 3) };
    }
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.equal(result.summary.saved, 0);
  assert.equal(result.summary.rejected, 1);
  assert.equal(saved.length, 0);
});

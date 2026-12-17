"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPregameRuntime, extractFixtures, eventParts, extractPitchApiHalfTime } = require("../pregame-runtime");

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


test("PitchAPI event timeline reconstructs verified half-time scores and rejects incomplete goal feeds", () => {
  const events = [
    { event_type: "Goal", minute: 34, minute_added: 0, period: "FirstHalf", score_home: 1, score_away: 0 },
    { event_type: "Goal", minute: 45, minute_added: 3, period: "FirstHalf", score_home: 1, score_away: 1 },
    { event_type: "Goal", minute: 72, minute_added: 0, period: "SecondHalf", score_home: 2, score_away: 1 }
  ];
  assert.deepEqual(extractPitchApiHalfTime(events, 2, 1), { home: 1, away: 1 });
  assert.deepEqual(extractPitchApiHalfTime([{ event_type: "Card", minute: 20 }], 0, 0), { home: 0, away: 0 });
  assert.equal(extractPitchApiHalfTime([], 0, 0), null, "an empty event feed is not proof of a 0-0 half");
  assert.equal(extractPitchApiHalfTime(events, null, 1), null, "null final scores are never coerced to zero");
  assert.equal(extractPitchApiHalfTime(events.slice(0, 2), 2, 1), null, "the last goal snapshot must reconcile to full time");
  assert.equal(extractPitchApiHalfTime([{ event_type: "Goal", minute: 50, period: "Unknown", score_home: 1, score_away: 0 }], 1, 0), null);
});

test("PitchAPI Pregame scan enriches only missing half-time data for the exact venue samples", async () => {
  const saved = [];
  const rows = historyRows().map((row, index) => ({
    ...row, id: "m_" + String(index).padStart(6, "0"),
    home: { ...row.home, score: 1 }, away: { ...row.away, score: 0 },
    historySource: "PitchAPI"
  }));
  const calls = [];
  const runtime = createPregameRuntime({
    store: {
      async saveProposal(input) { saved.push(input); return { created: true }; },
      async listPendingProposals() { return []; },
      async settleProposal() { throw new Error("not used"); }
    },
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [
      scoreboardEvent({ id: "pitch-fixture", date: kickoff, state: "pre", home: "Home FC", away: "Away FC" })
    ] }] }),
    fetchHistory: async () => ({ source: "PitchAPI", fetchedAt: now.toISOString(), partial: false, matches: rows }),
    fetchMatchEvents: async id => {
      calls.push(id);
      return [
        { event_type: "Goal", minute: 34, period: "FirstHalf", score_home: 1, score_away: 0 },
        { event_type: "Card", minute: 70, period: "SecondHalf", score_home: 1, score_away: 0 }
      ];
    }
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.equal(calls.length, 16, "only eight home-venue and eight away-venue matches are requested");
  assert.equal(new Set(calls).size, 16);
  assert.equal(result.summary.selected, 1);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].market, "first_half_over_0_5");
  assert.equal(saved[0].evidence.homeStats.firstHalfSample, 8);
  assert.equal(saved[0].evidence.awayStats.firstHalfSample, 8);
  assert.ok(saved[0].evidence.historyMatches > 0);
});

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


test("Pregame scan excludes cup, continental and unclassified provider competitions", async () => {
  const saved = [];
  const feeds = [
    { code: "eng.1", events: [scoreboardEvent({ id: "domestic", date: kickoff, state: "pre", home: "Home FC", away: "Away FC" })] },
    { code: "esp.copa_del_rey", events: [scoreboardEvent({ id: "cup", date: kickoff, state: "pre", home: "Cup Home FC", away: "Cup Away FC" })] },
    { code: "uefa.europa.conf", events: [scoreboardEvent({ id: "europe", date: kickoff, state: "pre", home: "Europe Home FC", away: "Europe Away FC" })] },
    { code: "pitch.l-12345", source: "PitchAPI", events: [scoreboardEvent({ id: "dynamic", date: kickoff, state: "pre", home: "Dynamic Home FC", away: "Dynamic Away FC", source: "PitchAPI" })] }
  ];
  const runtime = createPregameRuntime({
    store: {
      async saveProposal(input) { saved.push(input); return { created: true }; },
      async listPendingProposals() { return []; },
      async settleProposal() { throw new Error("not used"); }
    },
    clock: () => now,
    fetchScoreboard: async () => ({ feeds }),
    fetchHistory: async () => ({
      source: "ESPN public scoreboard", fetchedAt: now.toISOString(), partial: false,
      matches: historyRows()
    })
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.equal(result.summary.fixtures, 1);
  assert.equal(result.summary.ignoredNonDomesticFixtures, 3);
  assert.equal(result.summary.selected, 1);
  assert.deepEqual(saved.map(item => item.fixtureId), ["domestic"]);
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
  assert.equal(saved[0].evidence.historyMatches, 16, "all sixteen unique event IDs are retained");
});

test("scan fetches previous season only when a venue sample is below six and deduplicates event IDs", async () => {
  const calls = [];
  const saved = [];
  const currentRows = historyRows().slice(0, 10);
  const previousRows = historyRows().slice(0, 6).map((row, index) => ({
    ...row, id: index === 0 ? "h0" : "previous-" + index,
    date: new Date(Date.parse(row.date) - 365 * 86400000).toISOString()
  }));
  const runtime = createPregameRuntime({
    store: {
      async saveProposal(input) { saved.push(input); return { created: true }; },
      async listPendingProposals() { return []; },
      async settleProposal() { throw new Error("not used"); }
    },
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [
      scoreboardEvent({ id: "fixture-two-seasons", date: kickoff, state: "pre", home: "Home FC", away: "Away FC" })
    ] }] }),
    fetchHistory: async (_league, _date, options = {}) => {
      calls.push(options.seasonOffset || 0);
      return options.seasonOffset === -1
        ? { source: "ESPN public scoreboard", fetchedAt: now.toISOString(), partial: false, stale: false, matches: previousRows }
        : { source: "ESPN public scoreboard", fetchedAt: now.toISOString(), partial: false, stale: false, matches: currentRows };
    }
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.deepEqual(calls, [0, -1]);
  assert.equal(result.summary.selected, 1);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].evidence.historyMatches, 15, "the duplicated event ID across seasons is counted once");
});

test("previous-season fallback is evaluated independently for each fixture in the same league", async () => {
  const calls = [];
  const saved = [];
  const currentRows = [];
  const previousRows = [];
  const addVenueRows = (rows, team, venue, count, prefix, daysBack) => {
    for (let i = 0; i < count; i++) {
      const date = new Date(now.getTime() - daysBack * 86400000 - i * 3600000).toISOString();
      rows.push({
        id: prefix + "-" + i, date, state: "post",
        home: { name: venue === "home" ? team : "Opponent " + prefix + " " + i, score: 1 },
        away: { name: venue === "away" ? team : "Opponent " + prefix + " " + i, score: 1 }
      });
    }
  };
  addVenueRows(currentRows, "Home A", "home", 6, "ha", 1);
  addVenueRows(currentRows, "Away A", "away", 6, "aa", 1);
  addVenueRows(currentRows, "Home B", "home", 5, "hb", 1);
  addVenueRows(currentRows, "Away B", "away", 5, "ab", 1);
  addVenueRows(previousRows, "Home B", "home", 1, "prev-hb", 400);
  addVenueRows(previousRows, "Away B", "away", 1, "prev-ab", 400);
  const runtime = createPregameRuntime({
    store: {
      async saveProposal(input) { saved.push(input); return { created: true }; },
      async listPendingProposals() { return []; },
      async settleProposal() { throw new Error("not used"); }
    },
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [
      scoreboardEvent({ id: "fixture-a", date: kickoff, state: "pre", home: "Home A", away: "Away A" }),
      scoreboardEvent({ id: "fixture-b", date: kickoff, state: "pre", home: "Home B", away: "Away B" })
    ] }] }),
    fetchHistory: async (_league, _date, options = {}) => {
      calls.push(options.seasonOffset || 0);
      return {
        source: "ESPN public scoreboard",
        fetchedAt: now.toISOString(),
        partial: false,
        stale: false,
        matches: options.seasonOffset === -1 ? previousRows : currentRows
      };
    }
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.deepEqual(calls, [0, -1]);
  assert.equal(result.summary.selected, 2);
  assert.equal(saved.length, 2);
  const first = saved.find(item => item.fixtureId === "fixture-a");
  const second = saved.find(item => item.fixtureId === "fixture-b");
  assert.equal(first.evidence.seasonUsage.previous, 0);
  assert.equal(second.evidence.seasonUsage.previous, 2);
  assert.equal(second.evidence.historyProvenance.filter(item => item.season === "previous").length, 2);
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


test("scan checks every available competition instead of stopping at eight", async () => {
  const checked = [];
  const feeds = Array.from({ length: 11 }, (_, index) => ({
    code: "eng." + (index + 1),
    events: [scoreboardEvent({
      id: "fixture-" + index, date: kickoff, state: "pre",
      home: "Home " + index, away: "Away " + index
    })]
  }));
  const store = {
    async saveProposal() { return { created: false }; },
    async listPendingProposals() { return []; },
    async settleProposal() { throw new Error("not used"); }
  };
  const runtime = createPregameRuntime({
    store,
    clock: () => now,
    fetchScoreboard: async () => ({ feeds }),
    fetchHistory: async (code, _date, options = {}) => {
      checked.push({ code, seasonOffset: options.seasonOffset || 0 });
      return { source: "ESPN public scoreboard", fetchedAt: now.toISOString(), partial: false, matches: [] };
    }
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.equal(checked.filter(item => item.seasonOffset === 0).length, 11);
  assert.equal(checked.filter(item => item.seasonOffset === -1).length, 11);
  assert.equal(new Set(checked.filter(item => item.seasonOffset === 0).map(item => item.code)).size, 11);
  assert.equal(result.summary.competitionsAvailable, 11);
  assert.equal(result.summary.competitionsChecked, 11);
  assert.equal(result.summary.skippedUnscannedCompetitions, 0);
});

test("extractFixtures accepts provider-native PitchAPI competition IDs", () => {
  const payload = { feeds: [{
    code: "pitch.l-12345", source: "PitchAPI",
    events: [scoreboardEvent({
      id: "pitch-fixture-1", date: kickoff, state: "pre",
      home: "Al Fateh", away: "Al Kholood", source: "PitchAPI"
    })]
  }] };
  const fixtures = extractFixtures(payload, now.getTime());
  assert.equal(fixtures.length, 1);
  assert.equal(fixtures[0].leagueCode, "pitch.l-12345");
  assert.equal(fixtures[0].source, "PitchAPI");
});

test("eventParts preserves ESPN team IDs and verified first-period scores", () => {
  const fixture = eventParts({ code: "eng.1", source: "ESPN" }, {
    id: "fixture-ht", date: kickoff,
    status: { type: { state: "post" } },
    competitions: [{
      status: { type: { state: "post" } },
      competitors: [
        { homeAway: "home", team: { id: "team-home-1", displayName: "Home" }, score: "2", linescores: [{ period: 1, value: "1" }] },
        { homeAway: "away", team: { id: "team-away-2", displayName: "Away" }, score: "0", linescores: [{ period: 1, value: "0" }] }
      ]
    }]
  });
  assert.equal(fixture.homeTeamId, "team-home-1");
  assert.equal(fixture.awayTeamId, "team-away-2");
  assert.deepEqual(fixture.finalScore.halfTime, { home: 1, away: 0 });
  const missing = eventParts({ code: "eng.1", source: "ESPN" }, {
    id: "fixture-no-ht", date: kickoff,
    status: { type: { state: "post" } },
    competitions: [{ status: { type: { state: "post" } }, competitors: [
      { homeAway: "home", team: { id: "h", displayName: "Home" }, score: "1" },
      { homeAway: "away", team: { id: "a", displayName: "Away" }, score: "0" }
    ] }]
  });
  assert.deepEqual(missing.finalScore.halfTime, { home: null, away: null });
});


// Accumulate older complete seasons when the immediately previous season is
// insufficient; do not lower the 6+6 venue sample requirement.
test("scan continues through multiple prior seasons until both venue samples reach six", async () => {
  const calls = [];
  const saved = [];
  const currentRows = historyRows().slice(0, 10); // five home + five away
  const previousOne = historyRows().slice(0, 1).map((row, index) => ({
    ...row, id: "p1-" + index,
    date: new Date(Date.parse(row.date) - 365 * 86400000).toISOString()
  })); // one home + one away
  const previousTwo = historyRows().slice(1, 2).map((row, index) => ({
    ...row, id: "p2-" + index,
    date: new Date(Date.parse(row.date) - 730 * 86400000).toISOString()
  })); // one home + one away
  const runtime = createPregameRuntime({
    store: {
      async saveProposal(input) { saved.push(input); return { created: true }; },
      async listPendingProposals() { return []; },
      async settleProposal() { throw new Error("not used"); }
    },
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [
      scoreboardEvent({ id: "fixture-three-seasons", date: kickoff, state: "pre", home: "Home FC", away: "Away FC" })
    ] }] }),
    fetchHistory: async (_league, _date, options = {}) => {
      const offset = options.seasonOffset || 0;
      calls.push(offset);
      const matches = offset === -1 ? previousOne : offset === -2 ? previousTwo : currentRows;
      return { source: "ESPN public scoreboard", season: 2026 + offset,
        fetchedAt: now.toISOString(), partial: false, stale: false, matches };
    }
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.deepEqual(calls, [0, -1, -2]);
  assert.equal(result.summary.selected, 1);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].evidence.seasonUsage.current, 10);
  assert.equal(saved[0].evidence.seasonUsage.previous, 2);
  assert.equal(saved[0].evidence.historyMatches, 12);
  assert.equal(saved[0].evidence.historyProvenance.filter(row => row.season === 2024).length, 1);
});

// A partial or stale older snapshot must never be blended into a qualifying pick.
test("scan fails closed when an additional season snapshot is partial", async () => {
  const saved = [];
  const currentRows = historyRows().slice(0, 10);
  const runtime = createPregameRuntime({
    store: {
      async saveProposal(input) { saved.push(input); return { created: true }; },
      async listPendingProposals() { return []; },
      async settleProposal() { throw new Error("not used"); }
    },
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [
      scoreboardEvent({ id: "fixture-partial-older", date: kickoff, state: "pre", home: "Home FC", away: "Away FC" })
    ] }] }),
    fetchHistory: async (_league, _date, options = {}) => ({
      source: "ESPN public scoreboard", fetchedAt: now.toISOString(),
      partial: options.seasonOffset === -1, stale: false,
      matches: options.seasonOffset === -1 ? historyRows().slice(0, 2) : currentRows
    })
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.equal(saved.length, 0);
  assert.equal(result.evaluations[0].reason, "insufficient_venue_sample");
});


test("evaluation diagnostics summarize rejection reasons and multi-season venue coverage", () => {
  const { summarizeEvaluations } = require("../pregame-runtime");
  const summary = summarizeEvaluations([
    { reason: "insufficient_venue_sample", fixture_id: "fx-1", league_code: "ind.1", home_team: "Mumbai City FC", away_team: "Mohun Bagan SG", home_stats: { sample: 5 }, away_stats: { sample: 6 }, diagnostics: { home: { anyVenue: 8, possibleOtherSpellings: [{ name: "Mumbai City", matches: 2 }] }, away: { anyVenue: 9, possibleOtherSpellings: [] } }, history_matches: 17, season_usage: { current: 8, previous: 3 } },
    { reason: "no_market_passed_policy", home_stats: { sample: 6 }, away_stats: { sample: 6 }, season_usage: { current: 12, previous: 0 } },
    { reason: "history_request_failed", season_usage: null }
  ]);
  assert.deepEqual(summary, {
    evaluated: 3,
    insufficientFixtures: [{
      league: "ind.1", fixtureId: "fx-1", home: "Mumbai City FC", away: "Mohun Bagan SG",
      homeSample: 5, awaySample: 6, homeAnyVenue: 8, awayAnyVenue: 9,
      homeAliases: [{ name: "Mumbai City", matches: 2 }], awayAliases: [],
      historyMatches: 17, previousMatches: 3
    }],
    staleFixtures: [],
    reasons: { insufficient_venue_sample: 1, no_market_passed_policy: 1, history_request_failed: 1 },
    venueSampleReady: 1,
    insufficientVenueSample: 1,
    missingHomeSamples: 1,
    missingAwaySamples: 0,
    currentHistoryMatches: 20,
    previousHistoryMatches: 3,
    fixturesUsingPreviousSeasons: 1
  });
});

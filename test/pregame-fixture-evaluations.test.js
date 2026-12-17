"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { canonicalFixtureIdentity } = require("../pregame-store");
const path = require("node:path");
const { createPregameRuntime } = require("../pregame-runtime");

const now = new Date("2026-12-15T06:00:00.000Z");
const kickoff = "2026-12-15T08:00:00.000Z";

function event(id, home, away) {
  return {
    id, date: kickoff, _goalMatrixSource: "ESPN",
    status: { type: { state: "pre", completed: false } },
    competitions: [{
      status: { type: { state: "pre", completed: false } },
      competitors: [
        { homeAway: "home", team: { displayName: home } },
        { homeAway: "away", team: { displayName: away } }
      ]
    }]
  };
}
function rows(list, team, venue, count, prefix, daysBack) {
  for (let i = 0; i < count; i++) {
    const date = new Date(now.getTime() - daysBack * 86400000 - i * 3600000).toISOString();
    list.push({
      id: prefix + i, date, state: "post",
      home: { name: venue === "home" ? team : "Opp " + prefix + i, score: 1 },
      away: { name: venue === "away" ? team : "Opp " + prefix + i, score: 1 }
    });
  }
}
const snapshot = matches => ({ source: "ESPN public scoreboard", fetchedAt: now.toISOString(), partial: false, stale: false, matches });

test("scan reports per-fixture season usage and reason, including fixtures without a proposal", async () => {
  const current = [], previous = [];
  rows(current, "Home Short", "home", 5, "hs", 1);
  rows(current, "Away Short", "away", 5, "as", 1);
  rows(current, "Home Ok", "home", 8, "ho", 1);
  rows(current, "Away Ok", "away", 8, "ao", 1);
  rows(previous, "Home Short", "home", 1, "phs", 400);
  rows(previous, "Away Short", "away", 1, "pas", 400);
  const saved = [];
  const runtime = createPregameRuntime({
    store: { async saveProposal(i) { saved.push(i); return { created: true }; }, async listPendingProposals() { return []; }, async settleProposal() { throw new Error("unused"); } },
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [event("fx-short", "Home Short", "Away Short"), event("fx-ok", "Home Ok", "Away Ok")] }] }),
    fetchHistory: async (_l, _d, o = {}) => snapshot(o.seasonOffset === -1 ? previous : current)
  });
  const result = await runtime.scan({ date: "20261215" });
  const byId = Object.fromEntries(result.evaluations.map(e => [e.fixture_id, e]));
  assert.equal(byId["fx-short"].season_usage.previous, 2, "short sample used the previous season");
  assert.ok(byId["fx-short"].season_usage.current >= 10);
  assert.equal(byId["fx-ok"].season_usage.previous, 0, "sufficient sample never touches the previous season");
  assert.ok(byId["fx-ok"].reason.length > 0);
  assert.equal(result.evaluations.length, 2);
  // Decisions are unchanged by the record: summary still counts every fixture once.
  assert.equal(result.summary.selected + result.summary.rejected, 2);
});

test("failed current-season history is reported as such, with no season usage invented", async () => {
  const runtime = createPregameRuntime({
    store: { async saveProposal() { throw new Error("unused"); }, async listPendingProposals() { return []; }, async settleProposal() { throw new Error("unused"); } },
    clock: () => now,
    fetchScoreboard: async () => ({ feeds: [{ code: "eng.1", events: [event("fx-fail", "A", "B")] }] }),
    fetchHistory: async () => { throw new Error("boom"); }
  });
  const result = await runtime.scan({ date: "20261215" });
  assert.deepEqual(result.evaluations, [{ fixture_id: "fx-fail", season_usage: null, reason: "history_request_failed" }]);
});

test("server exposes sanitized evaluations and the card shows the server check", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const start = server.indexOf("function publicSeasonUsage(");
  const mid = server.indexOf("function publicEvaluations(");
  assert.ok(start >= 0 && mid > start);
  const end = server.indexOf("\n}\n", mid) + 3;
  const publicEvaluations = new Function(server.slice(start, end) + "; return publicEvaluations;")();
  assert.deepEqual(publicEvaluations([
    { fixture_id: 7, league_code: "eng.1", home_team: "Home FC", away_team: "Away FC", kickoff_at: "2026-12-17T15:00:00Z", season_usage: { current: 10, previous: 2 }, reason: "no_market_passed_policy",
      history_matches: 12, home_stats: { sample: 6 }, away_stats: { sample: 6 },
      trends: { over15: 0.8 }, diagnostics: { history: "verified" },
      primary: null, candidates: [], history_rows: [{ id: "h1", home_score: 2, away_score: 1 }] },
    { fixture_id: "", season_usage: { current: 1, previous: 1 }, reason: "x" },
    { fixture_id: "8", season_usage: { current: "bad", previous: 1 }, reason: "selected" }
  ]), {
    7: { fixture_id: "7", league_code: "eng.1", home_team: "Home FC", away_team: "Away FC", kickoff_at: "2026-12-17T15:00:00Z", season_usage: { current: 10, previous: 2 }, reason: "no_market_passed_policy",
      history_matches: 12, home_stats: { sample: 6 }, away_stats: { sample: 6 },
      trends: { over15: 0.8 }, diagnostics: { history: "verified" },
      primary: null, candidates: [], history_rows: [{ id: "h1", home_score: 2, away_score: 1 }] },
    8: { fixture_id: "8", league_code: "", home_team: "", away_team: "", kickoff_at: null, season_usage: null, reason: "selected", history_matches: 0,
      home_stats: null, away_stats: null, trends: null, diagnostics: null,
      primary: null, candidates: [], history_rows: [] }
  });
  assert.deepEqual(publicEvaluations(undefined), {});
  assert.ok(server.includes("evaluations: pregameLastEvaluations"));
  assert.ok(html.includes("Έλεγχος server:"));
  assert.ok(html.includes("serverChecks[String(match.id)]"));
});


test("Pregame card identity matches the shared server ledger team and kickoff normalization", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "preview", "pregame", "index.html"), "utf8");
  const store = fs.readFileSync(path.join(__dirname, "..", "pregame-store.js"), "utf8");
  assert.ok(html.includes("const proposalIdentityKey="));
  assert.ok(html.includes("proposalIdentityKey(row.home_team,row.away_team,row.kickoff_at)"));
  assert.ok(html.includes("proposalIdentityKey(match.home,match.away,match.kickoff)"));
  assert.ok(html.includes("const proposalNorm=v=>window.GoalMatrixPregame.normalizeTeam(v)"));
  assert.ok(store.includes('require("./preview/pregame/pregame-domain")'));
  const { normalizeTeamIdentity } = require("../preview/pregame/pregame-domain");
  const proposalNorm = normalizeTeamIdentity;
  const proposalIdentityKey = (home, away, kickoff) => {
    const h = proposalNorm(home), a = proposalNorm(away), time = Date.parse(kickoff);
    return h && a && Number.isFinite(time) ? ["teams", h, a, new Date(time).toISOString()].join("|") : "";
  };
  const persisted = new Map([
    [proposalIdentityKey("Club Deportivo de La Coruña FC", "Sporting Football Club", "2026-12-17T20:00:00.000Z"), { market: "over_1_5" }]
  ]);
  assert.deepEqual(
    persisted.get(proposalIdentityKey("Deportivo de La Coruña", "Sporting", "2026-12-17T20:00:00.000Z")),
    { market: "over_1_5" }
  );
  assert.equal(
    proposalIdentityKey("Club Deportivo de La Coruña FC", "Sporting Football Club", "2026-12-17T20:00:00.000Z"),
    canonicalFixtureIdentity({
      fixtureId: "new-provider-id",
      homeTeam: "Club Deportivo de La Coruña FC",
      awayTeam: "Sporting Football Club",
      kickoffAt: "2026-12-17T20:00:00.000Z"
    })
  );
});

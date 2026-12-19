"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createOddsMatcher, matchFixture, normalize } = require("../odds-matcher");

const FIXTURE = {
  fixtureId: "id-match-success-odds-test",
  home: "Kuala Lumpur",
  away: "Terengganu",
  league: "Super League",
  startTime: "2026-12-19T12:00:00.000Z"
};
const CENTRAL = {
  home: "Kuala Lumpur",
  away: "Terengganu",
  league: "Super League",
  kickoff: Date.parse(FIXTURE.startTime)
};
const REAL_ODDS = {
  available: true, source: "OddsPapi", fixtureId: FIXTURE.fixtureId,
  updatedAt: "2026-12-19T11:55:00.000Z",
  quotes: [{ bookmaker: "Bookmaker A", marketId: "1x2", outcomeName: "Home", price: 2.1, changedAt: "2026-12-19T11:54:00.000Z" }]
};

test("matches the unique exact fixture after safe normalization", () => {
  assert.equal(normalize("Kúala-Lumpur FC"), "kualalumpurfc");
  assert.equal(matchFixture(CENTRAL, [FIXTURE]), FIXTURE);
});

test("rejects kickoff differences greater than five minutes", () => {
  assert.equal(matchFixture({ ...CENTRAL, kickoff: CENTRAL.kickoff + 6 * 60_000 }, [FIXTURE]), null);
});

test("rejects league mismatch", () => {
  assert.equal(matchFixture({ ...CENTRAL, league: "Other League" }, [FIXTURE]), null);
});

test("rejects ambiguous multiple candidates", () => {
  assert.equal(matchFixture(CENTRAL, [FIXTURE, { ...FIXTURE, fixtureId: "id-duplicate" }]), null);
});

test("returns unavailable when no unique fixture matches", () => {
  const matcher = createOddsMatcher();
  const result = matcher.getStatus({ ...CENTRAL, home: "Unknown FC" }, [FIXTURE], async () => REAL_ODDS);
  assert.equal(result.status, "unavailable");
  assert.equal(result.reason, "fixture_not_matched");
});

test("queues one lookup for duplicate requests and caches only real OddsPapi quotes", async () => {
  const matcher = createOddsMatcher();
  let calls = 0;
  const fetchOdds = async () => { calls += 1; return REAL_ODDS; };
  const first = matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds);
  const second = matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds);
  assert.equal(first.status, "pending");
  assert.equal(second.status, "pending");
  await matcher.waitForIdle();
  const cached = matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds);
  assert.equal(cached.status, "available");
  assert.equal(cached.odds, REAL_ODDS);
  assert.equal(calls, 1);
});

test("unavailable provider payload never becomes a fabricated quote", async () => {
  const matcher = createOddsMatcher();
  const fetchOdds = async () => ({ available: false, source: "OddsPapi", quotes: [], reason: "no_active_bookmaker_quotes" });
  matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds);
  await matcher.waitForIdle();
  const result = matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds);
  assert.equal(result.status, "unavailable");
  assert.equal(result.reason, "no_active_bookmaker_quotes");
});

test("failed fetch is surfaced as an error state and never as odds", async () => {
  const matcher = createOddsMatcher();
  const fetchOdds = async () => { throw Object.assign(new Error("fetch failed"), { code: "NETWORK_ERROR" }); };
  matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds);
  await matcher.waitForIdle();
  const result = matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds);
  assert.equal(result.status, "error");
  assert.equal(result.reason, "NETWORK_ERROR");
  assert.equal(result.odds, undefined);
});

test("expired cache queues a fresh lookup", async () => {
  let now = 1_000;
  const matcher = createOddsMatcher({ clock: () => now, cacheTtlMs: 60_000 });
  let calls = 0;
  const fetchOdds = async () => { calls += 1; return REAL_ODDS; };
  matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds);
  await matcher.waitForIdle();
  assert.equal(matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds).status, "available");
  now += 60_001;
  assert.equal(matcher.getStatus(CENTRAL, [FIXTURE], fetchOdds).status, "pending");
  await matcher.waitForIdle();
  assert.equal(calls, 2);
});

test("central match UI exposes pending, retry and unavailable states", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.match(html, /Ανάκτηση πραγματικών αποδόσεων/);
  assert.match(html, /Προσωρινό σφάλμα OddsPapi/);
  assert.match(html, /Δεν βρέθηκαν διαθέσιμες αποδόσεις/);
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { matchFixture, getOddsForMatch, normalize } = require("../odds-matcher");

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

test("returns null when no fixture matches or kickoff is missing", () => {
  assert.equal(matchFixture({ ...CENTRAL, home: "Unknown FC" }, [FIXTURE]), null);
  assert.equal(matchFixture({ ...CENTRAL, kickoff: null }, [FIXTURE]), null);
});

test("returns null for unavailable OddsPapi data and does not invent a quote", async () => {
  const fixture = { ...FIXTURE, fixtureId: "id-null-odds-unique-test" };
  const result = await getOddsForMatch(CENTRAL, [fixture], async () => ({ available: false, source: "OddsPapi", quotes: [] }));
  assert.equal(result, null);
});

test("central match UI has explicit unavailable and real-odds states", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.match(html, /Αποδόσεις μη διαθέσιμες/);
  assert.match(html, /ΠΡΑΓΜΑΤΙΚΕΣ ΑΠΟΔΟΣΕΙΣ/);
  assert.match(html, /function renderCentralOdds\(matchId,matchState\)/);
});

test("caches a real OddsPapi response and does not fetch it twice", async () => {
  let calls = 0;
  const fixture = { ...FIXTURE, fixtureId: "id-cache-unique-odds-test" };
  const central = { ...CENTRAL };
  const fetchOdds = async () => { calls += 1; return REAL_ODDS; };
  const first = await getOddsForMatch(central, [fixture], fetchOdds);
  const second = await getOddsForMatch(central, [fixture], fetchOdds);
  assert.equal(first, REAL_ODDS);
  assert.equal(second, REAL_ODDS);
  assert.equal(calls, 1);
});

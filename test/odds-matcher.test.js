"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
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

test("normalizes accents and punctuation without changing identity tokens", () => {
  assert.equal(normalize("Kúala-Lumpur FC"), "kualalumpurfc");
});

test("matches the unique exact fixture", () => {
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

test("returns null for unavailable or malformed odds and does not invent a quote", async () => {
  const result = await getOddsForMatch({ ...CENTRAL, home: "Kuala Lumpur Malformed Test" }, [FIXTURE], async () => null);
  assert.equal(result, null);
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

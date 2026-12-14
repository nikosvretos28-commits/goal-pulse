"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { findUniqueEspnLiveCandidate } = require("./espn-live-match");
const { normalizeCrossFeedTeamName } = require("./cross-feed-team-name");

const normalize = normalizeCrossFeedTeamName;
const compatible = (a, b) => normalize(a) === normalize(b);
const base = {
  home: "FC Universitatea Cluj", away: "CFR Cluj", league: "Liga I",
  candidates: [{ home: normalize("Universitatea Cluj"), away: normalize("CFR Cluj"),
    league: "Liga I", kickoff: NaN, feedCode: "rou.1", event: { id: "123" } }],
  normalizeTeam: normalize, compatibleCompetitions: compatible
};

test("links an exact unique ESPN fixture when one kickoff is absent", () => {
  const result = findUniqueEspnLiveCandidate(base);
  assert.equal(result.candidate?.event.id, "123");
  assert.equal(result.reason, "unique_exact_match");
});

test("keeps the kickoff window when both feeds provide timestamps", () => {
  const result = findUniqueEspnLiveCandidate({ ...base, kickoff: Date.parse("2026-12-11T18:00:00Z"),
    candidates: base.candidates.map(item => ({ ...item, kickoff: Date.parse("2026-12-12T06:01:00Z") })) });
  assert.equal(result.candidate, null);
  assert.equal(result.reason, "no_candidate");
});

test("rejects ambiguous exact team and competition matches", () => {
  const result = findUniqueEspnLiveCandidate({ ...base, candidates: [
    ...base.candidates, { ...base.candidates[0], event: { id: "456" } }
  ] });
  assert.equal(result.candidate, null);
  assert.equal(result.reason, "ambiguous");
});

test("does not link across incompatible competitions", () => {
  const result = findUniqueEspnLiveCandidate({ ...base, compatibleCompetitions: () => false });
  assert.equal(result.candidate, null);
  assert.equal(result.reason, "no_candidate");
});

test("does not link a fixture already consumed by another scoreboard event", () => {
  const result = findUniqueEspnLiveCandidate({ ...base, used: new Set(["rou.1:123"]) });
  assert.equal(result.candidate, null);
});


test("links Turkish club aliases only when both sides and competition identify one fixture", () => {
  const result = findUniqueEspnLiveCandidate({
    home: "Corum Belediyespor",
    away: "Amedspor",
    league: "Turkish Super League",
    kickoff: Date.parse("2026-12-11T17:00:00Z"),
    candidates: [{
      home: normalize("Çorum FK"),
      away: normalize("Amed SFK"),
      league: "Turkish Super League",
      kickoff: Date.parse("2026-12-11T17:05:00Z"),
      feedCode: "tur.1",
      event: { id: "401888364" }
    }],
    normalizeTeam: normalize,
    compatibleCompetitions: compatible
  });
  assert.equal(result.candidate?.event.id, "401888364");
});

test("does not accept short or unrelated team-name prefixes as aliases", () => {
  const result = findUniqueEspnLiveCandidate({
    ...base,
    home: "Ame",
    candidates: base.candidates.map(item => ({ ...item, home: "Amed" }))
  });
  assert.equal(result.candidate, null);
});

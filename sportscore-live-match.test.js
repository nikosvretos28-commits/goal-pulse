"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { extractSportScoreCompetitionMetadata } = require("./sportscore-live-match");

test("extracts competition and country from nested SportScore metadata", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition: { name: "Saudi First Division", country: { name: "Saudi Arabia", code: "SAU" } }
  }), { competitionName: "Saudi First Division", countryName: "Saudi Arabia" });
});

test("supports string competition and country fields", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    league: "Indian Super League",
    country: "India"
  }), { competitionName: "Indian Super League", countryName: "India" });
});

test("supports provider snake-case metadata fields", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition_name: "Saudi First Division",
    country_name: "Saudi Arabia"
  }), { competitionName: "Saudi First Division", countryName: "Saudi Arabia" });
});

test("preserves country and competition from the replaced scoreboard event when live payload omits them", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition: "Football"
  }, {
    leagueName: "Saudi First Division",
    country: "Saudi Arabia",
    competitions: [{ name: "Saudi First Division", country: { name: "Saudi Arabia" } }]
  }), { competitionName: "Football", countryName: "Saudi Arabia" });
});

test("uses existing scoreboard competition when live payload has no competition name", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    country: "Saudi Arabia"
  }, {
    leagueName: "Saudi First Division",
    competitions: [{ name: "Saudi First Division" }]
  }), { competitionName: "Saudi First Division", countryName: "Saudi Arabia" });
});

test("leaves country empty rather than guessing when neither feed supplies it", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition: "Unknown League"
  }), { competitionName: "Unknown League", countryName: "" });
});

test("prefers a specific league name when the generic competition label is Football", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition: "Football",
    league: { name: "Saudi First Division" },
    country: "Saudi Arabia"
  }), { competitionName: "Saudi First Division", countryName: "Saudi Arabia" });
});

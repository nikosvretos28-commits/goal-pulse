"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { extractSportScoreCompetitionMetadata } = require("./sportscore-live-match");
const { findPitchApiLeagueCandidates } = require("./pitchapi-fixture-match");

test("extracts competition and country from nested SportScore metadata", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition: { name: "National Youth Women's Football Games", country: { name: "China", code: "CHN" } }
  }), { competitionName: "National Youth Women's Football Games", countryName: "China" });
});

test("supports string competition and country fields", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    league: "National Youth Women's Football Games",
    country: "China"
  }), { competitionName: "National Youth Women's Football Games", countryName: "China" });
});

test("supports provider snake-case metadata fields", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition_name: "National Youth Women's Football Games",
    country_name: "China"
  }), { competitionName: "National Youth Women's Football Games", countryName: "China" });
});

test("preserves country and competition from original scoreboard when live payload omits them", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition: "Football"
  }, {
    leagueName: "National Youth Women's Football Games",
    country: "China",
    competitions: [{ name: "National Youth Women's Football Games", country: { name: "China" } }]
  }), { competitionName: "National Youth Women's Football Games", countryName: "China" });
});

test("uses existing scoreboard competition when live payload has no competition name", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    country: "China"
  }, {
    leagueName: "National Youth Women's Football Games",
    competitions: [{ name: "National Youth Women's Football Games" }]
  }), { competitionName: "National Youth Women's Football Games", countryName: "China" });
});

test("leaves country empty rather than guessing when neither feed supplies it", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition: "Unknown League"
  }), { competitionName: "Unknown League", countryName: "" });
});

test("prefers a specific league name when the generic competition label is Football", () => {
  assert.deepEqual(extractSportScoreCompetitionMetadata({
    competition: "Football",
    league: { name: "National Youth Women's Football Games" },
    country: "China"
  }), { competitionName: "National Youth Women's Football Games", countryName: "China" });
});

test("preserved country lets PitchAPI select the exact country-scoped competition", () => {
  const metadata = extractSportScoreCompetitionMetadata({
    competition: { name: "National Youth Women's Football Games", country: { name: "China" } }
  });
  const leagues = [
    { id: "l_123456", name: "National Youth Women's Football Games", country: { name: "China", code: "CHN" } },
    { id: "l_654321", name: "National Youth Women's Football Games", country: { name: "Japan", code: "JPN" } }
  ];
  assert.deepEqual(findPitchApiLeagueCandidates(leagues, {
    name: metadata.competitionName,
    country: metadata.countryName
  }), [leagues[0]]);
});


test("passes SportScore CHN country_code through to exact China-scoped PitchAPI league matching", () => {
  const metadata = extractSportScoreCompetitionMetadata({
    competition_name: "National Youth Women's Football Games",
    country_code: "CHN"
  });
  const leagues = [
    { id: "l_china", name: "National Youth Women's Football Games", country: "China" },
    { id: "l_japan", name: "National Youth Women's Football Games", country: "Japan" }
  ];
  assert.equal(metadata.countryName, "CHN");
  assert.deepEqual(findPitchApiLeagueCandidates(leagues, {
    name: metadata.competitionName,
    country: metadata.countryName
  }), [leagues[0]]);
});

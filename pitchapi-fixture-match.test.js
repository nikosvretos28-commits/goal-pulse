"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { findPitchApiFixtureCandidates } = require("./pitchapi-fixture-match");

const kickoff = "2026-12-02T17:00:00Z";

test("matches exact teams and kickoff even when provider league/status labels differ", () => {
  const rows = [
    { id: "m_123456", home_team: { name: "Maccabi Haifa" }, away_team: { name: "Beitar Jerusalem" },
      start_time: "2026-12-02T17:03:00Z", league: { name: "Ligat ha'Al" }, status: "in_progress" },
    { id: "m_654321", home_team: { name: "Chelsea" }, away_team: { name: "Arsenal" },
      start_time: "2026-12-02T17:00:00Z", league: { name: "Premier League" }, status: "live" }
  ];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Maccabi Haifa", awayName: "Beitar Jerusalem", kickoff
  }), [rows[0]]);
});

test("matches reversed home/away orientation only for the same fixture pair", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Beitar Jerusalem" },
    away_team: { name: "Maccabi Haifa" }, start_time: kickoff }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Maccabi Haifa", awayName: "Beitar Jerusalem", kickoff
  }), [rows[0]]);
});

test("rejects different teams, missing kickoff, and kickoff outside the safety window", () => {
  const rows = [
    { id: "m_123456", home_team: { name: "Maccabi Haifa" }, away_team: { name: "Beitar Jerusalem" } },
    { id: "m_654321", home_team: { name: "Maccabi Haifa" }, away_team: { name: "Beitar Jerusalem" },
      start_time: "2026-12-03T12:00:00Z" },
    { id: "m_777777", home_team: { name: "Hapoel Haifa" }, away_team: { name: "Beitar Jerusalem" },
      start_time: kickoff }
  ];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Maccabi Haifa", awayName: "Beitar Jerusalem", kickoff
  }), []);
});

test("accepts an already-parsed numeric kickoff timestamp from the live collector", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Maccabi Haifa" },
    away_team: { name: "Beitar Jerusalem" }, start_time: kickoff }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Maccabi Haifa", awayName: "Beitar Jerusalem", kickoff: Date.parse(kickoff)
  }), [rows[0]]);
});

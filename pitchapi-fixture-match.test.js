"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  findPitchApiFixtureCandidates,
  parsePitchApiKickoff,
  getPitchApiFixtureOrientation,
  findPitchApiLeagueCandidates,
  findPitchApiLeaguesByCountry
} = require("./pitchapi-fixture-match");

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

test("uses PitchAPI's documented time_utc kickoff field", () => {
  const rows = [
    { id: "m_123456", home_team: { name: "Maccabi Haifa" }, away_team: { name: "Beitar Jerusalem" },
      time_utc: "2026-12-02T17:03:00Z" },
    { id: "m_654321", home_team: { name: "Maccabi Haifa" }, away_team: { name: "Beitar Jerusalem" },
      time_utc: "2026-12-03T17:00:00Z" }
  ];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Maccabi Haifa", awayName: "Beitar Jerusalem", kickoff
  }), [rows[0]]);
});

test("normalizes the common FK club suffix without relaxing team identity", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Iğdır" },
    away_team: { name: "Sivasspor" }, time_utc: kickoff }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Iğdır FK", awayName: "Sivasspor", kickoff
  }), [rows[0]]);
});

test("normalizes KF/FK club labels in PitchAPI fixture matching", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Drenica Skenderaj" },
    away_team: { name: "Corum" }, start_time: kickoff }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "KF Drenica Skenderaj", awayName: "Corum FK", kickoff
  }), [rows[0]]);
});

test("matches reversed home/away orientation only for the same fixture pair", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Beitar Jerusalem" },
    away_team: { name: "Maccabi Haifa" }, start_time: kickoff }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Maccabi Haifa", awayName: "Beitar Jerusalem", kickoff
  }), [rows[0]]);
});

test("rejects different teams and kickoff outside the safety window", () => {
  const rows = [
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

test("accepts exact team pair when PitchAPI omits kickoff, leaving live validation to /live", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Maccabi Haifa" },
    away_team: { name: "Beitar Jerusalem" }, status: "unknown" }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Maccabi Haifa", awayName: "Beitar Jerusalem", kickoff
  }), [rows[0]]);
});

test("parses PitchAPI numeric kickoff values in seconds or milliseconds", () => {
  assert.equal(parsePitchApiKickoff(1796230800), 1796230800000);
  assert.equal(parsePitchApiKickoff(1796230800000), 1796230800000);
  assert.equal(parsePitchApiKickoff("1796230800"), 1796230800000);
});

test("keeps the correct home/away orientation when only one provider includes FK", () => {
  assert.equal(getPitchApiFixtureOrientation("Iğdır", "Sivasspor", "Iğdır FK", "Sivasspor"), "same");
  assert.equal(getPitchApiFixtureOrientation("Sivasspor", "Iğdır", "Iğdır FK", "Sivasspor"), "reversed");
});

test("does not infer an orientation for a different team pair", () => {
  assert.equal(getPitchApiFixtureOrientation("Iğdır", "Fenerbahçe", "Iğdır FK", "Sivasspor"), null);
});

test("matches a unique exact team pair when SportScore omits its kickoff timestamp", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Wisła Płock" },
    away_team: { name: "Raków Częstochowa" }, status: "not_started" }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Wisla Plock", awayName: "Rakow Czestochowa"
  }), [rows[0]]);
});

test("keeps duplicate exact team pairs ambiguous when kickoff is unavailable", () => {
  const rows = [
    { id: "m_123456", home_team: { name: "Wisła Płock" }, away_team: { name: "Raków Częstochowa" } },
    { id: "m_654321", home_team: { name: "Wisla Plock" }, away_team: { name: "Rakow Czestochowa" } }
  ];
  assert.equal(findPitchApiFixtureCandidates(rows, {
    homeName: "Wisla Plock", awayName: "Rakow Czestochowa"
  }).length, 2);
});

test("normalizes leading numeric club prefixes such as 1. FC", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Magdeburg" },
    away_team: { name: "1. FC Nürnberg" } }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "1. FC Magdeburg", awayName: "1. FC Nürnberg"
  }), [rows[0]]);
});

test("lists same-country PitchAPI leagues for diagnosing missing competition coverage", () => {
  const leagues = [
    { id: "l_123456", name: "Premier League", country: { name: "Jordan", code: "JOR" } },
    { id: "l_654321", name: "Stars League", country: { name: "Iraq", code: "IRQ" } },
    { id: "l_777777", name: "Premier League", country: { name: "Libya", code: "LBY" } }
  ];
  assert.deepEqual(findPitchApiLeaguesByCountry(leagues, "Jordan").map(x => x.name), ["Premier League"]);
  assert.deepEqual(findPitchApiLeagueCandidates(leagues, { name: "Premier League", country: "Jordan" }), [leagues[0]]);
  assert.deepEqual(findPitchApiLeagueCandidates(leagues, { name: "Premier League", country: "Iraq" }), []);
  const mexico = [{ id: "mx-1", name: "Liga MX", country: { name: "Mexico", code: "MX" } }];
  const india = [{ id: "in-1", name: "I-League", country: { name: "India", code: "IN" } }];
  assert.deepEqual(findPitchApiLeaguesByCountry(mexico, "Mexico"), mexico);
  assert.deepEqual(findPitchApiLeaguesByCountry(india, "India"), india);
});


test("preserves women's team identity in PitchAPI fixture matching", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Arsenal" }, away_team: { name: "Chelsea Women" } }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, { homeName: "Arsenal", awayName: "Chelsea" }), []);
  assert.deepEqual(findPitchApiFixtureCandidates(rows, { homeName: "Arsenal", awayName: "Chelsea Women" }), [rows[0]]);
});


test("resolves the SportScore Saudi Arabia Division 1 label to PitchAPI Saudi First Division", () => {
  const leagues = [
    { id: "l_123456", name: "Saudi First Division", country: { name: "Saudi Arabia", code: "SAU" } },
    { id: "l_654321", name: "Saudi Pro League", country: { name: "Saudi Arabia", code: "SAU" } }
  ];
  assert.deepEqual(findPitchApiLeagueCandidates(leagues, {
    name: "Saudi Arabia Division 1", country: "Saudi Arabia"
  }), [leagues[0]]);
});

test("does not apply the generic International label as a country restriction", () => {
  const leagues = [
    { id: "l_123456", name: "Saudi First Division", country: { name: "Saudi Arabia", code: "SAU" } },
    { id: "l_654321", name: "Saudi Pro League", country: { name: "Saudi Arabia", code: "SAU" } }
  ];
  assert.deepEqual(findPitchApiLeagueCandidates(leagues, {
    name: "Saudi Arabia Division 1", country: "International"
  }), [leagues[0]]);
});

test("normalizes the observed Al-Tai / Al Taee spelling and KSA suffix variants", () => {
  const rows = [{ id: "m_123456", home_team: { name: "Al Taee" },
    away_team: { name: "Al Najma" }, status: "not_started" }];
  assert.deepEqual(findPitchApiFixtureCandidates(rows, {
    homeName: "Al-Tai", awayName: "Al Najma(KSA)"
  }), [rows[0]]);
});


test("resolves the CHN country code against China-named PitchAPI catalogue rows", () => {
  const leagues = [
    { id: "l_china", name: "National Youth Women's Football Games", country: "China" },
    { id: "l_japan", name: "National Youth Women's Football Games", country: "Japan" }
  ];
  assert.deepEqual(findPitchApiLeagueCandidates(leagues, {
    name: "National Youth Women's Football Games",
    country: "CHN"
  }), [leagues[0]]);
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { dedupeTopTrendFixtures } = require("./top-trends-fixture-dedupe");

const fixture = (overrides = {}) => ({
  id: "provider-1",
  leagueCode: "ned.2",
  league: "Eerste Divisie",
  country: "Netherlands",
  dateISO: "2026-12-14",
  kickoffAt: Date.parse("2026-12-14T20:00:00Z"),
  state: "pre",
  source: "espn",
  sourceObservedAt: 100,
  home: { name: "FC Emmen" },
  away: { name: "Helmond Sport" },
  ...overrides
});

test("collapses provider duplicates after club suffix and accent normalization", () => {
  const first = fixture();
  const second = fixture({
    id: "provider-2",
    source: "other-feed",
    sourceObservedAt: 200,
    home: { name: "Emmen" },
    away: { name: "Helmond Sport FC" }
  });
  const result = dedupeTopTrendFixtures([first, second], "2026-12-14");
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "provider-2");
});

test("keeps men's and women's fixtures separate", () => {
  const men = fixture({ home: { name: "Arsenal" }, away: { name: "Chelsea" } });
  const women = fixture({ home: { name: "Arsenal Women" }, away: { name: "Chelsea Women" } });
  assert.equal(dedupeTopTrendFixtures([men, women], "2026-12-14").length, 2);
});

test("keeps age-group fixtures separate", () => {
  const senior = fixture({ home: { name: "Ajax" }, away: { name: "PSV" } });
  const u21 = fixture({ home: { name: "Ajax U21" }, away: { name: "PSV U21" } });
  assert.equal(dedupeTopTrendFixtures([senior, u21], "2026-12-14").length, 2);
});

test("keeps same teams in different competitions or dates separate", () => {
  const league = fixture();
  const cup = fixture({ league: "KNVB Beker", leagueCode: "ned.cup" });
  const nextDate = fixture({ dateISO: "2026-12-15", kickoffAt: Date.parse("2026-12-15T20:00:00Z") });
  assert.equal(dedupeTopTrendFixtures([league, cup, nextDate], "2026-12-14").length, 3);
});

test("keeps same pairing with clearly different kick-off times separate", () => {
  const early = fixture({ kickoffAt: Date.parse("2026-12-14T08:00:00Z") });
  const late = fixture({ id: "later", kickoffAt: Date.parse("2026-12-14T20:00:00Z") });
  assert.equal(dedupeTopTrendFixtures([early, late], "2026-12-14").length, 2);
});

test("keeps different fixture IDs separate when either kick-off time is missing", () => {
  const timed = fixture({ id: "timed" });
  const untimed = fixture({ id: "untimed", kickoffAt: null });
  assert.equal(dedupeTopTrendFixtures([timed, untimed], "2026-12-14").length, 2);
});

test("deduplicates the same fixture ID when kick-off time is missing", () => {
  const first = fixture({ id: "same", kickoffAt: null });
  const second = fixture({ id: "same", kickoffAt: null, state: "in" });
  const result = dedupeTopTrendFixtures([first, second], "2026-12-14");
  assert.equal(result.length, 1);
  assert.equal(result[0].state, "in");
});

test("prefers the live record over a stale pre-match duplicate", () => {
  const upcoming = fixture({ state: "pre", id: "pre" });
  const live = fixture({ state: "in", id: "live", clock: "47′" });
  const result = dedupeTopTrendFixtures([upcoming, live], "2026-12-14");
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "live");
});

test("retains records with incomplete fixture identity rather than guessing", () => {
  const incomplete = fixture({ home: { name: "" } });
  assert.equal(dedupeTopTrendFixtures([incomplete, incomplete], "2026-12-14").length, 2);
});

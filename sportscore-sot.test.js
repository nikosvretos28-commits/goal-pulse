"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseSportScoreSot,
  getSportScoreSotPriority,
  getSportScoreSotRefreshIntervalMs,
  shouldRefreshSportScoreDetail,
  getSportScore429CooldownMs
} = require("./sportscore-sot");

const home = "Kozani FC";
const away = "Asteras";

test("parses exact SOT labels from direct feed and nested detail payloads", () => {
  const payload = { data: { fixture: {
    home: { name: home }, away: { name: away },
    stats: [{ name: "Shots on Target", home: "4", away: "2" }]
  } } };
  assert.deepEqual(parseSportScoreSot(payload, home, away), {
    home: 4, away: 2, available: true, orientation: "same"
  });
});

test("recognizes an exact SOT machine key even when the display name is generic", () => {
  const payload = {
    home: { name: home }, away: { name: away },
    stats: [{ name: "Shots", key: "shots_on_target", home: "6", away: "3" }]
  };
  assert.deepEqual(parseSportScoreSot(payload, home, away), {
    home: 6, away: 3, available: true, orientation: "same"
  });
});

test("normalizes camelCase SOT labels without accepting total shots", () => {
  const payload = {
    home: { name: home }, away: { name: away },
    statLabels: [{ displayName: "shotsOnTarget", home: 7, away: 4 }]
  };
  assert.deepEqual(parseSportScoreSot(payload, home, away), {
    home: 7, away: 4, available: true, orientation: "same"
  });
});

test("rejects qualified SOT labels and total shots", () => {
  const payload = { home: { name: home }, away: { name: away }, stats: [
    { key: "shots_on_target_inside_box", home: 4, away: 2 },
    { key: "total_shots", home: 12, away: 8 }
  ] };
  const parsed = parseSportScoreSot(payload, home, away);
  assert.equal(parsed.home, null);
  assert.equal(parsed.away, null);
  assert.equal(parsed.available, false);
});

test("preserves zero as a real value and distinguishes it from missing SOT", () => {
  const zero = parseSportScoreSot({
    home: { name: home }, away: { name: away },
    stats: [{ key: "sot", home: 0, away: "0" }]
  }, home, away);
  const missing = parseSportScoreSot({
    home: { name: home }, away: { name: away },
    stats: [{ key: "total_shots", home: 0, away: 0 }]
  }, home, away);
  assert.deepEqual([zero.home, zero.away, zero.available], [0, 0, true]);
  assert.deepEqual([missing.home, missing.away, missing.available], [null, null, false]);
});

test("reorients values when provider home and away are reversed", () => {
  const parsed = parseSportScoreSot({
    home: { name: away }, away: { name: home },
    stats: [{ key: "shots_on_target", home: 1, away: 5 }]
  }, home, away);
  assert.deepEqual(parsed, { home: 5, away: 1, available: true, orientation: "reversed" });
});

test("fails closed when team identity cannot be verified", () => {
  const parsed = parseSportScoreSot({
    stats: [{ key: "sot", home: 5, away: 1 }]
  }, home, away);
  assert.equal(parsed.available, false);
  assert.equal(parsed.home, null);
});

test("prioritizes both positive teams, then one positive team, unknown, then 0-0", () => {
  assert.equal(getSportScoreSotPriority({ home: 3, away: 2 }), 0);
  assert.equal(getSportScoreSotPriority({ home: 0, away: 2 }), 1);
  assert.equal(getSportScoreSotPriority({ home: 2, away: null }), 1);
  assert.equal(getSportScoreSotPriority({ home: null, away: null }), 2);
  assert.equal(getSportScoreSotPriority({ home: 0, away: 0 }), 3);
});

test("uses 75 seconds when positive SOT exists and 180 seconds otherwise", () => {
  assert.equal(getSportScoreSotRefreshIntervalMs({ home: 1, away: null }), 75_000);
  assert.equal(getSportScoreSotRefreshIntervalMs({ home: 0, away: 0 }), 180_000);
  assert.equal(getSportScoreSotRefreshIntervalMs({ home: null, away: null }), 180_000);
});

test("refresh gate waits 75 seconds for positive SOT and 180 seconds for no positive SOT", () => {
  assert.equal(shouldRefreshSportScoreDetail({ lastRequestAt: 1000, now: 75999, parsed: { home: 2, away: 1 } }), false);
  assert.equal(shouldRefreshSportScoreDetail({ lastRequestAt: 1000, now: 76000, parsed: { home: 2, away: 1 } }), true);
  assert.equal(shouldRefreshSportScoreDetail({ lastRequestAt: 1000, now: 180999, parsed: { home: 0, away: 0 } }), false);
  assert.equal(shouldRefreshSportScoreDetail({ lastRequestAt: 1000, now: 181000, parsed: { home: null, away: null } }), true);
});
test("a fresh cached detail remains reusable without an outbound refresh", () => {
  assert.equal(shouldRefreshSportScoreDetail({ lastRequestAt: 1000, now: 2000, parsed: { home: 0, away: 0 }, cacheFresh: true }), true);
});


test("uses bounded 75s/150s/180s exponential cooldown after SportScore 429", () => {
  assert.equal(getSportScore429CooldownMs(1), 75_000);
  assert.equal(getSportScore429CooldownMs(2), 150_000);
  assert.equal(getSportScore429CooldownMs(3), 180_000);
  assert.equal(getSportScore429CooldownMs(8), 180_000);
});

test("honors a valid provider Retry-After value over the fallback cooldown", () => {
  assert.equal(getSportScore429CooldownMs(1, 240_000), 240_000);
  assert.equal(getSportScore429CooldownMs(2, null), 150_000);
});

"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseSportScoreSot,
  getSportScoreSotPriority,
  getSportScoreSotRefreshIntervalMs,
  getSportScoreAdaptiveRefreshScale,
  getSportScoreAdaptiveRefreshIntervalMs,
  sortSportScoreRefreshCandidates,
  shouldRefreshSportScoreDetail,
  getSportScore429CooldownMs,
  getSportScore429Diagnostic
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

test("normalizes FK and KF club labels in SportScore team matching", () => {
  const parsed = parseSportScoreSot({
    home: { name: "KF Drenica Skenderaj" }, away: { name: "Corum FK" },
    stats: [{ key: "sot", home: 3, away: 1 }]
  }, "Drenica Skenderaj", "Corum");
  assert.deepEqual(parsed, { home: 3, away: 1, available: true, orientation: "same" });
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


test("adaptive refresh scale fits mixed fixture demand inside the 12-per-minute budget", () => {
  const fixtures = [
    ...Array.from({ length: 17 }, () => ({ home: 2, away: 1 })),
    ...Array.from({ length: 6 }, () => ({ home: null, away: null }))
  ];
  const scale = getSportScoreAdaptiveRefreshScale(fixtures, 12, 60_000);
  assert.ok(scale > 1);
  const plannedRequestsPerMinute = fixtures.reduce(
    (sum, parsed) => sum + 60_000 / getSportScoreAdaptiveRefreshIntervalMs(parsed, scale),
    0
  );
  assert.ok(plannedRequestsPerMinute <= 12);
  assert.ok(plannedRequestsPerMinute > 11.9);
});

test("adaptive refresh keeps positive SOT faster than unknown or zero SOT", () => {
  const scale = getSportScoreAdaptiveRefreshScale([
    { home: 3, away: 1 }, { home: 0, away: 0 }, { home: null, away: null }
  ], 12, 60_000);
  assert.ok(getSportScoreAdaptiveRefreshIntervalMs({ home: 3, away: 1 }, scale) <
    getSportScoreAdaptiveRefreshIntervalMs({ home: 0, away: 0 }, scale));
  assert.equal(getSportScoreAdaptiveRefreshIntervalMs({ home: null, away: null }, scale),
    getSportScoreAdaptiveRefreshIntervalMs({ home: 0, away: 0 }, scale));
});

test("adaptive interval is honored by the refresh gate", () => {
  const parsed = { home: 2, away: 1 };
  const interval = getSportScoreAdaptiveRefreshIntervalMs(parsed, 2);
  assert.equal(shouldRefreshSportScoreDetail({ lastRequestAt: 1000, now: 1000 + interval - 1, parsed, refreshIntervalMs: interval }), false);
  assert.equal(shouldRefreshSportScoreDetail({ lastRequestAt: 1000, now: 1000 + interval, parsed, refreshIntervalMs: interval }), true);
});

test("adaptive scheduling never reduces the configured 75s/180s base intervals", () => {
  for (const parsed of [{ home: 2, away: 1 }, { home: 0, away: 0 }, { home: null, away: null }]) {
    assert.ok(getSportScoreAdaptiveRefreshIntervalMs(parsed, 1) >= getSportScoreSotRefreshIntervalMs(parsed));
  }
});


test("refresh candidate ordering prioritizes longest cycle wait before overdue age and SOT", () => {
  const entries = [
    { item: "not-due", index: 0, requestCandidate: false, overdueMs: -1000, priority: 0 },
    { item: "recent-positive", index: 1, requestCandidate: true, cyclesWaiting: 1, overdueMs: 1000, priority: 0 },
    { item: "old-unknown", index: 2, requestCandidate: true, cyclesWaiting: 4, overdueMs: 30000, priority: 2 },
    { item: "old-positive", index: 3, requestCandidate: true, cyclesWaiting: 4, overdueMs: 30000, priority: 0 },
    { item: "longest-wait", index: 4, requestCandidate: true, cyclesWaiting: 7, overdueMs: 0, priority: 3 }
  ];
  const sorted = sortSportScoreRefreshCandidates(entries);
  assert.deepEqual(sorted.map(entry => entry.item), [
    "longest-wait", "old-positive", "old-unknown", "recent-positive", "not-due"
  ]);
  assert.equal(entries[0].item, "not-due", "sorting must not mutate the caller's array");
});

test("SportScore SOT parser rejects blank and malformed numeric strings but preserves explicit zero", () => {
  for (const raw of [null, undefined, "", "   ", "3abc", "abc", -1]) {
    const parsed = parseSportScoreSot({ home: { name: home }, away: { name: away },
      stats: [{ key: "sot", home: raw, away: 1 }] }, home, away);
    assert.equal(parsed.home, null, String(raw));
  }
  const zero = parseSportScoreSot({ home: { name: home }, away: { name: away },
    stats: [{ key: "sot", home: "0", away: "1,5" }] }, home, away);
  assert.equal(zero.home, 0);
  assert.equal(zero.away, 1.5);
});

test("SportScore parser distinguishes explicit zero from all invalid raw values", () => {
  for (const raw of [null, undefined, "", " ", "N/A", "-", "abc", "3abc", NaN, Infinity, -Infinity, -1, {}, []]) {
    const result = parseSportScoreSot({ home: { name: home }, away: { name: away },
      stats: [{ key: "sot", home: raw, away: 1 }] }, home, away);
    assert.equal(result.home, null, String(raw));
  }
  const zero = parseSportScoreSot({ home: { name: home }, away: { name: away },
    stats: [{ key: "sot", home: "0%", away: 0 }] }, home, away);
  assert.equal(zero.home, 0);
  assert.equal(zero.away, 0);
});


test("extracts safe provider rate-limit headers and structured error details", () => {
  const values = new Map([
    ["retry-after", "90"],
    ["x-ratelimit-limit", "12"],
    ["x-ratelimit-remaining", "0"],
    ["x-ratelimit-reset", "1797253320"],
    ["x-request-id", "req-abc123"]
  ]);
  const response = { headers: { get: name => values.get(name) ?? null } };
  assert.deepEqual(getSportScore429Diagnostic(response, {
    error: { code: "RATE_LIMITED", message: "Too many detail requests" }
  }), {
    retryAfterHeader: "90",
    rateLimitLimit: "12",
    rateLimitRemaining: "0",
    rateLimitReset: "1797253320",
    providerRequestId: "req-abc123",
    providerErrorCode: "RATE_LIMITED",
    providerErrorMessage: "Too many detail requests"
  });
});

test("does not expose raw payloads or throw when rate-limit metadata is absent", () => {
  assert.deepEqual(getSportScore429Diagnostic({ headers: { get: () => null } }, null), {
    retryAfterHeader: null,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitReset: null,
    providerRequestId: null,
    providerErrorCode: null,
    providerErrorMessage: null
  });
});

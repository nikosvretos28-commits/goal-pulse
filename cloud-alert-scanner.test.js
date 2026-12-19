"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createCloudAlertScanner, numericMinute, matchPeriod, getRecentSot10 } = require("./cloud-alert-scanner");

test("Cloud Alert live-metrics collection has enough time for the shared provider collector", () => {
  const scanner = require("node:fs").readFileSync(require("node:path").join(__dirname, "cloud-alert-scanner.js"), "utf8");
  const start = scanner.indexOf('"/api/live-metrics?date="');
  const end = scanner.indexOf('if (!response.ok) throw new Error("live metrics returned HTTP "', start);
  assert.ok(start >= 0 && end > start, "expected the Cloud Alert live-metrics request");
  assert.match(scanner.slice(start, end), /AbortSignal\.timeout\(90_000\)/,
    "Cloud Alert must not abort the shared live-metrics collector after 25 seconds");
});

test("parses stoppage time without losing added minutes", () => {
  assert.equal(numericMinute("45+3′"), 48);
  assert.equal(numericMinute("90+4"), 94);
  assert.equal(numericMinute("HT"), null);
});

test("live-metrics supplies Cloud Alert with explicit period and signal-time score fields", () => {
  const server = require("node:fs").readFileSync(require("node:path").join(__dirname, "server.js"), "utf8");
  const start = server.indexOf("const liveStatusText = String(");
  const end = server.indexOf("minute: normalizeLiveMinute(", start);
  assert.ok(start >= 0 && end > start, "live-metrics match normalization must expose provider status");
  const mapping = server.slice(start, end);
  assert.match(mapping, /statusText: liveStatusText/);
  assert.match(mapping, /status: liveStatus/);
  assert.match(mapping, /homeScore: validScore\(homeScoreRaw\)/);
  assert.match(mapping, /awayScore: validScore\(awayScoreRaw\)/);
});

test("classifies regular halves and excludes HT, extra time, penalties and finished matches", () => {
  assert.equal(matchPeriod({ statusText: "1st Half" }, 45), "1H");
  assert.equal(matchPeriod({ statusText: "2nd Half" }, 46), "2H");
  assert.equal(matchPeriod({ statusText: "Half Time" }, 45), null);
  assert.equal(matchPeriod({ statusText: "Extra Time" }, 95), null);
  assert.equal(matchPeriod({ statusText: "Penalty Shootout" }, 120), null);
  assert.equal(matchPeriod({ statusText: "FT" }, 90), null);
  assert.equal(matchPeriod({ statusText: "Finished" }, 90), null);
  assert.equal(matchPeriod({ statusText: "Postponed" }, 0), null);
  assert.equal(matchPeriod({}, 48), null, "45+ stoppage cannot be assumed to be the second half");
  assert.equal(matchPeriod({}, 45), "1H");
});

test("accepts only a measured ten-minute SOT window", () => {
  const match = { trend: { window10m: { available: true, sampleMinutes: 10, teams: [
    { shotsOnTarget: 1 }, { shotsOnTarget: 2 }
  ] } } };
  assert.equal(getRecentSot10(match), 3);
  assert.equal(getRecentSot10({ trend: { window10m: { available: true, sampleMinutes: 4, teams: [{shotsOnTarget:1},{shotsOnTarget:2}] } } }), null);
});

test("independent scanner persists shadow candidates but never invokes push delivery", async () => {
  let clock = Date.parse("2026-11-20T07:30:00Z");
  const saved = [];
  const snapshots = [];
  const runtime = {
    async recordSnapshot(sample) {
      snapshots.push(sample);
      return { valid: true, value: 1 };
    },
    async recordShadowCandidate(candidate) {
      saved.push(candidate);
      return { saved: true };
    },
    async processCandidate() {
      throw new Error("push delivery must never be called by the shadow scanner");
    }
  };
  const match = {
    eventId: "fixture-1", home: "Home", away: "Away", minute: "15",
    statusText: "1st Half", statsAvailable: true, statsSource: "ESPN+PitchAPI",
    homeScore: 0, awayScore: 0,
    teams: [
      { homeAway: "home", shotsOnTarget: 3 },
      { homeAway: "away", shotsOnTarget: 2 }
    ],
    trend: { window10m: { available: false, sampleMinutes: null, teams: [] } }
  };
  const requestedUrls = [];
  const fetchImpl = async url => {
    requestedUrls.push(url);
    return {
    ok: true,
    async json() { return { updatedAt: new Date(clock).toISOString(), matches: [match] }; }
  };
  };
  const scanner = createCloudAlertScanner({
    baseUrl: "http://127.0.0.1:3000",
    runtime,
    fetchImpl,
    now: () => clock,
    logger: { info() {}, warn() {} }
  });
  const first = await scanner.runOnce();
  assert.equal(first.qualified, 0);
  clock += 60_000;
  const second = await scanner.runOnce();
  assert.equal(second.qualified, 1);
  assert.equal(snapshots.length, 2);
  assert.equal(saved.length, 1);
  assert.ok(requestedUrls.every(url => url.includes("scope=cloud-alert")));
  assert.deepEqual(saved[0].triggers, ["EARLY_1H"]);
});

test("routes confirmed qualified candidates through push delivery only when enabled", async () => {
  let clock = Date.parse("2026-11-20T07:30:00Z");
  let pushes = 0;
  const match = {
    eventId: "fixture-push-enabled", home: "Home", away: "Away", minute: "15",
    statusText: "1st Half", statsAvailable: true, statsSource: "ESPN+PitchAPI",
    homeScore: 0, awayScore: 0,
    teams: [
      { homeAway: "home", shotsOnTarget: 3 },
      { homeAway: "away", shotsOnTarget: 2 }
    ]
  };
  const runtime = {
    async recordSnapshot() { return { valid: true, value: 1 }; },
    async recordShadowCandidate() { throw new Error("shadow path must not run when push is enabled"); },
    async processCandidate(candidate) {
      pushes++;
      assert.equal(candidate.matchId, "fixture-push-enabled");
      return { ok: true, pushed: true, sent: 1, failed: 0 };
    }
  };
  const scanner = createCloudAlertScanner({
    baseUrl: "http://127.0.0.1:3000", runtime, pushEnabled: true,
    fetchImpl: async () => ({
      ok: true,
      async json() { return { updatedAt: new Date(clock).toISOString(), matches: [match] }; }
    }),
    now: () => clock,
    logger: { info() {}, warn() {} }
  });
  await scanner.runOnce();
  clock += 60_000;
  const result = await scanner.runOnce();
  assert.equal(result.mode, "push-enabled");
  assert.equal(result.delivered, 1);
  assert.equal(pushes, 1);
});

test("rejects blank SOT values instead of coercing them to zero", () => {
  const { getTeamSot } = require("./cloud-alert-scanner");
  assert.equal(getTeamSot({ teams: [
    { homeAway: "home", shotsOnTarget: " " },
    { homeAway: "away", shotsOnTarget: "2" }
  ] }), null);
  assert.equal(getRecentSot10({ trend: { window10m: {
    available: true, sampleMinutes: 10,
    teams: [{ shotsOnTarget: "" }, { shotsOnTarget: 1 }]
  } } }), null);
});

test("a provider SOT regression resets the two-sample confirmation window", async () => {
  let clock = Date.parse("2026-11-20T08:10:00Z");
  let sampleIndex = 0;
  const values = [[6, 4], [5, 4], [6, 4], [6, 4]];
  const saved = [];
  const match = () => ({
    eventId: "fixture-regression", home: "Home", away: "Away", minute: "40",
    statusText: "1st Half", statsAvailable: true, statsSource: "ESPN",
    homeScore: 0, awayScore: 0,
    teams: [
      { homeAway: "home", shotsOnTarget: values[sampleIndex][0] },
      { homeAway: "away", shotsOnTarget: values[sampleIndex][1] }
    ],
    trend: { window10m: { available: true, sampleMinutes: 10, teams: [
      { shotsOnTarget: 1 }, { shotsOnTarget: 1 }
    ] } }
  });
  const runtime = {
    async recordSnapshot() {
      return { valid: true, value: 1, recentSot10: 2, recentSot10Valid: true };
    },
    async recordShadowCandidate(candidate) { saved.push(candidate); return { saved: true }; }
  };
  const scanner = createCloudAlertScanner({
    baseUrl: "http://127.0.0.1:3000", runtime,
    fetchImpl: async () => ({
      ok: true,
      async json() {
        const body = { updatedAt: new Date(clock).toISOString(), matches: [match()] };
        sampleIndex++;
        return body;
      }
    }),
    now: () => clock,
    logger: { info() {}, warn() {} }
  });
  const results = [];
  for (let i = 0; i < values.length; i++) {
    results.push(await scanner.runOnce());
    clock += 60_000;
  }
  assert.deepEqual(results.map(result => result.qualified), [0, 0, 0, 1]);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].confirmation, "two_monotonic_samples");
});

test("cumulative SOT correction quarantines even an otherwise valid R10 trigger", async () => {
  let clock = Date.parse("2026-11-20T08:20:00Z");
  const saved = [];
  const match = {
    eventId: "fixture-correction", home: "Home", away: "Away", minute: "40",
    statusText: "1st Half", statsAvailable: true, statsSource: "ESPN",
    homeScore: 0, awayScore: 0,
    teams: [
      { homeAway: "home", shotsOnTarget: 6 },
      { homeAway: "away", shotsOnTarget: 4 }
    ],
    trend: { window10m: { available: true, sampleMinutes: 10, teams: [
      { shotsOnTarget: 1 }, { shotsOnTarget: 1 }
    ] } }
  };
  const scanner = createCloudAlertScanner({
    baseUrl: "http://127.0.0.1:3000",
    runtime: {
      async recordSnapshot() {
        return { valid: false, value: null, reason: "cumulative_sot_regression" };
      },
      async recordShadowCandidate(candidate) { saved.push(candidate); return { saved: true }; }
    },
    fetchImpl: async () => ({
      ok: true, async json() {
        return { updatedAt: new Date(clock).toISOString(), matches: [match] };
      }
    }),
    now: () => clock,
    logger: { info() {}, warn() {} }
  });
  for (let i = 0; i < 4; i++) {
    const result = await scanner.runOnce();
    assert.equal(result.qualified, 0);
    clock += 60_000;
  }
  assert.equal(saved.length, 0);
});

test("reads rolling SOT by home/away identity rather than provider array order", () => {
  const value = getRecentSot10({ trend: { window10m: {
    available: true, sampleMinutes: 10,
    teams: [
      { homeAway: "away", shotsOnTarget: 3 },
      { homeAway: "home", shotsOnTarget: 1 }
    ]
  } } });
  assert.equal(value, 4);
});

test("PitchAPI live-metrics carries normalized half status into Cloud Alert period detection", () => {
  const server = require("node:fs").readFileSync(require("node:path").join(__dirname, "server.js"), "utf8");
  const start = server.indexOf('statsSource: fallbackSupplied ? "PitchAPI+SportScore" : "PitchAPI"');
  const end = server.indexOf("teams: values", start);
  assert.ok(start >= 0 && end > start, "PitchAPI live-metrics normalization must expose provider status");
  const mapping = server.slice(start, end);
  assert.match(mapping, /status: event\.status\?\.type\?\.state/);
  assert.match(mapping, /statusText: event\.status\?\.type\?\.name/);
  assert.equal(matchPeriod({ status: "in", statusText: "Second Half" }, 68), "2H");
});

test("Cloud scanner loads a pending historical scoreboard for settlement", async () => {
  const clock = Date.parse("2026-11-20T07:30:00Z");
  let reconciled = null;
  const requested = [];
  const scanner = createCloudAlertScanner({
    baseUrl: "http://127.0.0.1:3000",
    runtime: { async recordSnapshot() { return { valid: true, value: 1 }; }, async recordShadowCandidate() { return { saved: true }; } },
    settlement: {
      async pendingFixtureDates() { return ["20261119"]; },
      async reconcileScoreboard(body) { reconciled = body; return { ok: true, processed: 1 }; }
    },
    fetchImpl: async url => {
      requested.push(String(url));
      if (String(url).includes("/api/live-metrics")) {
        return { ok: true, async json() { return { updatedAt: new Date(clock).toISOString(), matches: [] }; } };
      }
      if (String(url).endsWith("date=20261120")) {
        return { ok: true, async json() { return { feeds: [{ code: "today", events: [{ id: "today-fixture" }] }] }; } };
      }
      if (String(url).endsWith("date=20261119")) {
        return { ok: true, async json() { return { feeds: [{ code: "yesterday", events: [{ id: "old-fixture" }] }] }; } };
      }
      throw new Error("unexpected URL: " + url);
    },
    now: () => clock,
    logger: { info() {}, warn() {} }
  });
  await scanner.runOnce();
  assert.ok(requested.some(url => url.endsWith("date=20261119")));
  assert.deepEqual(reconciled.feeds.flatMap(feed => feed.events.map(event => event.id)),
    ["today-fixture", "old-fixture"]);
});


test("Cloud scanner paginates every pending historical date beyond 30 without skips", async () => {
  let clock = Date.parse("2026-11-20T07:30:00Z");
  const dates = Array.from({ length: 37 }, (_, index) => {
    const d = new Date(Date.UTC(2026, 10, 19 - index));
    return d.toISOString().slice(0, 10).replace(/-/g, "");
  });
  const visited = [];
  let reconciliations = 0;
  const scanner = createCloudAlertScanner({
    baseUrl: "http://127.0.0.1:3000",
    runtime: { async recordSnapshot() { return { valid: true, value: 1 }; }, async recordShadowCandidate() { return { saved: true }; } },
    settlement: {
      async pendingFixtureDates(limit, beforeDate) {
        const remaining = dates.filter(value => !beforeDate || value < beforeDate);
        return remaining.slice(0, limit);
      },
      async reconcileScoreboard() { reconciliations++; return { ok: true, processed: 1 }; }
    },
    fetchImpl: async url => {
      const value = String(url);
      if (value.includes("/api/live-metrics")) {
        return { ok: true, async json() { return { updatedAt: new Date(clock).toISOString(), matches: [] }; } };
      }
      const match = value.match(/\/api\/scoreboard\?date=(\d{8})$/);
      if (match) {
        if (match[1] !== "20261120") visited.push(match[1]);
        return { ok: true, async json() { return { feeds: [{ code: "history", events: [{ id: match[1] }] }] }; } };
      }
      throw new Error("unexpected URL: " + value);
    },
    now: () => clock,
    logger: { info() {}, warn() {} }
  });
  for (let index = 0; index < dates.length; index++) {
    await scanner.runOnce();
    clock += 15 * 60 * 1000;
  }
  assert.equal(visited.length, 37);
  assert.deepEqual(visited, dates);
  assert.equal(new Set(visited).size, 37, "no historical date may be processed twice in one cycle");
  assert.equal(reconciliations, 37);
});
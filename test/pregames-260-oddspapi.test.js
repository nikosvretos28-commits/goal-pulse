"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createPregameOddsPapiClient } = require("../pregames-260-oddspapi");
const NOW = Date.parse("2026-12-19T10:00:00.000Z");
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("requires a server-side API key", () => {
  assert.throws(() => createPregameOddsPapiClient({}), /API key/);
});

test("requests and returns only upcoming soccer fixtures with pregame odds", async () => {
  let requested;
  const client = createPregameOddsPapiClient({ apiKey: "secret", clock: () => NOW, fetchImpl: async url => {
    requested = new URL(url);
    return response([
      { fixtureId: "id-good", sportId: 10, statusId: 0, hasOdds: true, startTime: "2026-12-19T12:00:00Z", participant1Name: "A", participant2Name: "B" },
      { fixtureId: "id-live", sportId: 10, statusId: 1, hasOdds: true, startTime: "2026-12-19T12:10:00Z" },
      { fixtureId: "id-no-odds", sportId: 10, statusId: 0, hasOdds: false, startTime: "2026-12-19T12:20:00Z" },
      { fixtureId: "id-other-sport", sportId: 11, statusId: 0, hasOdds: true, startTime: "2026-12-19T12:30:00Z" }
    ]);
  }});
  const rows = await client.listUpcomingFixtures({ from: "2026-12-19T10:00:00Z", to: "2026-12-20T10:00:00Z" });
  assert.equal(requested.searchParams.get("statusId"), "0");
  assert.equal(requested.searchParams.get("hasOdds"), "true");
  assert.equal(requested.searchParams.get("sportId"), "10");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fixtureId, "id-good");
});

test("rejects windows beyond seven days and invalid result limits", async () => {
  const client = createPregameOddsPapiClient({ apiKey: "secret", clock: () => NOW, fetchImpl: async () => response([]) });
  await assert.rejects(client.listUpcomingFixtures({ from: "2026-12-19T10:00:00Z", to: "2026-12-27T10:00:00Z" }), /no longer than 7 days/);
  await assert.rejects(client.listUpcomingFixtures({ from: "2026-12-19T10:00:00Z", to: "2026-12-20T10:00:00Z", limit: 51 }), /limit/);
});

test("returns only active quotes with market and outcome metadata", async () => {
  const client = createPregameOddsPapiClient({ apiKey: "secret", clock: () => NOW, fetchImpl: async url => {
    if (new URL(url).pathname.endsWith("/markets"))
      return response([{ marketId: 101, marketName: "Full Time Result", marketType: "1x2", period: "full_time", outcomes: [{ outcomeId: 1, outcomeName: "Home" }] }]);
    return response({ fixtureId: "id123", statusId: 0, updatedAt: "2026-12-19T09:59:00Z", bookmakerOdds: {
      bookA: { bookmakerIsActive: true, markets: { "101": { marketActive: true, outcomes: {
        "1": { players: { "0": { active: true, price: 2.75, changedAt: "2026-12-19T09:58:00Z" } } },
        "2": { players: { "0": { active: false, price: 3.2 } } },
        "3": { players: { "0": { active: true, price: 1 } } }
      } } } },
      bookB: { bookmakerIsActive: false, markets: {} }
    }});
  }});
  const result = await client.getFixtureOdds("id123");
  assert.equal(result.available, true);
  assert.equal(result.quotes.length, 1);
  assert.equal(result.quotes[0].price, 2.75);
  assert.equal(result.quotes[0].marketName, "Full Time Result");
  assert.equal(result.quotes[0].outcomeName, "Home");
});

test("fails closed for live or mismatched fixture odds", async () => {
  const client = createPregameOddsPapiClient({ apiKey: "secret", fetchImpl: async url =>
    new URL(url).pathname.endsWith("/markets") ? response([]) : response({ fixtureId: "id-other", statusId: 1, bookmakerOdds: {} })
  });
  const result = await client.getFixtureOdds("id123");
  assert.equal(result.available, false);
  assert.equal(result.reason, "pregame_odds_unavailable");
});


test("429 RATE_LIMITED honors OddsPapi retryMs before retrying", async () => {
  let now = NOW, calls = 0;
  const delays = [];
  const client = createPregameOddsPapiClient({
    apiKey: "secret", clock: () => now,
    sleepImpl: async ms => { delays.push(ms); now += ms; },
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return response({ error: { code: "RATE_LIMITED", retryMs: 2500 } }, 429);
      return response([{ fixtureId: "id-retried", sportId: 10, statusId: 0, hasOdds: true, startTime: "2026-12-19T12:00:00Z", participant1Name: "A", participant2Name: "B" }]);
    },
    logger: { info() {} }
  });
  const rows = await client.listUpcomingFixtures({ from: "2026-12-19T10:00:00Z", to: "2026-12-20T10:00:00Z" });
  assert.equal(rows[0].fixtureId, "id-retried");
  assert.equal(calls, 2);
  assert.ok(delays.includes(2500));
});

test("REQUEST_LIMIT_EXCEEDED is not retried and exposes the provider cooldown", async () => {
  let calls = 0;
  const client = createPregameOddsPapiClient({
    apiKey: "secret", clock: () => NOW,
    fetchImpl: async () => { calls += 1; return response({ error: { code: "REQUEST_LIMIT_EXCEEDED", retryMs: 3600000 } }, 429); },
    logger: { info() {} }
  });
  await assert.rejects(
    client.listUpcomingFixtures({ from: "2026-12-19T10:00:00Z", to: "2026-12-20T10:00:00Z" }),
    error => error.status === 429 && error.code === "REQUEST_LIMIT_EXCEEDED" && error.retryAfterMs === 3600000
  );
  assert.equal(calls, 1);
});

test("network fetch failure uses bounded backoff and retries once", async () => {
  let now = NOW, calls = 0;
  const delays = [];
  const client = createPregameOddsPapiClient({
    apiKey: "secret", clock: () => now,
    sleepImpl: async ms => { delays.push(ms); now += ms; },
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) throw new TypeError("fetch failed");
      return response([]);
    },
    logger: { info() {} }
  });
  const rows = await client.listUpcomingFixtures({ from: "2026-12-19T10:00:00Z", to: "2026-12-20T10:00:00Z" });
  assert.deepEqual(rows, []);
  assert.equal(calls, 2);
  assert.ok(delays.includes(1000));
});

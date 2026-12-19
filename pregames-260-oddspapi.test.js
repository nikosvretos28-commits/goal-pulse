"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPregameOddsPapiClient } = require("./pregames-260-oddspapi");

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function captureLog(events) {
  return {
    info: line => {
      assert.equal(typeof line, "string", "diagnostics must be emitted as one-line JSON strings");
      assert.equal(line.includes("\n"), false, "each diagnostic must occupy one log line");
      events.push(JSON.parse(line));
    }
  };
}

test("OddsPapi diagnostics separate odds and markets calls and never log secrets", async () => {
  const events = [];
  const secret = "test-api-key-do-not-log";
  const client = createPregameOddsPapiClient({
    apiKey: secret,
    logger: captureLog(events),
    fetchImpl: async url => {
      const parsed = new URL(url);
      assert.equal(parsed.searchParams.get("apiKey"), secret);
      if (parsed.pathname.endsWith("/odds")) {
        return response(200, {
          fixtureId: "id88412", statusId: 0, updatedAt: "2026-12-19T12:15:00.000Z",
          bookmakerOdds: {
            ExampleBook: {
              markets: {
                "1": { outcomes: { "1": { players: { "0": { active: true, price: 2.8 } } } } }
              }
            }
          }
        });
      }
      return response(200, [{ marketId: "1", marketName: "Match Result", outcomes: [{ outcomeId: "1", outcomeName: "Home" }] }]);
    }
  });

  const result = await client.getFixtureOdds("id88412");
  assert.equal(result.available, true);
  assert.deepEqual(events.map(event => event.call).sort(), ["markets", "odds", "total"]);
  assert.ok(events.every(event => event.event === "oddspapi.fetch"));
  assert.ok(events.every(event => !JSON.stringify(event).includes(secret)));
  assert.ok(events.every(event => Number.isFinite(event.duration_ms)));
  assert.ok(events.filter(event => event.call !== "total").every(event => event.result === "ok"));
});

test("OddsPapi timeout is retried safely and leaves no fabricated odds", async () => {
  const events = [];
  const secret = "another-secret-key";
  let calls = 0;
  const client = createPregameOddsPapiClient({
    apiKey: secret,
    timeoutMs: 5,
    minRequestGapMs: 0,
    logger: captureLog(events),
    fetchImpl: (_url, options) => {
      calls += 1;
      return new Promise((_resolve, reject) => {
        options.signal.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        }, { once: true });
      });
    }
  });

  await assert.rejects(client.getFixtureOdds("id88412"), { name: "AbortError" });
  assert.equal(calls, 3);
  const callEvents = events.filter(event => event.call === "markets" || event.call === "odds");
  assert.equal(callEvents.length, 1);
  assert.equal(callEvents[0].result, "timeout");
  assert.equal(callEvents[0].abort_source, "timeout");
  assert.ok(callEvents[0].abort_triggered_at_ms >= 0);
  assert.ok(!JSON.stringify(events).includes(secret));
});


test("OddsPapi 429 RATE_LIMITED honors retryMs before retrying", async () => {
  const events = [];
  const secret = "retry-after-secret";
  let now = 1_000;
  let marketCalls = 0;
  const client = createPregameOddsPapiClient({
    apiKey: secret,
    clock: () => now,
    sleepImpl: async ms => { now += ms; },
    minRequestGapMs: 0,
    maxRequestsPerMinute: 10,
    logger: captureLog(events),
    fetchImpl: async url => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith("/markets")) {
        marketCalls += 1;
        if (marketCalls === 1) return response(429, { error: { code: "RATE_LIMITED", retryMs: 1_500 } });
        return response(200, [{ marketId: "1", marketName: "Match Result", outcomes: [{ outcomeId: "1", outcomeName: "Home" }] }]);
      }
      return response(200, {
        fixtureId: "id88412", statusId: 0, updatedAt: "2026-12-19T12:15:00.000Z",
        bookmakerOdds: {
          ExampleBook: {
            markets: {
              "1": {
                outcomes: {
                  "1": {
                    players: {
                      "0": { active: true, price: 2.8, changedAt: "2026-12-19T12:10:00.000Z" }
                    }
                  }
                }
              }
            }
          }
        }
      });
    }
  });

  const result = await client.getFixtureOdds("id88412");
  assert.equal(result.available, true);
  assert.equal(marketCalls, 2);
  assert.ok(now >= 2_500, "client must wait for the provider-supplied retryMs");
  assert.ok(events.some(event => event.result === "rate_limited" && event.retry_after_ms === 1_500));
  assert.ok(!JSON.stringify(events).includes(secret));
});

test("OddsPapi provider requests are capped at ten in every rolling minute", async () => {
  const secret = "rate-window-secret";
  let now = 10_000;
  const starts = [];
  const client = createPregameOddsPapiClient({
    apiKey: secret,
    clock: () => now,
    sleepImpl: async ms => { now += ms; },
    minRequestGapMs: 0,
    maxRequestsPerMinute: 10,
    logger: { info: () => {} },
    fetchImpl: async url => {
      const parsed = new URL(url);
      starts.push(now);
      if (parsed.pathname.endsWith("/markets")) {
        return response(200, [{ marketId: "1", marketName: "Match Result", outcomes: [{ outcomeId: "1", outcomeName: "Home" }] }]);
      }
      const fixtureId = parsed.searchParams.get("fixtureId");
      return response(200, {
        fixtureId, statusId: 0, updatedAt: "2026-12-19T12:15:00.000Z",
        bookmakerOdds: {
          ExampleBook: {
            markets: {
              "1": {
                outcomes: {
                  "1": {
                    players: {
                      "0": { active: true, price: 2.8 }
                    }
                  }
                }
              }
            }
          }
        }
      });
    }
  });

  await Promise.all(Array.from({ length: 11 }, (_, index) => client.getFixtureOdds("idfixture" + index)));
  assert.equal(starts.length, 12, "one markets request plus eleven fixture odds requests");
  for (const start of starts) {
    assert.ok(starts.filter(value => value >= start && value < start + 60_000).length <= 10);
  }
  assert.ok(Math.max(...starts) - Math.min(...starts) >= 60_000);
});

test("network failure is retried with backoff and never returned as odds", async () => {
  let now = 5_000;
  let calls = 0;
  const client = createPregameOddsPapiClient({
    apiKey: "network-failure-secret",
    clock: () => now,
    sleepImpl: async ms => { now += ms; },
    minRequestGapMs: 0,
    logger: { info: () => {} },
    fetchImpl: async () => { calls += 1; throw new Error("fetch failed"); }
  });
  await assert.rejects(client.getFixtureOdds("idnetworkfail"), error => error.code === "NETWORK_ERROR");
  assert.equal(calls, 3);
  assert.ok(now >= 8_000, "network retries must use increasing backoff");
});

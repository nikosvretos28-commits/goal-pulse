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

test("OddsPapi timeout diagnostics identify timeout source without logging request details", async () => {
  const events = [];
  const secret = "another-secret-key";
  const client = createPregameOddsPapiClient({
    apiKey: secret,
    timeoutMs: 5,
    logger: captureLog(events),
    fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    })
  });

  await assert.rejects(client.getFixtureOdds("id88412"), { name: "AbortError" });
  // Promise.all rejects on the first abort; let the sibling request finish its
  // own timeout and emit its independent diagnostic before inspecting events.
  await new Promise(resolve => setTimeout(resolve, 15));
  const callEvents = events.filter(event => event.call === "odds" || event.call === "markets");
  assert.equal(callEvents.length, 2);
  assert.ok(callEvents.every(event => event.result === "timeout"));
  assert.ok(callEvents.every(event => event.abort_source === "timeout"));
  assert.ok(callEvents.every(event => event.abort_triggered_at_ms >= 0));
  assert.ok(!JSON.stringify(events).includes(secret));
});

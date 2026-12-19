"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { getPregames260ProviderStatus } = require("../pregames-260-provider-bridge");

test("provider bridge detects configured GoalMatrix credentials without exposing secrets", () => {
  const status = getPregames260ProviderStatus({
    ODDSPAPI_API_KEY: "odds-secret", PITCH_API_KEY: "pitch-secret",
    SOCCER_DATA_API_KEY: "soccer-secret", GOAL_API_KEY: "goal-secret",
    SPORTAPI_API_KEY: "sport-secret"
  });
  assert.equal(status.providers.length, 5);
  assert.ok(status.providers.every(provider => provider.configured));
  assert.equal(status.providers.filter(provider => provider.pregameOddsSource).length, 1);
  assert.equal(status.secretsExposed, false);
  const serialized = JSON.stringify(status);
  for (const secret of ["odds-secret", "pitch-secret", "soccer-secret", "goal-secret", "sport-secret"]) {
    assert.equal(serialized.includes(secret), false, "provider secret must never appear in status output");
  }
  assert.ok(status.providers.filter(provider => !provider.pregameOddsSource)
    .every(provider => provider.usableForPregameModel === false));
});

test("provider bridge reports missing keys as unconfigured and excludes forbidden providers", () => {
  const status = getPregames260ProviderStatus({});
  assert.ok(status.providers.every(provider => !provider.configured));
  assert.deepEqual(status.excluded.map(provider => provider.id), ["api_football", "fbi_sports"]);
});

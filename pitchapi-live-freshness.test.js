"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { isPitchLiveDataFresh, isPitchLivePayloadFresh } = require("./pitchapi-live-freshness");

test("PitchAPI freshness requires a finite non-negative age no greater than 60 seconds", () => {
  for (const age of [0, 1, 60, "0", "12.5", "60"]) assert.equal(isPitchLiveDataFresh(age), true, String(age));
  for (const age of [undefined, null, "", " ", "NaN", "old", NaN, Infinity, -Infinity, -1, "-1", 60.01, "61", {}, []]) {
    assert.equal(isPitchLiveDataFresh(age), false, String(age));
  }
});
test("PitchAPI live payload requires live=true, non-empty rows and verified age", () => {
  const rows = [{ key: "shots_on_target", home: 0, away: 2 }];
  assert.equal(isPitchLivePayloadFresh({ live: true, age_seconds: 0 }, rows), true);
  assert.equal(isPitchLivePayloadFresh({ live: true, age_seconds: 60 }, rows), true);
  for (const age_seconds of [undefined, null, "", "N/A", NaN, Infinity, -1, 61]) {
    assert.equal(isPitchLivePayloadFresh({ live: true, age_seconds }, rows), false, String(age_seconds));
  }
  assert.equal(isPitchLivePayloadFresh({ live: false, age_seconds: 0 }, rows), false);
  assert.equal(isPitchLivePayloadFresh({ live: true, age_seconds: 0 }, []), false);
  assert.equal(isPitchLivePayloadFresh({ live: true, age_seconds: 0 }, null), false);
});

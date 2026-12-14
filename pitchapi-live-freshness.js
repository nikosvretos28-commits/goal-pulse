"use strict";

function isPitchLiveDataFresh(ageSeconds, maxAgeSeconds = 60) {
  if (typeof ageSeconds === "number") {
    return Number.isFinite(ageSeconds) && ageSeconds >= 0 && ageSeconds <= maxAgeSeconds;
  }
  if (typeof ageSeconds !== "string" || !ageSeconds.trim()) return false;
  const raw = ageSeconds.trim();
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) return false;
  const age = Number(raw);
  return Number.isFinite(age) && age >= 0 && age <= maxAgeSeconds;
}

module.exports = { isPitchLiveDataFresh };

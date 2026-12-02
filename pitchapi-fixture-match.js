"use strict";

function normalizePitchApiTeamName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function findPitchApiFixtureCandidates(fixtures, {
  homeName, awayName, kickoff, maxKickoffDeltaMs = 8 * 60 * 60 * 1000
} = {}) {
  const home = normalizePitchApiTeamName(homeName);
  const away = normalizePitchApiTeamName(awayName);
  const expectedKickoff = typeof kickoff === "number" ? kickoff : Date.parse(kickoff || "");
  if (!home || !away || !Number.isFinite(expectedKickoff) || !Array.isArray(fixtures)) return [];
  return fixtures.filter(match => {
    const pitchHome = normalizePitchApiTeamName(match?.home_team?.name || match?.home_team || match?.home);
    const pitchAway = normalizePitchApiTeamName(match?.away_team?.name || match?.away_team || match?.away);
    const sameOrientation = pitchHome === home && pitchAway === away;
    const reverseOrientation = pitchHome === away && pitchAway === home;
    if (!sameOrientation && !reverseOrientation) return false;
    const pitchKickoff = Date.parse(match?.start_time || match?.startTime || match?.date ||
      match?.kickoff || match?.time || "");
    return Number.isFinite(pitchKickoff) &&
      Math.abs(pitchKickoff - expectedKickoff) <= maxKickoffDeltaMs;
  });
}

module.exports = { normalizePitchApiTeamName, findPitchApiFixtureCandidates };

"use strict";

function findUniqueEspnLiveCandidate({
  home, away, league, kickoff, candidates = [], used = new Set(),
  normalizeTeam = value => String(value || "").trim().toLowerCase(),
  compatibleCompetitions = () => false,
  maxKickoffDeltaMs = 8 * 60 * 60 * 1000
} = {}) {
  const homeKey = normalizeTeam(home);
  const awayKey = normalizeTeam(away);
  if (!homeKey || !awayKey || !String(league || "").trim()) {
    return { candidate: null, reason: "missing_identity" };
  }
  const matches = (Array.isArray(candidates) ? candidates : []).filter(candidate => {
    if (candidate.home !== homeKey || candidate.away !== awayKey) return false;
    if (!compatibleCompetitions(league, candidate.league)) return false;
    const candidateId = String(candidate.feedCode || "") + ":" + String(candidate.event?.id || "");
    if (!candidate.event?.id || used.has(candidateId)) return false;
    const sourceKickoff = Number(kickoff);
    const targetKickoff = Number(candidate.kickoff);
    // If both feeds provide kickoff times, retain the strict time-window guard.
    // If either feed omits kickoff, exact ordered teams + compatible competition
    // are sufficient only when they identify one unique live ESPN event.
    if (Number.isFinite(sourceKickoff) && Number.isFinite(targetKickoff) &&
        Math.abs(sourceKickoff - targetKickoff) > maxKickoffDeltaMs) return false;
    return true;
  });
  if (matches.length === 1) return { candidate: matches[0], reason: "unique_exact_match" };
  return { candidate: null, reason: matches.length > 1 ? "ambiguous" : "no_candidate" };
}

module.exports = { findUniqueEspnLiveCandidate };

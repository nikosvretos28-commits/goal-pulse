"use strict";

function normalizeEspnTeamAliases(value, normalizeTeam) {
  const normalized = normalizeTeam(value);
  if (!normalized) return new Set();
  const keys = new Set([normalized]);
  const tokens = normalized.split(/\\s+/).filter(Boolean);
  if (tokens.length > 1 && /^(?:belediyespor|sfk|sfc|afc|fc|fk|sc|sk)$/.test(tokens[tokens.length - 1])) {
    keys.add(tokens.slice(0, -1).join(" "));
  }
  if (tokens.length) {
    const last = tokens[tokens.length - 1];
    if (last.length > 4 && last.endsWith("spor")) {
      keys.add([...tokens.slice(0, -1), last.slice(0, -4)].filter(Boolean).join(" "));
    }
    if (last.length > 4 && last.endsWith("belediyespor")) {
      keys.add([...tokens.slice(0, -1), last.slice(0, -12)].filter(Boolean).join(" "));
    }
  }
  return keys;
}

function teamsCompatible(left, right, normalizeTeam) {
  const leftKeys = normalizeEspnTeamAliases(left, normalizeTeam);
  const rightKeys = normalizeEspnTeamAliases(right, normalizeTeam);
  return [...leftKeys].some(key => rightKeys.has(key));
}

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
    if (!teamsCompatible(candidate.home, homeKey, normalizeTeam) ||\n        !teamsCompatible(candidate.away, awayKey, normalizeTeam)) return false;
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

module.exports = { findUniqueEspnLiveCandidate, teamsCompatible };

"use strict";

function createLimiter(maxConcurrent = 4) {
  const limit = Math.max(1, Math.floor(Number(maxConcurrent) || 1));
  let active = 0;
  const queue = [];
  return async function run(task) {
    if (typeof task !== "function") throw new TypeError("A task function is required");
    if (active >= limit) await new Promise(resolve => queue.push(resolve));
    else active += 1;
    try {
      return await task();
    } finally {
      const next = queue.shift();
      if (next) next();
      else active -= 1;
    }
  };
}

function formatEspnMonth(date) {
  const value = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(value.getTime())) throw new TypeError("A valid date is required");
  return String(value.getUTCFullYear()) + String(value.getUTCMonth() + 1).padStart(2, "0");
}

function isHistoryLeagueSupported(league, supportedLeagues, { allowExternal = false } = {}) {
  if (typeof league !== "string" || league.length > 80 || league.startsWith("sportscore.")) return false;
  const configured = supportedLeagues instanceof Set
    ? supportedLeagues.has(league)
    : Array.isArray(supportedLeagues) && supportedLeagues.includes(league);
  if (configured) return true;
  // Scoreboard feeds can include provider-backed competitions beyond the
  // curated ESPN scoreboard list. Permit only safe competition-code syntax
  // when the caller has an alternate provider available to resolve the code.
  return allowExternal === true && /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/i.test(league);
}

async function fetchCompetitionHistoryWindow({
  endpoint,
  fallbackEndpoint,
  headers = {},
  timeoutMs = 15000,
  fetchImpl = fetch
}) {
  const urls = [endpoint, fallbackEndpoint].filter(Boolean);
  const failures = [];
  for (let index = 0; index < urls.length; index += 1) {
    const url = urls[index];
    const hostRole = index === 0 ? "primary" : "fallback";
    try {
      const response = await fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!response.ok) {
        failures.push(hostRole + " HTTP " + response.status + " (" + url + ")");
        // A 400 can be host-specific (routing/edge validation). Try the
        // alternate ESPN hostname before declaring the entire window failed.
        continue;
      }
      const body = await response.json();
      return Array.isArray(body?.events) ? body.events : [];
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(hostRole + " network/timeout error (" + url + "): " + message);
    }
  }
  throw new Error("Competition history provider failed: " + failures.join("; "));
}

function formatDynamicPitchLeagueCode(leagueId) {
  const safeId = String(leagueId || "").replace(/[^a-zA-Z0-9_-]/g, "-");
  return "pitch." + (safeId || "other");
}

function findPitchLeagueByDynamicCode(code, leagues) {
  const match = /^pitch\.([a-z0-9_-]+)$/i.exec(String(code || ""));
  if (!match || !Array.isArray(leagues)) return null;
  // Dynamic PitchAPI feed codes are built from the provider's league ID.
  // Resolve by exact ID only; never guess from a league name or country.
  return leagues.find(item => String(item?.id || "") === match[1]) || null;
}

async function fetchPitchLeagueDirectoryForCode(code, { pitchGet, pitchLeagueAliases } = {}) {
  if (typeof pitchGet !== "function" || typeof pitchLeagueAliases !== "function") {
    throw new TypeError("pitchGet and pitchLeagueAliases are required");
  }
  const aliases = pitchLeagueAliases(code);
  if (!Array.isArray(aliases) || aliases.length === 0) return null;
  const response = await pitchGet("/v1/leagues");
  return { aliases, leagues: response?.data?.leagues || [] };
}

module.exports = { createLimiter, isHistoryLeagueSupported, fetchCompetitionHistoryWindow, formatEspnMonth, fetchPitchLeagueDirectoryForCode, findPitchLeagueByDynamicCode, formatDynamicPitchLeagueCode };

"use strict";

const EXACT_SOT_LABELS = new Set([
  "shots_on_target", "shots_on_goal", "shots_on_target_total", "sot", "on_target"
]);
const HOME_VALUE_KEYS = ["home", "home_value", "homeValue", "home_team", "homeTeam", "value_home", "home_score"];
const AWAY_VALUE_KEYS = ["away", "away_value", "awayValue", "away_team", "awayTeam", "value_away", "away_score"];

function normalizeSportScoreTeam(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\b(fc|cf|sc|afc|fk|kf|club|football|soccer)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}
function normalizeSportScoreLabel(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}
function finiteSot(value) {
  if (value == null || typeof value === "boolean" || typeof value === "object") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const normalized = typeof value === "string"
    ? value.trim().replace(/,/g, ".").replace(/%$/, "").trim()
    : value;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}
function firstScalar(object, keys) {
  for (const key of keys) {
    if (object?.[key] != null && typeof object[key] !== "object") return object[key];
  }
  return null;
}
function teamName(value) {
  if (typeof value === "string") return value;
  return value?.name || value?.display_name || value?.displayName || value?.team?.name ||
    value?.team?.displayName || value?.team?.display_name || "";
}
function parseSportScoreSot(payload, expectedHomeName, expectedAwayName) {
  const expectedHome = normalizeSportScoreTeam(expectedHomeName);
  const expectedAway = normalizeSportScoreTeam(expectedAwayName);
  if (!expectedHome || !expectedAway || expectedHome === expectedAway) {
    return { home: null, away: null, available: false, orientation: "unknown" };
  }
  const root = payload?.match || payload?.data?.match || payload?.data?.fixture || payload?.fixture || payload?.data || payload;
  const actualHome = normalizeSportScoreTeam(teamName(root?.home || root?.home_team || root?.homeTeam || root?.home_name));
  const actualAway = normalizeSportScoreTeam(teamName(root?.away || root?.away_team || root?.awayTeam || root?.away_name));
  let orientation = "unknown";
  if (actualHome === expectedHome && actualAway === expectedAway) orientation = "same";
  else if (actualHome === expectedAway && actualAway === expectedHome) orientation = "reversed";
  if (orientation === "unknown") {
    return { home: null, away: null, available: false, orientation };
  }

  const rows = [];
  const visited = new Set();
  const walk = (node, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 10 || visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    const label = normalizeSportScoreLabel(
      node.name || node.key || node.title || node.label || node.stat || node.type ||
      node.stat_name || node.statName || node.short_name || node.shortName ||
      node.abbreviation || node.abbr || node.display_name || node.displayName || node.description
    );
    if (EXACT_SOT_LABELS.has(label)) {
      const home = finiteSot(firstScalar(node, HOME_VALUE_KEYS));
      const away = finiteSot(firstScalar(node, AWAY_VALUE_KEYS));
      if (home != null || away != null) rows.push({ home, away });
    }
    for (const [key, value] of Object.entries(node)) {
      if (!HOME_VALUE_KEYS.includes(key) && !AWAY_VALUE_KEYS.includes(key)) walk(value, depth + 1);
    }
  };
  walk(root);
  const row = rows.find(candidate => candidate.home != null && candidate.away != null) ||
    rows.find(candidate => candidate.home != null || candidate.away != null);
  if (!row) return { home: null, away: null, available: false, orientation };
  const home = orientation === "same" ? row.home : row.away;
  const away = orientation === "same" ? row.away : row.home;
  return { home, away, available: home != null && away != null, orientation };
}

// Lower numbers are serviced first. A known positive SOT signal outranks
// incomplete data; a complete 0-0 SOT reading is deliberately last.
function getSportScoreSotPriority(parsed) {
  const home = parsed?.home;
  const away = parsed?.away;
  if (home != null && away != null && home > 0 && away > 0) return 0;
  if ((home != null && home > 0) || (away != null && away > 0)) return 1;
  if (home === 0 && away === 0) return 3;
  return 2;
}
function getSportScoreSotRefreshIntervalMs(parsed) {
  return (parsed?.home > 0 || parsed?.away > 0) ? 75_000 : 180_000;
}
function getSportScoreAdaptiveRefreshScale(parsedFixtures = [], maxRequestsPerWindow = 12, windowMs = 60_000) {
  const capacity = Number(maxRequestsPerWindow);
  const window = Number(windowMs);
  if (!Number.isFinite(capacity) || capacity <= 0 || !Number.isFinite(window) || window <= 0) return 1;
  const demand = (Array.isArray(parsedFixtures) ? parsedFixtures : [])
    .reduce((sum, parsed) => sum + window / getSportScoreSotRefreshIntervalMs(parsed), 0);
  return Math.max(1, demand / capacity);
}
function getSportScoreAdaptiveRefreshIntervalMs(parsed, scale = 1) {
  const factor = Number.isFinite(Number(scale)) && Number(scale) > 0 ? Number(scale) : 1;
  return Math.ceil(getSportScoreSotRefreshIntervalMs(parsed) * factor);
}
function sortSportScoreRefreshCandidates(entries = []) {
  return [...(Array.isArray(entries) ? entries : [])].sort((a, b) => {
    if (Boolean(a.requestCandidate) !== Boolean(b.requestCandidate)) return a.requestCandidate ? -1 : 1;
    if (!a.requestCandidate) return Number(a.index || 0) - Number(b.index || 0);
    return Number(b.cyclesWaiting || 0) - Number(a.cyclesWaiting || 0) ||
      Number(b.overdueMs || 0) - Number(a.overdueMs || 0) ||
      Number(a.priority || 0) - Number(b.priority || 0) ||
      Number(a.index || 0) - Number(b.index || 0);
  });
}
function shouldRefreshSportScoreDetail({ lastRequestAt = 0, now = Date.now(), parsed, cacheFresh = false, refreshIntervalMs = null } = {}) {
  if (cacheFresh) return true;
  const interval = Number.isFinite(Number(refreshIntervalMs)) && Number(refreshIntervalMs) > 0
    ? Number(refreshIntervalMs)
    : getSportScoreSotRefreshIntervalMs(parsed);
  return !lastRequestAt || Number(now) - Number(lastRequestAt) >= interval;
}

function getSportScore429Diagnostic(response, payload = null) {
  const readHeader = names => {
    for (const name of names) {
      const value = response?.headers?.get?.(name);
      if (value != null && String(value).trim()) return String(value).trim().slice(0, 120);
    }
    return null;
  };
  const error = payload?.error;
  const code = payload?.code ?? (error && typeof error === "object" ? error.code : null);
  const message = payload?.message ?? (error && typeof error === "object" ? error.message : error);
  return {
    retryAfterHeader: readHeader(["retry-after"]),
    rateLimitLimit: readHeader(["x-ratelimit-limit", "ratelimit-limit", "x-rate-limit-limit"]),
    rateLimitRemaining: readHeader(["x-ratelimit-remaining", "ratelimit-remaining", "x-rate-limit-remaining"]),
    rateLimitReset: readHeader(["x-ratelimit-reset", "ratelimit-reset", "x-rate-limit-reset"]),
    providerRequestId: readHeader(["x-request-id", "request-id", "cf-ray"]),
    providerErrorCode: code == null ? null : String(code).slice(0, 80),
    providerErrorMessage: message == null ? null : String(message).slice(0, 180)
  };
}

function getSportScore429CooldownMs(streak = 1, retryAfterMs = null) {
  if (Number.isFinite(Number(retryAfterMs)) && Number(retryAfterMs) > 0) return Number(retryAfterMs);
  const safeStreak = Math.max(1, Math.floor(Number(streak) || 1));
  return Math.min(180_000, 75_000 * (2 ** (safeStreak - 1)));
}
module.exports = {
  parseSportScoreSot,
  getSportScoreSotPriority,
  getSportScoreSotRefreshIntervalMs,
  getSportScoreAdaptiveRefreshScale,
  getSportScoreAdaptiveRefreshIntervalMs,
  sortSportScoreRefreshCandidates,
  shouldRefreshSportScoreDetail,
  getSportScore429CooldownMs,
  getSportScore429Diagnostic,
  normalizeSportScoreTeam
};

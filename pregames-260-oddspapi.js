"use strict";

const BASE_URL = "https://api.oddspapi.io/v4";
const SOCCER_SPORT_ID = 10;
const MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_FIXTURE_LIMIT = 25;
const DEFAULT_TIMEOUT_MS = 20000;

function parseIso(value, name) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new TypeError(`${name} must be a valid ISO-8601 timestamp`);
  return ms;
}

function createPregameOddsPapiClient({
  apiKey, fetchImpl = globalThis.fetch, clock = () => Date.now(),
  timeoutMs = DEFAULT_TIMEOUT_MS, fixtureCacheMs = 60_000,
  oddsCacheMs = 15_000, maxFixtures = DEFAULT_FIXTURE_LIMIT,
  maxConcurrentRequests = 2, logger = console
} = {}) {
  const key = String(apiKey || "").trim();
  if (!key) throw new TypeError("OddsPapi API key is required");
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
  if (!Number.isInteger(maxFixtures) || maxFixtures < 1 || maxFixtures > 50) throw new RangeError("maxFixtures must be between 1 and 50");
  if (!Number.isInteger(maxConcurrentRequests) || maxConcurrentRequests < 1 || maxConcurrentRequests > 5) throw new RangeError("maxConcurrentRequests must be between 1 and 5");

  const cache = new Map();
  const inflight = new Map();
  const providerCooldowns = new Map();
  let activeRequests = 0;
  const requestQueue = [];

  async function acquireRequestSlot() {
    if (activeRequests < maxConcurrentRequests) { activeRequests++; return; }
    await new Promise(resolve => requestQueue.push(resolve));
  }
  function releaseRequestSlot() {
    const next = requestQueue.shift();
    if (next) next();
    else activeRequests--;
  }
  async function withRequestSlot(work) {
    await acquireRequestSlot();
    try { return await work(); }
    finally { releaseRequestSlot(); }
  }
  function retryAfterMs(response) {
    const raw = response.headers?.get?.("retry-after");
    if (raw != null && String(raw).trim()) {
      const seconds = Number(raw);
      if (Number.isFinite(seconds) && seconds >= 0) return Math.min(300_000, Math.max(1000, seconds * 1000));
      const date = Date.parse(raw);
      if (Number.isFinite(date)) return Math.min(300_000, Math.max(1000, date - clock()));
    }
    return 5000;
  }
  function rateLimitError(path) {
    const waitMs = Math.max(0, (providerCooldowns.get(path) || 0) - clock());
    const error = new Error(`OddsPapi rate limit cooldown; retry in ${Math.max(1, Math.ceil(waitMs / 1000))}s`);
    error.status = 429;
    error.retryAfterMs = waitMs;
    return error;
  }
  function logCall(fields) {
    // Emit one-line JSON so Render preserves every diagnostic field in a single log event.
    // Only allow-listed metadata is serialized; never include URLs, headers, keys, or bodies.
    try {
      logger.info?.(JSON.stringify({
        event: "oddspapi.fetch",
        match_id: fields.matchId || null,
        call: fields.call,
        duration_ms: fields.durationMs,
        result: fields.result,
        http_status: fields.httpStatus ?? null,
        abort_triggered_at_ms: fields.abortTriggeredAtMs ?? null,
        abort_source: fields.abortSource ?? null,
        timestamp_utc: new Date().toISOString()
      }));
    } catch {}
  }

  async function get(path, params, ttlMs, diagnostic = {}) {
    const query = new URLSearchParams({ ...params, apiKey: key });
    const cacheKey = `${path}?${query.toString().replace(/apiKey=[^&]+/, "apiKey=[redacted]")}`;
    const cached = cache.get(cacheKey);
    if (cached && clock() - cached.at < ttlMs) return cached.value;
    if (inflight.has(cacheKey)) return inflight.get(cacheKey);

    const request = withRequestSlot(async () => {
      const cooldownUntil = providerCooldowns.get(path) || 0;
      if (cooldownUntil > clock()) throw rateLimitError(path);

      const controller = new AbortController();
      const startedAt = clock();
      let abortTriggeredAtMs = null;
      let abortSource = null;
      const timeout = setTimeout(() => {
        abortTriggeredAtMs = Math.max(0, clock() - startedAt);
        abortSource = "timeout";
        controller.abort();
      }, timeoutMs);

      try {
        const response = await fetchImpl(`${BASE_URL}/${path}?${query}`, {
          headers: { Accept: "application/json" }, signal: controller.signal
        });
        const durationMs = Math.max(0, clock() - startedAt);
        if (!response.ok) {
          if (response.status === 429) {
            const waitMs = retryAfterMs(response);
            providerCooldowns.set(path, Math.max(providerCooldowns.get(path) || 0, clock() + waitMs));
            logCall({ ...diagnostic, durationMs, result: "http_4xx", httpStatus: 429 });
            const error = rateLimitError(path);
            error.message = `OddsPapi HTTP 429; retry after ${Math.max(1, Math.ceil(waitMs / 1000))}s`;
            throw error;
          }
          logCall({
            ...diagnostic, durationMs,
            result: response.status >= 500 ? "http_5xx" : "http_4xx",
            httpStatus: response.status
          });
          const error = new Error(`OddsPapi HTTP ${response.status}`);
          error.status = response.status;
          throw error;
        }
        const value = await response.json();
        logCall({ ...diagnostic, durationMs: Math.max(0, clock() - startedAt), result: "ok", httpStatus: response.status });
        cache.set(cacheKey, { at: clock(), value });
        if (cache.size > 100) cache.delete(cache.keys().next().value);
        return value;
      } catch (error) {
        // HTTP errors were already logged above.
        if (Number.isInteger(error?.status)) throw error;
        const isAbort = error?.name === "AbortError" || controller.signal.aborted;
        const timedOut = abortSource === "timeout";
        logCall({
          ...diagnostic,
          durationMs: Math.max(0, clock() - startedAt),
          result: timedOut ? "timeout" : isAbort ? "abort" : "network_error",
          httpStatus: null,
          abortTriggeredAtMs,
          abortSource: timedOut ? "timeout" : isAbort ? "external" : null
        });
        throw error;
      } finally {
        clearTimeout(timeout);
      }
    });

    inflight.set(cacheKey, request);
    try { return await request; }
    finally { if (inflight.get(cacheKey) === request) inflight.delete(cacheKey); }
  }

  async function listUpcomingFixtures({ from, to, limit = maxFixtures } = {}) {
    const fromMs = parseIso(from, "from"), toMs = parseIso(to, "to"), now = clock();
    if (fromMs < now - 60_000 || toMs <= fromMs || toMs - fromMs > MAX_WINDOW_MS)
      throw new RangeError("Pregame fixture window must be future/current and no longer than 7 days");
    if (!Number.isInteger(limit) || limit < 1 || limit > maxFixtures)
      throw new RangeError(`limit must be between 1 and ${maxFixtures}`);
    const rows = await get("fixtures", {
      sportId: String(SOCCER_SPORT_ID), from: new Date(fromMs).toISOString(),
      to: new Date(toMs).toISOString(), statusId: "0", hasOdds: "true"
    }, fixtureCacheMs);
    if (!Array.isArray(rows)) throw new TypeError("OddsPapi fixtures response was not an array");
    return rows.filter(row => row && Number(row.sportId) === SOCCER_SPORT_ID &&
      Number(row.statusId) === 0 && row.hasOdds === true && typeof row.fixtureId === "string" &&
      Date.parse(row.startTime) > now && Date.parse(row.startTime) <= toMs)
      .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime)).slice(0, limit)
      .map(row => ({
        fixtureId: row.fixtureId, startTime: row.startTime, updatedAt: row.updatedAt || null,
        home: row.participant1Name || row.participant1ShortName || null,
        away: row.participant2Name || row.participant2ShortName || null,
        league: row.tournamentName || null, country: row.categoryName || null,
        statusId: 0, hasOdds: true, source: "OddsPapi"
      }));
  }

  async function getFixtureOdds(fixtureId) {
    const id = String(fixtureId || "").trim();
    if (!/^id[A-Za-z0-9_-]+$/.test(id)) throw new TypeError("A valid OddsPapi fixtureId is required");
    const totalStartedAt = clock();
    let totalResult = "error";
    try {
      const [payload, definitions] = await Promise.all([
        get("odds", { fixtureId: id, oddsFormat: "decimal", language: "en" }, oddsCacheMs, { call: "odds", matchId: id }),
        get("markets", { language: "en" }, 6 * 60 * 60 * 1000, { call: "markets", matchId: id })
      ]);
      totalResult = "ok";
      if (!payload || payload.fixtureId !== id || Number(payload.statusId) !== 0 ||
          !payload.bookmakerOdds || typeof payload.bookmakerOdds !== "object")
        return { available: false, reason: "pregame_odds_unavailable", fixtureId: id, source: "OddsPapi" };
      const marketDefinitions = new Map((Array.isArray(definitions) ? definitions : []).map(row => [String(row.marketId), row]));
      const quotes = [];
      for (const [bookmaker, board] of Object.entries(payload.bookmakerOdds)) {
        if (!board || board.bookmakerIsActive === false || board.suspended === true) continue;
        for (const [marketId, market] of Object.entries(board.markets || {})) {
          if (!market || market.marketActive === false) continue;
          for (const [outcomeId, outcome] of Object.entries(market.outcomes || {})) {
            const player = outcome?.players?.["0"], price = Number(player?.price);
            if (player?.active !== true || !Number.isFinite(price) || price <= 1) continue;
            const definition = marketDefinitions.get(String(marketId));
            const outcomeDefinition = (definition?.outcomes || []).find(item => String(item.outcomeId) === String(outcomeId));
            quotes.push({
              bookmaker, marketId, marketName: definition?.marketName || null,
              marketType: definition?.marketType || null, period: definition?.period || null,
              line: Number.isFinite(Number(definition?.handicap)) ? Number(definition.handicap) : null,
              outcomeId, outcomeName: outcomeDefinition?.outcomeName || null, price,
              changedAt: player.changedAt || null, bookmakerChangedAt: player.bookmakerChangedAt || null,
              mainLine: player.mainLine === true
            });
          }
        }
      }
      return {
        available: quotes.length > 0, reason: quotes.length ? null : "no_active_bookmaker_quotes",
        fixtureId: id, statusId: 0, updatedAt: payload.updatedAt || null,
        quotes, source: "OddsPapi"
      };
    } finally {
      try {
        logger.info?.(JSON.stringify({
          event: "oddspapi.fetch",
          match_id: id, call: "total",
          duration_ms: Math.max(0, clock() - totalStartedAt),
          result: totalResult,
          http_status: null, abort_triggered_at_ms: null, abort_source: null,
          timestamp_utc: new Date().toISOString()
        }));
      } catch {}
    }
  }
  return Object.freeze({ listUpcomingFixtures, getFixtureOdds });
}

module.exports = { createPregameOddsPapiClient, SOCCER_SPORT_ID, MAX_WINDOW_MS };

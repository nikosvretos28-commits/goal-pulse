"use strict";

const BASE_URL = "https://api.oddspapi.io/v4";
const SOCCER_SPORT_ID = 10;
const MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_FIXTURE_LIMIT = 25;
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_REQUESTS_PER_MINUTE = 10;
const DEFAULT_MIN_REQUEST_GAP_MS = 6_000;
const MAX_RETRIES = 2;

function parseIso(value, name) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new TypeError(`${name} must be a valid ISO-8601 timestamp`);
  return ms;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
}

function createPregameOddsPapiClient({
  apiKey, fetchImpl = globalThis.fetch, clock = () => Date.now(),
  timeoutMs = DEFAULT_TIMEOUT_MS, fixtureCacheMs = 60_000,
  oddsCacheMs = 60_000, maxFixtures = DEFAULT_FIXTURE_LIMIT,
  maxRequestsPerMinute = DEFAULT_MAX_REQUESTS_PER_MINUTE,
  minRequestGapMs = DEFAULT_MIN_REQUEST_GAP_MS,
  sleepImpl = sleep, logger = console
} = {}) {
  const key = String(apiKey || "").trim();
  if (!key) throw new TypeError("OddsPapi API key is required");
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
  if (!Number.isInteger(maxFixtures) || maxFixtures < 1 || maxFixtures > 50) throw new RangeError("maxFixtures must be between 1 and 50");
  if (!Number.isInteger(maxRequestsPerMinute) || maxRequestsPerMinute < 1 || maxRequestsPerMinute > 10) throw new RangeError("maxRequestsPerMinute must be between 1 and 10");
  if (!Number.isFinite(minRequestGapMs) || minRequestGapMs < 0) throw new RangeError("minRequestGapMs must be non-negative");

  const cache = new Map();
  const inFlight = new Map();
  const requestStarts = [];
  let lastRequestAt = 0;
  let blockedUntil = 0;
  let consecutiveFailures = 0;
  let requestTail = Promise.resolve();

  function logCall(fields) {
    try {
      logger.info?.(JSON.stringify({
        event: "oddspapi.fetch",
        match_id: fields.matchId || null,
        call: fields.call || null,
        duration_ms: fields.durationMs,
        result: fields.result,
        http_status: fields.httpStatus ?? null,
        error_code: fields.errorCode ?? null,
        retry_after_ms: fields.retryAfterMs ?? null,
        abort_triggered_at_ms: fields.abortTriggeredAtMs ?? null,
        abort_source: fields.abortSource ?? null,
        timestamp_utc: new Date().toISOString()
      }));
    } catch {}
  }

  async function acquireRequestSlot() {
    while (true) {
      const now = clock();
      while (requestStarts.length && now - requestStarts[0] >= 60_000) requestStarts.shift();
      const windowWait = requestStarts.length >= maxRequestsPerMinute
        ? requestStarts[0] + 60_000 - now : 0;
      const spacingWait = lastRequestAt ? lastRequestAt + minRequestGapMs - now : 0;
      const backoffWait = blockedUntil - now;
      const waitMs = Math.max(windowWait, spacingWait, backoffWait, 0);
      if (waitMs > 0) {
        await sleepImpl(waitMs);
        continue;
      }
      const startedAt = clock();
      requestStarts.push(startedAt);
      lastRequestAt = startedAt;
      return;
    }
  }

  function scheduleRequest(task) {
    const run = requestTail.then(async () => {
      await acquireRequestSlot();
      return task();
    });
    requestTail = run.catch(() => {});
    return run;
  }

  async function get(path, params, ttlMs, diagnostic = {}) {
    const query = new URLSearchParams({ ...params, apiKey: key });
    const cacheKey = `${path}?${query.toString().replace(/apiKey=[^&]+/, "apiKey=[redacted]")}`;
    const cached = cache.get(cacheKey);
    if (cached && clock() - cached.at < ttlMs) return cached.value;
    if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);

    const promise = (async () => {
      const startedAt = clock();
      let abortTriggeredAtMs = null;
      let abortSource = null;
      let lastError = null;
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
          const result = await scheduleRequest(async () => {
            const controller = new AbortController();
            const timeout = setTimeout(() => {
              abortTriggeredAtMs = Math.max(0, clock() - startedAt);
              abortSource = "timeout";
              controller.abort();
            }, timeoutMs);
            try {
              return await fetchImpl(`${BASE_URL}/${path}?${query.toString()}`, {
                headers: { Accept: "application/json" }, signal: controller.signal
              });
            } finally {
              clearTimeout(timeout);
            }
          });

          if (!result.ok) {
            let body = null;
            try { body = await result.json(); } catch {}
            const providerError = body?.error || body || {};
            const code = String(providerError.code || "");
            const retryMsValue = Number(providerError.retryMs);
            const retryAfterMs = Number.isFinite(retryMsValue) && retryMsValue > 0
              ? Math.min(60 * 60 * 1000, retryMsValue) : null;
            logCall({
              ...diagnostic, durationMs: Math.max(0, clock() - startedAt),
              result: result.status === 429 ? "rate_limited" : result.status >= 500 ? "http_5xx" : "http_4xx",
              httpStatus: result.status, errorCode: code || null, retryAfterMs
            });

            const error = new Error(`OddsPapi HTTP ${result.status}${code ? " " + code : ""}`);
            error.status = result.status;
            error.code = code || null;
            error.retryAfterMs = retryAfterMs;

            if (result.status === 429 && code === "REQUEST_LIMIT_EXCEEDED") {
              blockedUntil = Math.max(blockedUntil, clock() + 60 * 60 * 1000);
              throw error;
            }
            if (result.status === 429 && (code === "RATE_LIMITED" || !code) && attempt < MAX_RETRIES) {
              const backoffMs = retryAfterMs || Math.min(30_000, 1_000 * (2 ** attempt));
              blockedUntil = Math.max(blockedUntil, clock() + backoffMs);
              lastError = error;
              continue;
            }
            if (result.status >= 500 && attempt < MAX_RETRIES) {
              const backoffMs = Math.min(30_000, 1_000 * (2 ** attempt));
              blockedUntil = Math.max(blockedUntil, clock() + backoffMs);
              lastError = error;
              continue;
            }
            throw error;
          }

          const value = await result.json();
          consecutiveFailures = 0;
          blockedUntil = 0;
          logCall({ ...diagnostic, durationMs: Math.max(0, clock() - startedAt), result: "ok", httpStatus: result.status });
          cache.set(cacheKey, { at: clock(), value });
          if (cache.size > 200) cache.delete(cache.keys().next().value);
          return value;
        } catch (error) {
          if (Number.isInteger(error?.status)) throw error;
          lastError = error;
          const isAbort = error?.name === "AbortError" || abortSource === "timeout";
          if (attempt < MAX_RETRIES) {
            const backoffMs = Math.min(30_000, 1_000 * (2 ** attempt));
            blockedUntil = Math.max(blockedUntil, clock() + backoffMs);
            continue;
          }
          consecutiveFailures += 1;
          logCall({
            ...diagnostic,
            durationMs: Math.max(0, clock() - startedAt),
            result: abortSource === "timeout" ? "timeout" : isAbort ? "abort" : "network_error",
            httpStatus: null, abortTriggeredAtMs, abortSource: abortSource || (isAbort ? "external" : null)
          });
          if (!Number.isInteger(lastError?.status)) lastError.code = lastError.code || "NETWORK_ERROR";
          throw lastError;
        }
      }
      throw lastError || new Error("OddsPapi request failed");
    })().finally(() => inFlight.delete(cacheKey));

    inFlight.set(cacheKey, promise);
    return promise;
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
    }, fixtureCacheMs, { call: "fixtures" });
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
      // Reference markets are fetched once and cached before fixture odds. This avoids
      // 25 simultaneous /markets calls when the scoreboard requests 25 fixtures.
      const definitions = await get("markets", { language: "en" }, 6 * 60 * 60 * 1000, { call: "markets", matchId: id });
      const payload = await get("odds", { fixtureId: id, oddsFormat: "decimal", language: "en" }, oddsCacheMs, { call: "odds", matchId: id });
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

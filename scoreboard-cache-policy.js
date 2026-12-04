"use strict";

const LIVE_SCOREBOARD_CACHE_TTL_MS = 15 * 1000;
const HISTORICAL_SCOREBOARD_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function getAthensDateKey(now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Athens",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(now));
  const get = type => parts.find(part => part.type === type)?.value || "";
  return get("year") + get("month") + get("day");
}

function getScoreboardCacheTtl(date, now = Date.now()) {
  const key = String(date || "");
  if (!/^\d{8}$/.test(key)) return LIVE_SCOREBOARD_CACHE_TTL_MS;
  const today = getAthensDateKey(now);
  const yesterdayDate = new Date(Date.UTC(
    Number(today.slice(0, 4)),
    Number(today.slice(4, 6)) - 1,
    Number(today.slice(6, 8)) - 1
  ));
  const yesterday = yesterdayDate.toISOString().slice(0, 10).replace(/-/g, "");
  return key < yesterday
    ? HISTORICAL_SCOREBOARD_CACHE_TTL_MS
    : LIVE_SCOREBOARD_CACHE_TTL_MS;
}

module.exports = {
  LIVE_SCOREBOARD_CACHE_TTL_MS,
  HISTORICAL_SCOREBOARD_CACHE_TTL_MS,
  getAthensDateKey,
  getScoreboardCacheTtl
};

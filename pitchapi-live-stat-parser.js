"use strict";

function parsePitchLiveStat(value, options = {}) {
  if (value == null || typeof value === "boolean" || typeof value === "object") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Number.isFinite(options.max) && value > options.max ? null : value;
  }
  if (typeof value !== "string" || !value.trim()) return null;
  let normalized = value.trim();
  if (normalized.endsWith("%")) normalized = normalized.slice(0, -1).trim();
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(normalized)) return null;
  normalized = normalized.replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  if (Number.isFinite(options.max) && parsed > options.max) return null;
  return parsed;
}

function fillPitchLiveStatIfMissing(team, key, value) {
  if (!team || typeof team !== "object" || team[key] != null || value == null) return false;
  team[key] = value;
  return true;
}

module.exports = { parsePitchLiveStat, fillPitchLiveStatIfMissing };

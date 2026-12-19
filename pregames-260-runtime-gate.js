"use strict";

const OFF_VALUES = new Set(["", "false", "0", "off", "disabled", "no"]);
function getPregames260Mode(env = process.env) {
  const raw = env.PREGAMES_260_SHADOW_LEDGER_PG;
  if (raw === undefined || raw === null) return "OFF";
  const value = String(raw).trim().toLowerCase();
  if (OFF_VALUES.has(value)) return "OFF";
  if (value === "shadow") return "SHADOW";
  if (value === "on" || value === "true") return "ON";
  // Unknown values fail closed. No implicit activation.
  return "OFF";
}
function isPregames260Enabled(env = process.env) {
  return getPregames260Mode(env) !== "OFF";
}
module.exports = { getPregames260Mode, isPregames260Enabled };

"use strict";

const OFF_VALUES = new Set(["", "false", "0", "off", "disabled", "no"]);
function getPregames260Mode(env = process.env) {
  const raw = env.SHADOW_LEDGER_ENABLED;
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

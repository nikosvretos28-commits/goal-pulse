"use strict";

const { finite } = require("./pregames-260-contracts");

function undefinedGateReasons(config = {}) {
  const missing = [];
  if (!finite(config.minEV)) missing.push("minEV");
  if (!finite(config.minConfidence)) missing.push("minConfidence");
  if (typeof config.uncertaintyPenaltyFunction !== "function") missing.push("uncertaintyPenaltyFunction");
  if (!Number.isInteger(config.minSampleSize) || config.minSampleSize < 0) missing.push("minSampleSize");
  return missing.map(name => "GATE_UNDEFINED:" + name);
}

module.exports = { undefinedGateReasons };

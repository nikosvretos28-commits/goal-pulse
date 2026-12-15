"use strict";

function readName(value) {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (!value || typeof value !== "object") return "";
  return String(value.name || value.display_name || value.displayName || value.code || value.abbreviation || "").trim();
}

function firstValue(...values) {
  for (const value of values) {
    const text = readName(value);
    if (text) return text;
  }
  return "";
}

function extractSportScoreCompetitionMetadata(match, existingEvent = null) {
  const competition = match?.competition;
  const league = match?.league;
  const existingCompetition = existingEvent?.competitions?.[0] || {};

  const sourceCompetitionCandidates = [
    competition,
    league,
    match?.competition_name,
    match?.competitionName,
    match?.league_name,
    match?.leagueName
  ].map(readName).filter(Boolean);
  const sourceCompetitionName = sourceCompetitionCandidates.find(value => !/^football$/i.test(value)) ||
    sourceCompetitionCandidates[0] || "";
  const existingCompetitionName = firstValue(
    existingEvent?.leagueName,
    existingCompetition?.name,
    existingEvent?.league
  );
  const competitionName = !sourceCompetitionName || /^football$/i.test(sourceCompetitionName)
    ? (existingCompetitionName || sourceCompetitionName || "Football")
    : sourceCompetitionName;

  const countryName = firstValue(
    match?.country,
    match?.country_name,
    match?.countryName,
    match?.country_code,
    match?.competition_country,
    competition?.country,
    league?.country,
    existingEvent?.country,
    existingEvent?.countryName,
    existingCompetition?.country,
    existingEvent?.league?.country
  );

  return { competitionName, countryName };
}

module.exports = { extractSportScoreCompetitionMetadata };

"use strict";

function normalizePitchApiTeamName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/ł/g, "l").replace(/\b(ksa)\b/g, " ")
    .replace(/\b(women|woman|ladies|female)\b/g, " women ")
    .replace(/\b(fc|cf|sc|afc|fk|kf|club|football|soccer)\b/g, " ")
    .replace(/^\d+\.?\s+/, "")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\bal taee\b/g, "al tai");
}

function parsePitchApiKickoff(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value >= 1e12) return value;
    if (value >= 1e9) return value * 1000;
    return NaN;
  }
  const raw = String(value || "").trim();
  if (/^[0-9]{10,13}$/.test(raw)) {
    const numeric = Number(raw);
    return raw.length <= 10 ? numeric * 1000 : numeric;
  }
  return Date.parse(raw);
}

function getPitchApiFixtureOrientation(pitchHomeName, pitchAwayName, expectedHomeName, expectedAwayName) {
  const pitchHome = normalizePitchApiTeamName(pitchHomeName);
  const pitchAway = normalizePitchApiTeamName(pitchAwayName);
  const expectedHome = normalizePitchApiTeamName(expectedHomeName);
  const expectedAway = normalizePitchApiTeamName(expectedAwayName);
  if (!pitchHome || !pitchAway || !expectedHome || !expectedAway) return null;
  if (pitchHome === expectedHome && pitchAway === expectedAway) return "same";
  if (pitchHome === expectedAway && pitchAway === expectedHome) return "reversed";
  return null;
}

function findPitchApiFixtureCandidates(fixtures, {
  homeName, awayName, kickoff, maxKickoffDeltaMs = 8 * 60 * 60 * 1000
} = {}) {
  const home = normalizePitchApiTeamName(homeName);
  const away = normalizePitchApiTeamName(awayName);
  const expectedKickoff = parsePitchApiKickoff(kickoff);
  if (!home || !away || !Array.isArray(fixtures)) return [];
  return fixtures.filter(match => {
    const orientation = getPitchApiFixtureOrientation(
      match?.home_team?.name || match?.home_team || match?.home,
      match?.away_team?.name || match?.away_team || match?.away,
      home, away
    );
    if (!orientation) return false;
    // PitchAPI's documented fixture schema uses time_utc. Keep older aliases
    // for compatibility with cached/provider variants.
    const rawPitchKickoff = match?.time_utc || match?.start_time || match?.startTime ||
      match?.date || match?.kickoff || match?.time || "";
    const pitchKickoff = parsePitchApiKickoff(rawPitchKickoff);
    // Some catalogue rows omit kickoff entirely. Keep an exact, unique
    // team-pair candidate; the fixture-specific /live endpoint remains the final gate.
    if (!Number.isFinite(expectedKickoff) || !Number.isFinite(pitchKickoff)) return true;
    return Math.abs(pitchKickoff - expectedKickoff) <= maxKickoffDeltaMs;
  });
}


function normalizePitchApiLeagueName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

function normalizePitchApiCountryName(value) {
  return normalizePitchApiLeagueName(value);
}

function findPitchApiLeaguesByCountry(leagues, country) {
  const expectedCountry = normalizePitchApiCountryName(country);
  if (!expectedCountry || !Array.isArray(leagues)) return [];
  const countryAliases = {
    england:["eng","gb","gbr","uk"], scotland:["sco","gb","gbr","uk"],
    spain:["esp"], italy:["ita"], germany:["deu","ger","de"],
    france:["fra"], portugal:["prt","por","pt"], netherlands:["nld","ned","nl"],
    greece:["grc","gre","gr"], turkey:["tur","turkiye"], egypt:["egy"], brazil:["bra"],
    argentina:["arg"], usa:["usa"], "united states":["usa"],
    mexico:["mex","mx"], india:["ind","in"], australia:["aus"], belgium:["bel"], austria:["aut"],
    switzerland:["che","sui","ch"], denmark:["dnk","den","dk"],
    norway:["nor"], sweden:["swe"], poland:["pol"], japan:["jpn"],
    "south korea":["kor"], "saudi arabia":["sau"], "south africa":["zaf","rsa"],
    china:["chn","cn"], chn:["china","cn"], cn:["china","chn"],
    iran:["irn","ir"], iraq:["irq","iq"], jordan:["jor","jo"],
    "united arab emirates":["are","uae"], libya:["lby","lib"], syria:["syr","sy"],
    algeria:["dza","alg"], uganda:["uga","ug"], malta:["mlt","mt"],
    international:["int"]
  };
  const expectedCodes = new Set(countryAliases[expectedCountry] || []);
  return leagues.filter(league => {
    const rawCountry = league?.country;
    const countryValues = [
      typeof rawCountry === "string" ? rawCountry : rawCountry?.name,
      rawCountry?.code,
      league?.country_name,
      league?.country_code
    ].filter(Boolean);
    return countryValues.some(value => {
      const normalized = normalizePitchApiCountryName(value);
      return normalized === expectedCountry || expectedCodes.has(normalized);
    });
  });
}

function findPitchApiLeagueCandidates(leagues, { name, country } = {}) {
  const expectedName = normalizePitchApiLeagueName(name);
  if (!expectedName || !Array.isArray(leagues)) return [];
  const normalizedCountry = normalizePitchApiCountryName(country);
  const genericCountry = new Set(["international", "unknown", "global", "world"]);
  const scopedLeagues = country && !genericCountry.has(normalizedCountry)
    ? findPitchApiLeaguesByCountry(leagues, country)
    : leagues;
  const aliases = {
    "saudi arabia division 1": ["saudi first division"],
    "saudi first division": ["saudi arabia division 1"]
  };
  const expectedNames = new Set([expectedName, ...(aliases[expectedName] || []).map(normalizePitchApiLeagueName)]);
  return scopedLeagues.filter(league =>
    expectedNames.has(normalizePitchApiLeagueName(league?.name))
  );
}


module.exports = {
  normalizePitchApiTeamName,
  normalizePitchApiLeagueName,
  normalizePitchApiCountryName,
  findPitchApiLeagueCandidates,
  findPitchApiLeaguesByCountry,
  parsePitchApiKickoff,
  getPitchApiFixtureOrientation,
  findPitchApiFixtureCandidates
};

"use strict";

// Internal competition codes that ESPN rejects, mapped to the slug ESPN serves.
// Only add an entry after both URLs were checked: the old one fails and the new
// one returns a scoreboard. The internal code is unchanged everywhere else.
const ESPN_LEAGUE_SLUGS = Object.freeze({
  "sau.1": "ksa.1",
  "usa.2": "usa.usl.1",
  "conmebol.copa_america": "conmebol.america",
  "concacaf.nations": "concacaf.nations.league",
  "uefa.w.champions": "uefa.wchampions"
});

function espnLeagueSlug(code) {
  const value = String(code || "");
  return Object.prototype.hasOwnProperty.call(ESPN_LEAGUE_SLUGS, value) ? ESPN_LEAGUE_SLUGS[value] : value;
}

// ESPN answers HTTP 400 to an impossible date, and the server then skips every
// league that received a 400. Reject such dates before they reach ESPN.
function isRealYyyymmdd(value) {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(String(value || ""));
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (year < 2000 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

module.exports = { ESPN_LEAGUE_SLUGS, espnLeagueSlug, isRealYyyymmdd };

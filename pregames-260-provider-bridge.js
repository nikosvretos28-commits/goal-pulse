"use strict";

// PRE-GAMES provider bridge. Credentials are read at runtime from Render env;
// never copied into source, returned to clients, or logged.
const PROVIDERS = Object.freeze([
  { id: "oddspapi", name: "OddsPapi", env: "ODDSPAPI_API_KEY", role: "BOOKMAKER_ODDS", pregame: true },
  { id: "pitchapi", name: "PitchAPI", env: "PITCH_API_KEY", role: "FOOTBALL_DATA_CONTEXT", pregame: false },
  { id: "soccer_data", name: "Soccer Data", env: "SOCCER_DATA_API_KEY", role: "FOOTBALL_DATA_CONTEXT", pregame: false },
  { id: "goal_api", name: "GOAL API", env: "GOAL_API_KEY", role: "FOOTBALL_DATA_CONTEXT", pregame: false },
  { id: "sportapi", name: "SportAPI", env: "SPORTAPI_API_KEY", role: "FOOTBALL_DATA_CONTEXT", pregame: false }
]);

function getPregames260ProviderStatus(env = process.env) {
  return {
    providers: PROVIDERS.map(({ id, name, env: envName, role, pregame }) => ({
      id, name, role, configured: Boolean(String(env[envName] || "").trim()),
      pregameOddsSource: pregame,
      usableForPregameModel: false,
      note: pregame
        ? "Bookmaker quotes are fetched per fixture; fixture hasOdds flag alone is not a quote."
        : "Credential detected. Existing GoalMatrix adapter is live/statistical; no verified pre-match historical endpoint is wired."
    })),
    excluded: [
      { id: "api_football", reason: "Explicitly excluded; not used by PRE-GAMES." },
      { id: "fbi_sports", reason: "Disabled; not used by PRE-GAMES." }
    ],
    secretsExposed: false,
    publicAlertsEnabled: false
  };
}

module.exports = { getPregames260ProviderStatus };

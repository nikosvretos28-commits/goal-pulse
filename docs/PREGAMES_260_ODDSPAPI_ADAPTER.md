# PRE-GAMES 2.60+ OddsPapi pre-match adapter

This is an isolated, on-demand data-access layer for PRE-GAMES 2.60+. It is not
imported by `server.js`, `index.html`, Top Trends, Live Alerts, Matrix Alert,
Cloud Alert, or the legacy Pregame runtime. Adding it does not change any
production route, scanner, provider schedule, alert threshold, or page behavior.

## Data contract

- Soccer only (`sportId=10`).
- Upcoming fixtures only (`statusId=0`, `hasOdds=true`). Live, finished,
  cancelled, wrong-sport, and no-odds fixtures are discarded.
- Fixture windows are limited to seven days; callers can cap results at 1–50.
- Odds are returned only for the exact requested fixture while the provider
  confirms it remains pre-match (`statusId=0`).
- Only active bookmakers, markets, and selections with decimal prices > 1
  are emitted. Market/outcome names are joined from OddsPapi's market catalogue.
- API key remains server-side and is never included in returned objects or logs.
- Fixture and odds responses are cached in memory. There is no timer, scheduler,
  background polling, database write, alert push, or automatic quota consumption.

## Deliberate non-goals

This adapter does not generate betting recommendations. A quote is not a pick.
It does not treat the current Top Trends Poisson output as calibrated: the model
audit records that out-of-sample calibration evidence is not exposed. The 2.60+
gate therefore remains closed until calibrated probability evidence, league
coverage evidence, and approved `minEV` / `minConfidence` / sample-size policy
are available. No market-family mapping is inferred solely from an odds label.

## Verification

`node --test test/pregames-260-oddspapi.test.js` covers pre-match-only fixture
filtering, window and result caps, active quote filtering, market/outcome metadata,
and fail-closed handling of a live or mismatched fixture response.

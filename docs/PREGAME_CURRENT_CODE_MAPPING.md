# Pregame Module — Current GoalMatrix Code Mapping

Status: read-only audit of the `main` branch as inspected on 2026-12-15. This document records current implementation facts and gaps; it does not authorize or perform code changes.

## 1. Existing Top Trends prediction path

In `index.html`:
- `competitionProbabilities(home, away, finished)` builds a score probability grid using independent Poisson goal rates.
- It currently requires at least 4 finished competition matches overall and at least 2 appearances for each team.
- Team rates are based on goals for/against across the available finished competition history. Venue-specific rates are used only when there are at least 2 home samples for the home team and 2 away samples for the away team.
- Expected goals are arithmetic averages of team attack and opponent defence rates, clamped to 0.15–4.5.
- The function builds a 0–8 goals-per-team score grid, normalizes its probability mass, and derives 1X2, totals, BTTS, team-to-score, and clean-sheet probabilities from that grid.
- `buildTipOptions(match, history)` currently includes 1, X, 2, double-chance, Over/Under totals, BTTS/No BTTS, team-to-score, and clean-sheet options. It sorts them and returns up to three options with probability >= 0.62.
- `renderTrendSections()` obtains league history through `getTrendHistory(leagueCode, dateText)`, then renders Trends and Top Trends cards.

## 2. Important gaps versus the requested Pregame product

The existing function is a general Top Trends option builder, not yet the requested isolated Pregame module:
- It currently includes home win, draw, away win, double chance, and other markets that the Pregame product must never recommend.
- It uses a generic `Over 0.5` full-match market. This is not the requested first-half Over 0.5 market.
- No first-half score distribution or first-half-specific team history was established in this inspected code path.
- The current >=0.62 option filter and up-to-three display behavior are existing Top Trends behavior, not an approved Pregame selection policy.
- The current model audit already documents the need for stronger sample validation, chronological backtesting, calibration, and model comparison before presenting probabilities as reliable.
- The current Top Trends render path processes the day's match collection; a dedicated upcoming-only pregame scanner and immutable pre-kickoff prediction snapshot are still needed.

## 3. Existing pre-match season profile infrastructure

In `server.js`:
- Existing pre-match season profile collection is present and uses ESPN's public scoreboard feed.
- The profile storage tables are `pre_match_season_profiles` and `pre_match_collection_state`.
- Profiles are keyed by league, season, and normalized team; the JSONB profile records source and fetch time.
- The profile cache TTL is 12 hours.
- Collection is league-scoped and excludes cup/continental/international competitions under the existing league-code rules.
- This is historical season-profile infrastructure, not a complete Pregame picks ledger or settlement system.
- The repository's `docs/PRE_MATCH_INTELLIGENCE.md` explicitly protects live-alert qualification and histories from pre-match changes.

## 4. Recommended implementation boundary

Build the new Pregame feature as a separate domain path that may call shared Top Trends probability primitives, but does not reuse `buildTipOptions()` unchanged as its market selector. The new path must whitelist only:
- Full-match Over 1.5
- Full-match Over 2.5
- First-half Over 0.5 (only with first-half-specific evidence/model)
- BTTS / Goal-Goal

Keep Pregame prediction snapshots, history, and settlement separate from all live alert records and settlement. Do not modify the current live or Top Trends behavior while creating the isolated module.

## 5. Next technical work

1. Trace `getTrendHistory()` and the server history endpoint to confirm exact fixture fields, date cutoffs, and whether finished history can be safely frozen as-of kickoff.
2. Inspect the pre-match profile JSON shape and current test coverage before designing a stable shared feature contract.
3. Add characterization tests for score-grid-derived Over 1.5, Over 2.5, and BTTS, and tests proving disallowed markets cannot be emitted.
4. Design and test a separate first-half data contract; do not infer first-half performance from full-time totals.
5. Propose isolated persistence for prediction snapshots and settlements, then implement only behind a disabled-by-default flag after approval.

No code, schema, runtime behavior, provider configuration, live protocol, or deployment was changed during this audit.

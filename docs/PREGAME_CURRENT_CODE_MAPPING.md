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


## 6. History endpoint and data-shape audit

The browser calls `GET /api/competition-history?league=<code>&season=<year>` through `getTrendHistory()`:
- The response is a season-wide `matches` array. The browser retains only rows with `state === "post"` and non-null full-time home/away scores.
- The ESPN mapping currently exposes `id`, `leagueCode`, `season`, `state`, `date`, and `home/away { name, score }`. It does not expose half-time scores, first-half goals, first-half team rates, bookmaker odds, or bookmaker identity.
- When configured and matched, the endpoint can prefer PitchAPI season matches; otherwise it falls back to monthly ESPN scoreboard windows. The ESPN result may be marked `partial` with successful/total window counts. Cached responses can be served stale from memory or PostgreSQL.
- The browser caches a history promise for 15 minutes. The server has a 30-minute in-memory cache and a persistent PostgreSQL `competition_history_cache` store. The store records partial-window metadata and avoids replacing a complete cache with a partial response.
- The current client-side `getTrendHistory()` does not inspect `partial`, `stale`, source, or fetched-at metadata when it turns the response into a plain match array. Pregame must preserve those quality/freshness fields rather than flatten them away.

## 7. Pre-match profile JSON shape and limits

The existing `pre_match_season_profiles.profile` JSONB includes:
- Team totals: matches, goals for/against, clean sheets, failed-to-score, and exact full-match Over rates for 0.5 through 6.5.
- Full-match home/away splits with the same metrics.
- Opponent aggregates for current-season head-to-head.
- League-wide full-match Over rates, season key/slug, league code, fixture count, source, profile version, coverage label, and fetched-at timestamp.

The helper `profileSide()` uses a venue split only when that split has at least 5 matches; otherwise it falls back to overall team rates only when at least 5 overall matches exist. Insufficient samples stay null. The current profile contains no half-time or first-half fields. It is useful supplementary full-match evidence, not a first-half model and not a pick ledger.

## 8. Pregame-critical risks found

1. **No pre-kickoff cutoff in the current Top Trends history consumer.** The client filters completed fixtures for the selected season, but does not filter each result to a timestamp strictly before the target fixture's kickoff. That is not safe for historical replay, backtesting, or immutable prediction snapshots. A Pregame engine must enforce and test an explicit as-of-kickoff cutoff before calculating any feature.
2. **History quality metadata is currently discarded by the browser consumer.** Partial or stale history can be used without the Top Trends renderer showing the condition. Pregame needs source, fetched-at, stale/partial status, window coverage, and per-team sample counts attached to each analysis.
3. **No first-half evidence in either inspected history shape.** Neither the competition-history match DTO nor the current-season profile includes half-time score/first-half team aggregates. First-half Over 0.5 must remain unavailable until a separately verified first-half data source/contract is implemented.
4. **No bookmaker odds in the Top Trends path.** The inspected match history and probability functions do not supply bookmaker, market line, price, or odds timestamp. Odds must be a separate, explicitly sourced input; never infer or fabricate them.
5. **Current probability model is a baseline, not a calibrated pick probability.** It estimates each side's goals from simple attack/defence averages and independent Poisson distributions, with small minimum samples and no demonstrated market-specific out-of-sample calibration in this path. Its probability must be labelled as model output and gated by a separate validation policy before it can qualify a pick.
6. **Current Top Trends options are not the required market contract.** Its generic Over 0.5 is full-match; its option list includes forbidden 1X2/double chance/team-to-score/clean-sheet/unders. The new selector must be a separate strict four-market whitelist.

## 9. Characterization and contract test plan (no tests added yet)

Before implementation, add isolated tests for:
- Score-grid identities: Over 1.5 = P(total goals >= 2), Over 2.5 = P(total goals >= 3), BTTS = P(home goals >= 1 AND away goals >= 1); probabilities are finite and bounded.
- Selector allowlist: only full-time Over 1.5, full-time Over 2.5, first-half Over 0.5, and BTTS can be emitted; never 1X2 or any other market.
- As-of-kickoff: a completed match at/after kickoff is excluded, even if it is in the same season history payload; missing/invalid kickoff fails closed.
- History integrity: partial/stale/unknown source metadata is retained and affects eligibility explicitly; no missing metric becomes zero.
- First-half: absent first-half inputs means unavailable/null, never a proxy from full-time averages.
- One primary pick per fixture; no qualifying market yields no pick.
- Immutable snapshot fields: fixture identity, kickoff, selected market, model version, probability, input source/version/fetched-at, sample sizes, evidence and contradictions, and odds snapshot (nullable when not supplied).
- Independent Pregame settlement lifecycle and idempotency, with no writes to AI/Matrix/Cloud/VIP/HI alert histories.

No application code, test, database schema, feature flag, runtime behavior, provider configuration, live protocol, or deployment was changed in this audit.

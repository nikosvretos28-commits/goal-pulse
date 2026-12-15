# GoalMatrix Pregame Module — Product & Technical Specification

Status: specification only. No production code, prediction logic, live protocol, provider limit, threshold, database schema, deployment, or VANTIQ project is changed by this document.

## 1. Product goal

Build a reusable pre-match picks module that uses the existing Top Trends prediction capability as its football-analysis foundation, while keeping pregame scanning, recommendations, records, and settlement isolated from live alerts.

The module must be portable: GoalMatrix and the separate VANTIQ product should be able to use the same domain logic and data contracts, with thin product-specific adapters for data access, UI, authentication, and storage. Do not copy GoalMatrix secrets, deployment configuration, provider credentials, or live-alert code into VANTIQ.

## 2. Allowed markets — closed list

The selector may recommend only these four markets:

1. Full-match Over 1.5 goals.
2. Full-match Over 2.5 goals.
3. First-half Over 0.5 goals.
4. Both Teams To Score (BTTS / Goal-Goal).

Home win, away win, draw, double chance, handicaps, corners, cards, and all other markets are out of scope and must never be emitted as Pregame picks.

A match may have one primary recommended market. Other evaluated allowed markets may appear as supporting analysis, but must not be presented as additional picks unless a later product decision explicitly allows multiple picks per fixture. Never force a pick to fill a daily list: zero qualified picks is a valid result.

## 3. Relationship to Top Trends

- Reuse the existing Top Trends match history and score-distribution capabilities where their inputs are valid for pre-match evaluation.
- Derive Over 1.5, Over 2.5, and BTTS consistently from the same normalized score distribution when the model supports it.
- First-half Over 0.5 requires valid first-half-specific evidence or a separately validated first-half model. Full-match goals averages alone are not sufficient evidence for a first-half recommendation.
- Do not silently reuse the current Top Trends display filter as a new Pregame qualification threshold. Any Pregame qualification/calibration rules must be separately documented, tested, and approved.
- Do not modify the existing Top Trends live-facing UI, current displayed picks, or its prediction rules as part of the initial module work.
- The existing model audit remains relevant: sample-size weakness, recency weighting, venue blending, low-score dependence, calibration, and chronological out-of-sample testing must be addressed before stronger probability claims are made.

## 4. Market-specific evidence

### Full-match Over 1.5
Use the model probability from the full-match score distribution, team goals-for/goals-against, competition baseline, recent results, home/away splits when sample size supports them, and sample counts.

### Full-match Over 2.5
Use the exact Over 2.5 probability, not a generic goals indicator or Over 1.5 rate. Show each team's recent 2+ / 3+ goal frequencies and relevant league baseline where available.

### First-half Over 0.5
Require first-half-specific evidence: first-half goals scored/conceded, first-half goal frequencies, or a separately validated first-half probability model. If those inputs are absent, mark the market unavailable rather than infer it from full-match totals.

### BTTS / Goal-Goal
Require evidence for both teams independently: scoring frequency, failed-to-score rate, clean-sheet/conceding evidence, and BTTS history. A high combined goals average alone is not enough. Derive model BTTS probability from the score distribution where valid.

For every market, show positive and negative signals. Contradictory signals must be visible, not hidden behind a single summary score.

## 5. Probability, odds, and confidence semantics

Keep these concepts separate in storage and UI:
- Model probability: produced by the GoalMatrix model; display only when the model is valid and its calibration status is clear.
- Bookmaker implied probability: derived from a named bookmaker's price and timestamp; do not call it the model probability.
- Offered odds: exact source price, bookmaker, market line, and retrieval timestamp.
- Historical calibration: empirical performance of comparable forecasts, with sample size, period, market, and methodology. It is not the probability of this specific fixture.
- Data quality: completeness, sample size, freshness, and source reliability; it is not a probability.

Do not label an uncalibrated heuristic as a calibrated probability or certainty. Do not invent odds, probabilities, missing statistics, or historical hit rates. If bookmaker odds are unavailable, omit them and state that they are unavailable.

## 6. Candidate evaluation and selection flow

1. Load upcoming fixtures and validate fixture identity, competition, kickoff, and status.
2. Load eligible pre-match history only; never use events or statistics recorded after the prediction timestamp.
3. Build team/competition features with explicit sample counts and home/away context.
4. Evaluate each of the four allowed markets independently using its own evidence requirements.
5. Reject a market if required data is missing, malformed, stale, or below its separately approved minimum sample requirement.
6. Compare eligible markets for that fixture and select at most one primary market using a documented, deterministic ranking rule.
7. Save an immutable prediction snapshot before kickoff, including source timestamps and model/version identifiers.
8. Display the pick only if it passes the approved quality and eligibility rules. Otherwise show no pick and, where useful, a concise reason such as insufficient first-half data.

No numeric thresholds, minimum sample sizes, confidence cutoffs, or odds filters are authorized by this specification. They must be proposed with backtest evidence and approved before implementation.

## 7. Pregame card and match-detail UX

Visual direction: premium dark interface, charcoal/near-black surfaces, restrained gold accents, subtle neon highlights, strong typography, clean spacing, compact information hierarchy. Avoid clutter and decorative controls that do not work.

### Pregame list
- Dedicated Pregame area within/alongside Top Trends, clearly separated from live trends.
- Date selector and kickoff time with timezone.
- Competition and fixture names.
- One primary market label and exact line.
- Model probability only when valid; bookmaker odds with bookmaker and timestamp when available.
- Small data-quality/sample indicator.
- Clear status: upcoming, settled won, settled lost, void/pending verification.
- Filters for date, market, competition, and status where useful.

### Match analysis view
- Selected market and exact settlement condition.
- Model probability, bookmaker price/implied probability, and calibration information shown as distinct values.
- Expected goals and score probabilities when supported by the model.
- Market-specific recent form and home/away splits.
- Competition baseline and head-to-head only when relevant and sample-qualified.
- Positive signals, opposing signals, missing inputs, sample sizes, source names, and last-updated times.
- Explicit warning where data is incomplete or the model is not calibrated.

Do not reproduce MyGoal247's repeated generic 65–70% odds-bucket claim unless GoalMatrix has its own reproducible, market-specific calibration dataset and methodology.

## 8. Persistence, history, and settlement isolation

Pregame records must live in their own namespace/tables and must not reuse or rewrite AI Alerts, VIP Alerts, Hi Activity, Matrix Alert, Cloud Alert, Power Ranking, or live settlement history.

Each saved prediction should include:
- Stable fixture/provider identifiers and normalized teams/competition.
- Kickoff and prediction creation timestamps.
- Market type, exact line, selection, and settlement rule version.
- Model probability and model version, if available.
- Bookmaker, odds, implied probability, and odds timestamp, if available.
- Input feature snapshot, source references/timestamps, sample counts, data-quality status.
- Final result, settlement status, settlement timestamp, and settlement source.

Settlement rules:
- Over 1.5 / Over 2.5: settle from verified full-time goals under the competition's official match rules.
- First-half Over 0.5: settle from verified first-half goals, not full-time goals.
- BTTS: settle only when both teams scored in the official match result.
- Abandoned, postponed, cancelled, or unresolved fixtures remain pending or become void according to a documented competition-independent policy; never force a win/loss from incomplete results.
- Handle extra time and penalties consistently with the explicitly stored market rule. Standard full-time football totals should not silently include extra time.
- Make settlement idempotent and auditable; corrections must preserve the prior result and record the correction reason/source.

## 9. Portable module boundaries

Recommended logical package (exact repository paths may be chosen during implementation):
- `pregame-domain/`: market definitions, validation, selection, probability semantics, settlement rules, versioned data contracts.
- `pregame-adapters/goalmatrix/`: GoalMatrix Top Trends/history/provider/database adapters.
- `pregame-adapters/vantiq/`: VANTIQ-specific adapters, added only in the VANTIQ repository after its architecture is inspected.
- Product UI remains separate from the domain package.

The shared module must not import live-alert scanners, live trigger constants, push dispatch, or production alert settlement. It must not depend on product-specific environment variable names. Expose stable input/output contracts so the same domain package can be copied or packaged for VANTIQ.

## 10. Safety boundaries

- No changes to AI Alerts, VIP Alerts, Hi Activity, Matrix Alert, Cloud Alert, Power Ranking, live statistics collection, provider request limits, existing live thresholds, or live settlement.
- No new paid data provider or subscription without explicit approval.
- Missing statistics remain unknown/null, never zero.
- No fabricated or estimated SOT, xG, first-half stats, odds, or results.
- No deployment or production activation without explicit approval.
- Study MyGoal247's AI Alerts later as a separate research task; that research must not delay or alter this Pregame specification.

## 11. Validation and acceptance criteria

Before any live activation:
- Unit tests cover all four markets, disallowed markets, missing/null inputs, invalid scores, sample-size failures, stale sources, contradictory signals, and one-pick-per-fixture behavior.
- All market probabilities reconcile with the same normalized score distribution where applicable.
- First-half market tests prove that full-time-only inputs cannot qualify a first-half pick.
- BTTS tests prove that one-sided scoring strength cannot qualify by itself.
- Chronological rolling backtests prevent future-data leakage; report Brier score/log loss and calibration by market, competition, and sample-size band.
- Keep a time-based holdout set; do not tune and report performance on the same fixtures.
- Settlement tests cover all four markets, postponed/abandoned fixtures, extra-time policy, duplicate settlement calls, and corrected results.
- Shadow-run before display/activation; compare coverage, calibration, and outcomes without affecting live features.
- Verify that disabling or failing Pregame has no effect on existing live scans or alerts.
- VANTIQ portability is accepted only when the shared contracts and domain tests pass independently of GoalMatrix services.

## 12. Delivery sequence

1. Specification and current-code mapping (this document).
2. Inspect current Top Trends functions, fixture/history schemas, and existing pre-match profile storage; document exact reusable components and gaps.
3. Add deterministic characterization tests and versioned Pregame contracts on a separate branch.
4. Implement isolated Pregame evaluation and persistence behind a disabled-by-default feature flag.
5. Add UI and detailed match analysis.
6. Backtest and shadow-run; review calibration and coverage.
7. Obtain explicit approval before enabling or deploying.
8. Package the shared domain module and adapters for the separate VANTIQ project after inspecting that repository.

This document is a design contract, not evidence that the feature is implemented or operational.

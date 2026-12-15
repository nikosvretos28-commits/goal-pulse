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


## 13. Versioned domain contracts

The shared domain package must use product-neutral contracts. GoalMatrix/VANTIQ adapters translate provider and database records into these contracts; the domain must not know provider-specific field names.

### 13.1 Stable identifiers and timestamps

- `fixtureKey`: stable internal key derived from the canonical competition/season/provider fixture identity; retain every original provider fixture ID separately.
- `kickoffAt`, `observedAt`, `predictionAt`, `settledAt`: ISO-8601 UTC timestamps. Store the source timezone/offset only as display metadata.
- Every input feature must carry `value` (nullable), `sampleSize` (nullable), `source`, `sourceFetchedAt`, `validFrom`/cutoff where applicable, and a quality state.
- A missing value is `null` with a reason code, never numeric zero. A measured zero is valid only when explicitly supplied by a source.
- Contracts carry `schemaVersion`; model outputs additionally carry `modelVersion` and `featureSetVersion`.

### 13.2 Fixture input contract

```json
{
  "schemaVersion": 1,
  "fixtureKey": "competition:season:provider:fixture-id",
  "providerIds": [{"provider": "source-name", "id": "fixture-id"}],
  "competition": {"id": "competition-id", "name": "Competition", "country": null, "season": "season-key"},
  "teams": {
    "home": {"id": null, "name": "Home", "normalizedKey": "home"},
    "away": {"id": null, "name": "Away", "normalizedKey": "away"}
  },
  "kickoffAt": "2026-12-15T18:00:00Z",
  "status": "scheduled",
  "observedAt": "2026-12-15T04:00:00Z"
}
```

The example values are illustrative only. Fixture identity must be resolved unambiguously before evaluation. Ambiguous team/fixture matching fails closed; do not merge records based on names alone.

### 13.3 Evidence feature contract

Each feature is independently traceable:
```json
{
  "key": "home.full_match.over_1_5_rate",
  "value": 0.72,
  "sampleSize": 18,
  "source": "competition-history",
  "sourceFetchedAt": "2026-12-15T03:55:00Z",
  "asOf": "2026-12-15T04:00:00Z",
  "quality": "usable",
  "missingReason": null
}
```
Allowed quality states: `usable`, `stale`, `partial`, `insufficient_sample`, `missing`, `invalid`, `conflicting`. These states describe evidence quality, not pick confidence. If sources disagree, preserve both observations and record the conflict; do not silently average incompatible values.

### 13.4 Market identifiers and settlement contracts

Use immutable market IDs:
- `full_time_over_1_5`
- `full_time_over_2_5`
- `first_half_over_0_5`
- `both_teams_to_score`

Each market definition contains period, line, selection, outcome rule, settlement rule version, and required evidence keys. The selector accepts only these IDs from a closed allowlist. It must not accept a caller-supplied arbitrary market string.

### 13.5 Evaluation output

An evaluation returns one record per candidate market, including unavailable candidates:
```json
{
  "marketId": "full_time_over_1_5",
  "eligible": true,
  "modelProbability": null,
  "probabilityStatus": "not_calibrated",
  "supportingSignals": [],
  "opposingSignals": [],
  "missingInputs": [],
  "sampleSizes": {},
  "rejectionReasons": []
}
```
The null probability above is intentional: a market may have evidence but must not be assigned a displayable probability until the model and validation gate permit it. The evaluator must never convert missing probability to zero or manufacture a probability to complete a card.

### 13.6 Primary pick decision

The selector returns either `{ status: "selected", primaryMarketId, evaluatedMarkets }` or `{ status: "no_pick", reasonCodes, evaluatedMarkets }`. It emits no more than one primary market per fixture. Ranking/tie-break policy and all numeric qualification thresholds remain undecided until a chronological backtest proposal is reviewed and explicitly approved.

## 14. Persistence design (proposal only; no migration created)

Use a dedicated schema or consistently prefixed tables. Proposed tables:

### `pregame_fixtures`
One canonical fixture identity per product environment:
- primary key: `fixture_key`
- provider IDs JSONB, competition/season identifiers, normalized home/away identifiers
- `kickoff_at`, current fixture status, first-seen/last-seen timestamps
- unique constraints for each provider + provider fixture ID where feasible
- retain provider identity conflicts for review; do not auto-merge ambiguous fixtures.

### `pregame_evaluations`
One immutable evaluation snapshot per fixture and evaluation version:
- primary key: `evaluation_id`; foreign key `fixture_key`
- `prediction_at`, `kickoff_at_snapshot`, `model_version`, `feature_set_version`, `schema_version`
- `input_snapshot` JSONB containing all features, source metadata, sample sizes, stale/partial flags, and as-of cutoff
- `market_evaluations` JSONB with the four allowed market outcomes, eligibility, null reasons, support/opposition
- `decision_status` (`selected` / `no_pick`), selected market ID (nullable), and a content hash
- unique idempotency key on fixture + prediction version/cycle; never overwrite a prior pre-kickoff snapshot.

### `pregame_picks`
One row only when an evaluation selects a primary market:
- primary key `pick_id`; unique `evaluation_id` and unique active primary pick per fixture/evaluation policy
- immutable market ID, period/line/selection, probability and calibration status as captured
- optional odds snapshot: bookmaker ID/name, exact decimal price, implied probability method, market line, observed timestamp, source
- lifecycle status and settlement-rule version
- no bookmaker price means null fields plus `odds_unavailable`; no synthetic price.

### `pregame_settlement_events`
Append-only audit events:
- event ID, pick ID, event type, old/new status, official score/half-time score where verified
- result source/provider fixture ID, source timestamp, recorded timestamp, rule version
- correction/reversal reason and reference to superseded event
- unique provider event/idempotency key to prevent duplicate settlement.

The current state shown in UI should be derived from the latest valid event, not by deleting or rewriting the audit trail. These tables must never share records or foreign keys with live alert histories.

## 15. Lifecycle and settlement state machine

Suggested pick states:
- `scheduled`: immutable pick exists and kickoff is in the future.
- `in_progress`: fixture has started; the original pick is frozen and cannot be regenerated.
- `pending_result`: match ended but a verified result is not yet available.
- `won` / `lost`: result verified and market rule applied.
- `void`: official abandonment/cancellation or policy-defined void condition.
- `postponed`: fixture postponed before play; retain original record and link a rescheduled fixture only after identity is verified.
- `under_review`: conflicting or corrected source results require reconciliation.

Settlement must be deterministic and rule-versioned:
- Full-time totals use regulation-time score unless the saved market rule explicitly states otherwise; extra time and penalty shootouts are excluded by default.
- First-half Over 0.5 uses verified half-time score only.
- BTTS uses regulation-time home and away goals; both must be strictly greater than zero.
- Missing half-time score means first-half pick remains pending, not lost.
- A duplicate result event has no second effect. A corrected official result appends a correction event and recalculates current state while preserving the previous settlement event.
- A postponed fixture is not silently rebound to a different fixture solely because team names match.

## 16. Odds and probability representation

For decimal odds (o > 1), raw implied probability is (1/o). This is an unadjusted implied probability and includes bookmaker margin; do not call it a fair probability. If both sides/complete market prices are available and the market definition supports it, an overround-adjusted estimate may be displayed separately with the method and all input prices recorded. Never compare prices from different kickoff times as if simultaneous.

Persist separately:
- `modelProbability` (nullable, model-produced)
- `rawImpliedProbability` (nullable, derived from exact odds)
- `adjustedImpliedProbability` (nullable, only when calculation inputs are complete)
- `calibrationRecordId` (nullable; links to a reproducible market-specific evaluation cohort)
- `dataQuality` (categorical evidence state, not a probability)

No odds feed/provider is selected by this design. Do not add a paid provider without explicit approval.

## 17. Data leakage, freshness, and reproducibility rules

- Every evaluation receives a single `asOf` timestamp. Every feature must be reproducible using only information available at or before that timestamp and strictly before kickoff.
- For historical backtests, fixture results with event time greater than or equal to the target fixture kickoff are excluded from all features. The target fixture itself is always excluded.
- If source timestamps are absent, source freshness cannot be proven; mark the input quality unknown and reject it wherever freshness is required.
- Partial season history is not automatically unusable, but its coverage must be explicit and the qualification policy must be validated for partial samples. No default assumption that partial equals complete.
- The evaluation snapshot is immutable. New history, changed odds, revised team names, or model updates create a new evaluation/version only before kickoff and according to a documented re-evaluation policy; after kickoff they cannot alter the saved pick.
- Store deterministic input ordering and a canonical content hash to support exact replay.

## 18. Module/API boundary proposal

Domain functions (pure, deterministic, no network/database access):
- `validateFixture(fixture)`
- `filterHistoryAsOf(history, fixtureKickoff, asOf)`
- `buildPregameFeatures(fixture, history, profiles, firstHalfEvidence)`
- `evaluateAllowedMarkets(features, modelConfig)`
- `selectPrimaryMarket(evaluations, approvedPolicy)`
- `buildPredictionSnapshot(input, evaluation)`
- `settlePick(pick, verifiedResult, settlementRuleVersion)`

Adapter responsibilities:
- GoalMatrix adapter: read the existing competition-history and pre-match profile sources, preserve their freshness/partial metadata, normalize to domain contracts, and provide only verified first-half/odds data if later approved.
- VANTIQ adapter: map VANTIQ's own fixture/history/odds sources into the same contracts; no GoalMatrix provider credentials or DB access.
- Storage adapter: transactionally persist immutable snapshots and append-only settlement events, enforcing idempotency and uniqueness.
- UI adapter: render only domain outputs and explain unavailable/no-pick reasons; it must not calculate probabilities or silently fill missing fields.

No domain function may import `server.js`, `index.html`, live scanner modules, alert trigger constants, push dispatch, or live settlement modules.

## 19. Test matrix and release gates

| Area | Required deterministic cases | Expected behavior |
|---|---|---|
| Fixture identity | exact provider ID; duplicate ID; ambiguous team match; changed kickoff | reject ambiguity; preserve identity history |
| As-of cutoff | result before kickoff; result exactly at kickoff; result after kickoff; missing timestamp | include only proven pre-kickoff data |
| Full-time totals | total goals 0, 1, 2, 3+; null score; malformed score | exact line settlement; null stays pending |
| First half | verified 0-0 HT; 1+ HT; absent HT; invalid HT | only verified HT can settle/evaluate |
| BTTS | 0-0; 1-0; 0-1; 1-1; null side | exact both-scored logic; null pending |
| Probability grid | sum-to-one; O1.5/O2.5/BTTS identities; boundary values | finite [0,1] values, consistent totals |
| Market allowlist | 1X2, double chance, corners, cards, generic O0.5 FT | rejected, never emitted |
| Evidence integrity | missing/null, measured zero, stale, partial, source conflict | preserve distinctions; reject per approved policy |
| Selection | no qualified market; tie; all four available | at most one primary; deterministic tie-break |
| Snapshot | repeated scan; model version change; odds change | idempotent same cycle; immutable historical snapshot |
| Settlement | duplicate event; delayed result; correction; postponed/abandoned | append-only, idempotent, auditable |
| Isolation | simulated DB/provider failure; live scanner integration | Pregame failure cannot affect any live feature |
| Portability | domain tests run without GoalMatrix modules/env | domain package is product-neutral |

Numeric minimum sample sizes, freshness windows, market qualification cutoffs, and tie-break priorities are intentionally not specified here. They require a separate evidence-based proposal and explicit approval.



## 20. Backtest and calibration protocol (required before qualification policy)

The purpose of backtesting is to determine whether each allowed market is reliable enough to show as a pick, not to find a target daily pick count.

### 20.1 Dataset construction
- Build a fixture-level historical dataset with canonical fixture IDs, competition/season, kickoff, final score, half-time score where verified, and source timestamps.
- Reconstruct each fixture's feature set strictly as it was knowable before kickoff. Do not use current-season final tables or profiles that include matches played after the target kickoff.
- Keep fixtures with missing first-half results out of first-half model evaluation; do not infer half-time labels from full-time scores.
- Keep market labels separate: full-time Over 1.5, full-time Over 2.5, first-half Over 0.5, and BTTS.
- Record exclusions and reasons so coverage cannot be improved by silently dropping difficult cases.

### 20.2 Chronological evaluation
- Use rolling-origin / walk-forward evaluation by kickoff time, not random train/test splitting.
- Fit or tune only on earlier fixtures; evaluate on later fixtures. Maintain a final untouched time-based holdout.
- Prevent leakage across duplicate fixtures, rescheduled matches, and repeated team/competition records.
- Report results by market, competition, season, sample-size band, and data-quality band. Do not pool all markets into one headline percentage.
- Compare the current Top Trends baseline against simple reference baselines (competition base rate and a transparent team-rate baseline) using the same eligible fixtures.

### 20.3 Required metrics
- Brier score and log loss for probabilistic forecasts, with clear handling of invalid/absent forecasts.
- Reliability/calibration tables by probability band, with forecast count and observed event rate in each band.
- Coverage: eligible fixtures, evaluated fixtures, no-pick rate, missing-data rate, and first-half data coverage.
- Discrimination metrics may be included as secondary context, but must not replace calibration.
- If odds are available, report bookmaker-implied probability comparisons separately, preserving timestamp and bookmaker. Do not treat odds as ground truth.
- Include uncertainty intervals for reported hit rates and calibration estimates; always show sample counts.

### 20.4 Model and selector review
- Review each market independently. Good Over 1.5 performance does not validate Over 2.5, first-half Over 0.5, or BTTS.
- Check whether model probabilities are over/under-confident and whether recalibration improves the untouched holdout rather than only the tuning window.
- Audit subgroup failures (league, season, home/away balance, data completeness) before defining eligibility rules.
- Define deterministic tie-breaking between multiple eligible markets only after market-specific evidence is reviewed. Prefer no pick over a weak or poorly calibrated selection.
- Document the proposed minimum samples, freshness windows, probability gates, and tie-break rules in a separate decision record with evidence and trade-offs. These values require explicit product-owner approval before code implementation.

### 20.5 Shadow-run report
Before user-visible activation, run the module in shadow mode with no pushes and no impact on live alerts. The report must include:
- fixtures scanned and identity-match failures;
- market evaluations and reasons for rejection;
- picks/no-picks by market and competition;
- source freshness, partial-history rate, and missing first-half coverage;
- model probability calibration and settlement completeness;
- discrepancies between pre-kickoff snapshots and later corrected source results;
- proof that Pregame failures did not change live scanner timings, provider request budgets, or alert histories.

A shadow run is an evaluation stage, not permission to activate the feature. Explicit approval remains required.

## 21. Implementation work packages and dependency order

This section turns the design into reviewable, independently testable work packages. It does not authorize implementation by itself.

### WP0 — Baseline and protection tests
- Record the current main commit and current Top Trends outputs for a fixed set of representative fixtures.
- Add characterization tests around existing shared score-distribution primitives without changing their behavior.
- Add explicit regression assertions for existing live alert thresholds, provider budgets, scanner scheduling, and settlement paths where practical.
- Acceptance: existing tests pass; baseline behavior is documented; no live-facing output changes.

### WP1 — Product-neutral domain package
- Add the closed market registry, versioned contracts, validation, pure probability derivation helpers, selector result types, and settlement predicates.
- Keep the package free of I/O, provider SDKs, database clients, environment variables, and product UI imports.
- Reject unknown market IDs at runtime and in TypeScript types.
- Acceptance: domain tests run in isolation without importing GoalMatrix server/browser modules.

### WP2 — GoalMatrix read-only adapter
- Translate existing competition history and season profiles into the domain contracts.
- Preserve source, fetched-at, partial/stale state, per-team sample counts, and explicit null reasons.
- Enforce asOf strictly before kickoff for every historical feature; fail closed when fixture identity or timestamps are ambiguous.
- Do not add a new provider or increase any existing provider request budget.
- Acceptance: adapter is read-only and produces reproducible feature snapshots; missing first-half data remains unavailable.

### WP3 — Evaluation and policy configuration
- Evaluate each allowed market independently and return explicit rejection reasons.
- Keep numeric sample minimums, freshness windows, probability gates, and tie-break priorities in a versioned policy object.
- Initially ship no active qualification policy: all thresholds remain unset until the backtest decision record is approved.
- Acceptance: no pick can be emitted from an unset/unapproved policy; no daily quota or forced selection exists.

### WP4 — Isolated persistence and settlement
- Add dedicated Pregame-only storage after schema review; do not reuse existing alert tables.
- Enforce immutable pre-kickoff snapshots, unique evaluation keys, append-only settlement events, and idempotent settlement.
- Require verified half-time scores for first-half settlement; preserve pending/void/under-review states for unresolved or corrected results.
- Acceptance: integration tests prove no writes to AI/VIP/Matrix/Cloud/HI/Power Ranking histories.

### WP5 — UI and history
- Add a dedicated Pregame view and match-detail panel using domain output only.
- Display one primary pick at most, distinct probability/odds/calibration fields, positive and negative signals, source freshness, samples, and no-pick reasons.
- Never show unsupported fields as zero or as confident-looking placeholders.
- Acceptance: every displayed value traces to a stored snapshot and provenance record; no nonfunctional controls.

### WP6 — Backtest, shadow mode, and release decision
- Run market-specific chronological backtests and an untouched holdout as described in section 20.
- Shadow-run with no pushes and no live-system side effects; publish coverage, calibration, no-pick rate, data quality, and correction audit.
- Obtain explicit approval for the numeric policy, visible activation, and deployment as separate decisions.
- Acceptance: documented go/no-go review; failing or disabling Pregame cannot degrade live service.

### WP7 — VANTIQ portability
- Inspect VANTIQ's actual repository, runtime, data model, and deployment boundaries before writing its adapter.
- Reuse the product-neutral domain package and contracts; implement a VANTIQ-specific adapter and UI without importing GoalMatrix secrets, provider credentials, or live-alert behavior.
- Acceptance: the same domain test suite passes independently in the VANTIQ environment.

## 22. Proposed domain API signatures

The following TypeScript-like signatures describe the intended boundary; names may be adjusted to repository conventions during implementation, but the behavioral guarantees are normative.

~~~ts
type PregameMarketId =
  | "full_time_over_1_5"
  | "full_time_over_2_5"
  | "first_half_over_0_5"
  | "both_teams_to_score";

type QualityState =
  | "usable" | "stale" | "partial" | "insufficient_sample"
  | "missing" | "invalid" | "conflicting";

interface PregameContext {
  asOf: string;
  kickoffAt: string;
  policyVersion: string;
  schemaVersion: number;
}

interface MarketEvaluation {
  marketId: PregameMarketId;
  eligible: boolean;
  modelProbability: number | null;
  probabilityStatus: "calibrated" | "uncalibrated" | "unavailable";
  supportingSignals: EvidenceSignal[];
  opposingSignals: EvidenceSignal[];
  missingInputs: string[];
  rejectionReasons: string[];
}

interface PregameDomain {
  validateFixture(input: FixtureInput): ValidationResult;
  filterHistoryAsOf(history: HistoryRecord[], context: PregameContext): HistoryRecord[];
  buildPregameFeatures(input: FeatureInput): FeatureSet;
  evaluateAllowedMarkets(features: FeatureSet, policy: ApprovedPolicy): MarketEvaluation[];
  selectPrimaryMarket(evaluations: MarketEvaluation[], policy: ApprovedPolicy): PickDecision;
  buildPredictionSnapshot(input: SnapshotInput): PredictionSnapshot;
  settlePick(pick: PredictionSnapshot, result: VerifiedResult): SettlementDecision;
}
~~~

All probability fields are nullable until valid inputs and the approved calibration policy permit a numeric output. A compile-time type is not a substitute for runtime validation of provider payloads.

## 23. Operational isolation and rollback

- Pregame scanner execution must have its own schedule, concurrency limits, error handling, storage namespace, and observability.
- Pregame must not consume reserved live-provider request capacity or delay existing live scans. Prefer already-collected history; any additional collection requires separate budget approval.
- The feature flag must default to off. Turning it off must stop Pregame evaluation/display without changing live alert flags or data.
- Database migrations must be additive and confined to Pregame tables. Rollback must disable the feature and preserve audit records; do not drop user-visible history as an automatic rollback step.
- No Pregame error may be caught and reclassified as a live-alert success, failure, or settlement event.
- Logs must identify product, fixture key, evaluation ID, market ID, model/policy version, source quality, and rejection reason without exposing credentials.
- Operational dashboards must distinguish scanner failures, source-data failures, evaluation rejections, persistence failures, and settlement delays.

## 24. Explicit decisions still required before implementation

The following are deliberately open and must not be silently selected by an implementer:
1. Numeric minimum sample sizes and freshness windows per feature/market.
2. Calibration acceptance criteria and minimum holdout sample sizes per market.
3. Whether bookmaker odds are included in the first release and, if yes, an approved source and cost.
4. Deterministic market ranking/tie-break policy when multiple markets qualify.
5. Competition-specific settlement edge cases and the authoritative result source.
6. Initial supported competition scope and whether cup/continental competitions remain excluded.
7. User-facing probability wording when calibration is insufficient.
8. The exact GoalMatrix feature flag name and UI placement.
9. VANTIQ repository and its adapter/storage architecture.

Until these decisions are approved, the safe implementation state is read-only/shadow evaluation with no user-facing picks, no pushes, and no production activation.

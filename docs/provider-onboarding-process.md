# GoalMatrix Provider Onboarding Process

Status: engineering playbook / proposal. Documentation only; this does not add providers, change runtime behavior, enable polling, alter thresholds, or deploy anything.

## Objective

Expand real live-football statistical coverage through independently testable provider adapters. Preserve existing live-alert protocols, provider quotas, and production behavior unless a separate implementation change is reviewed and approved.

## 1. Provider intake register

Create one row per provider before integration:

| Field | Required evidence |
|---|---|
| Provider and product/API plan | Exact product name, plan tier, official docs URL |
| Commercial terms | Free quota, paid price, billing cadence, overage, cancellation |
| Authentication | Environment-variable name only; never store or paste secret values in tickets/chat |
| Fixture coverage | Countries, leagues, men/women/youth, live fixture IDs |
| Live metrics | SOT, total shots, dangerous attacks, attacks, corners, possession, fouls, cards, xG, big chances |
| Update behavior | Documented refresh cadence and observed timestamp/freshness |
| Limits | Rate limits, daily/monthly quota, concurrency, 429/Retry-After behavior |
| Rights/reliability | Terms, attribution, SLA/status page, historical availability |

A provider is not considered live-capable because its marketing page lists a metric. Verify the metric on active fixtures while the match is in progress.

## 2. Live-match proof test

Run a controlled test against a small sample of real live fixtures, ideally across different leagues and match states.

For every fixture/metric record:
- provider fixture ID and our matched fixture ID;
- requested-at time, provider event/update timestamp, and response status;
- raw metric value and normalized value;
- whether the metric is cumulative, interval-based, absent, or explicitly zero;
- response latency, quota cost, cache age, and any 429/5xx response.

Acceptance rules:
- Missing/null is unknown, never zero.
- Do not infer or fabricate SOT, dangerous attacks, xG, or any other metric.
- Reject stale/frozen payloads from live decision inputs; retain a diagnostic reason.
- Fixture matching must be unambiguous (teams, competition, kickoff, and provider ID).
- Compare selected values with another independent source where available; disagreements remain visible rather than silently overwritten.
- Test first-half and second-half fixtures, plus women/youth/lower-division competitions where coverage is claimed.

## 3. Adapter contract

Each provider should be isolated behind its own adapter. The shared normalized record should include:
- provider, providerFixtureId, fixtureId;
- observedAt, sourceUpdatedAt, response status;
- per-team metric values for shotsOnTarget, totalShots, dangerousAttacks, attacks, corners, possession, fouls, and xG;
- per-metric status: available, missing, unsupported, stale, or invalid;
- freshness age, freshness result, and reason;
- quota cost, remaining quota, and reset time.

Preserve provider provenance for every metric. Do not treat unsupported metrics as zero.

## 4. Safe request and quota management

- Enforce each provider's documented per-minute, daily, and monthly limits independently.
- Centralize per-provider scheduling, request deduplication, cache, and in-flight request sharing.
- Honor Retry-After; otherwise use bounded exponential backoff with jitter.
- Stop or slow requests when quota is exhausted; never spin on repeated failures.
- Prioritize live fixtures and missing/stale metrics rather than repeatedly fetching complete fresh payloads.
- Record request counts and estimated spend by provider and day.
- Do not change existing SportScore limits or any existing provider budget as part of onboarding.

## 5. Rolling 5-minute / 10-minute metrics

For cumulative counters, store timestamped snapshots per fixture and provider. Calculate interval deltas only from two valid, fresh snapshots covering the intended window. Handle counter resets, halftime, match corrections, and missing snapshots explicitly. Never calculate a delta across a stale or discontinuous interval. A provider that supplies only halftime/fulltime totals does not qualify for rolling live windows.

## 6. Provider scorecard and promotion gates

Score each provider on:
1. Verified live metric breadth.
2. League/competition coverage and fixture-match rate.
3. Freshness and observed update cadence.
4. Accuracy/consistency against independent evidence.
5. Availability, latency, and error rate.
6. Quota efficiency and total monthly cost.

Promotion stages:
- Candidate: docs and price reviewed; no credentials required yet.
- Connected: secret configured server-side; connection/auth test passes.
- Shadow-tested: real live responses collected; no alerts or decisions consume the feed.
- Validated: acceptance tests pass for the claimed metrics and leagues.
- Enabled: separately approved, limited production use with monitoring and rollback.
- Rejected/paused: poor coverage, stale data, unacceptable cost, or repeated failures.

## 7. Rollout and safety boundaries

- Implement one provider per isolated branch/PR.
- Add adapter unit tests using sanitized fixtures and contract tests for missing/null/zero/stale values.
- Add integration diagnostics that expose counts and status, never API keys or full sensitive payloads.
- Run in shadow mode first; compare against current sources.
- Do not connect a new provider to AI/VIP/Matrix alert decisions until separately reviewed and approved.
- Do not alter alert thresholds, market rules, provider limits, or public UI behavior in a provider-adapter PR.
- Do not run database migrations or deploy as part of provider onboarding without explicit approval.
- Keep a kill switch per provider and a documented rollback path.

## 8. Initial provider queue

Start by auditing the existing configured integrations before paying for another service:
- PitchAPI
- Soccer Data
- GOAL API
- SportAPI
- SportScore
- ESPN (coverage/fallback only where currently supported)

Then evaluate additional providers, including Goalserve, against the same live-match proof test and full cost/coverage scorecard. SportMonks remains excluded from the purchase shortlist unless the owner explicitly reopens that option.

## 9. Definition of done for each provider

A provider onboarding PR is complete only when it includes:
- official docs and plan/cost evidence;
- exact environment-variable name (secret value never committed);
- adapter and normalized metric mapping;
- fixture matching and freshness behavior;
- quota/backoff/cache controls;
- tests for missing vs zero, stale data, 429, and malformed payloads;
- live-match evidence showing which metrics actually arrived;
- league coverage and match-rate report;
- shadow-mode results and rollback instructions.

A green unit-test suite alone is not proof of live coverage.

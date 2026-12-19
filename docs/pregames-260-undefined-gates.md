# PRE-GAMES 2.60+ — Defined and Undefined Gates

## Status

This declaration documents the approved fail-closed policy. It does not enable the 30-day pilot, public alerts, PostgreSQL Shadow Ledger writes, migrations, or production deployment.

## Defined gates

| Gate | Approved rule | Scope |
|---|---:|---|
| Market families | `DRAW_1X2`, `DC_AND_BTTS`, `TOTAL_GOALS`, `OUTSIDER_ML`, `CORNERS_OVER` | All PRE-GAMES 2.60+ |
| Minimum decimal odds | `2.60` | All five families |
| DRAW odds band | `2.65–4.40` | `DRAW_1X2`, Tier-1 only |
| Maximum overround | `0.10` (10%) | `DRAW_1X2`, Tier-1 only, using a valid complete 1X2 odds set |

The DRAW overround rule must not be inferred for combination markets or Asian lines. No-vig/overround values must not be fabricated when the required market odds are unavailable.

## Undefined gates — fail closed

The following values or definitions have not been approved. They must never default to zero, negative infinity, an implicit pass, or a JavaScript comparison involving `undefined`/ `NaN`.

| Gate | Configuration | Required rejection reason |
|---|---|---|
| `minEV` | `null` / undefined | `GATE_UNDEFINED:minEV` |
| `minConfidence` | `null` / undefined | `GATE_UNDEFINED:minConfidence` |
| `uncertaintyPenaltyFunction` | Not specified (function signature and behavior pending) | `GATE_UNDEFINED:uncertaintyPenaltyFunction` |
| `minSampleSize` | `null` / undefined | `GATE_UNDEFINED:minSampleSize` |

An evaluator encountering any undefined gate must return an explicit rejected/skipped result with the exact reason. These outcomes are audit diagnostics, not evaluated market signals.

### Audit and PostgreSQL isolation

- Record `GATE_UNDEFINED:*` diagnostics only in the legacy JSONL audit stream or a dedicated `gate_undefined_log`.
- Do **not** write these diagnostics as rejected candidate rows to the PostgreSQL Shadow Ledger. They are not genuine candidate evaluations and would distort pilot denominators and skip-rate metrics.
- Keep `PREGAMES_260_SHADOW_LEDGER_PG=off` while these gates remain undefined.
- Preserve the exact reason per gate so reporting can distinguish an unconfigured gate from a configured gate that a candidate failed.

## LOW_SAMPLE is a separate reporting rule

`LOW_SAMPLE` is not the undefined `minSampleSize` gate.

For headline reporting only, a bucket with `sample_size < 100` must not display headline ROI and should be labelled `LOW_SAMPLE`. This reporting label does not make the bucket evaluable, does not satisfy `minSampleSize`, and does not permit candidate acceptance. The independent minimum sample required to open a bucket as evaluable remains undefined.

## Pilot entry criteria

The 30-day pilot remains **BLOCKED** until an authoritative source (approved owner decision, signed-off documentation, or versioned configuration) supplies:
1. the numeric `minEV`;
2. the numeric `minConfidence`;
3. the complete uncertainty-penalty function signature, inputs, and behavior;
4. the independent `minSampleSize` rule, including its scope (per family/bucket/league) and versioning.

No placeholder numbers may be substituted. Once values are approved, they must be versioned, covered by tests, and explicitly reviewed before the pilot can open.

## Explicit non-goals

This declaration does not change market definitions, providers, quotas, live alerts, AI/VIP/Matrix/Cloud alerts, Power Ranking, Top Trends, existing thresholds, database schema, or production behavior. It authorizes no merge or deployment.

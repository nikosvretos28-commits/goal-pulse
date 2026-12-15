# Pregame isolated section — implementation preview

This change adds a separate Pregame entry point and candidate-review panel. The existing Top Trends panel, ranking, model output, and display filter are not modified.

## Delivered in this PR
- A dedicated `PREGAME · ΠΡΟΤΑΣΕΙΣ` button and separate panel.
- Product-neutral domain module with a closed four-market allowlist.
- Strict pre-kickoff history filtering.
- First-half Over 0.5 remains unavailable without verified first-half-specific evidence.
- BTTS requires independent support for both teams.
- Selector fails closed and emits no picks until an approved qualification policy is supplied.
- Candidate review is explicitly labeled as evaluation only, not a betting recommendation.

## Deliberately not activated
The specification leaves numeric qualification thresholds, calibration gates, and market tie-break policy unapproved. Therefore this PR does not issue active picks, persist picks, settle picks, run a scanner, or add a database migration. It does not add a provider or use bookmaker odds. No live alert, threshold, protocol, provider limit, or alert history is changed.

## Next approval gate
Before active recommendations: approve a reproducible market-specific qualification policy after chronological backtesting, and approve a separate persistence/settlement implementation. Production deployment remains a separate explicit action.

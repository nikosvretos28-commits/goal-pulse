# Top Trends prediction model audit and upgrade plan

## Scope and safety boundaries

This work is limited to the pre-match Top Trends prediction path in `index.html`.
It must not change live alerts, Cloud Alert, Matrix Alert, AI/VIP rules, provider
limits, live-stat collection, or any alert thresholds.

This first commit is an audit/specification only. It deliberately does not alter
production predictions or display claims before a reproducible historical
backtest exists.

## Verified current implementation

Top Trends calls `buildTipOptions(match, history)`, which calls
`competitionProbabilities(home, away, history)`. The same returned object
supplies `bestHome/bestAway` and `ph/px/pa`; therefore the displayed exact
score and 1X2 percentages come from one score distribution, not two independent
predictors.

Current calculation:

1. Requires at least 4 finished competition matches and at least 2 matches
   involving each team.
2. Calculates each team's goals-for and goals-against averages from all
   available finished competition matches involving that team.
3. Uses venue-specific averages only when at least 2 home samples for the
   home team and 2 away samples for the away team are available.
4. Sets expected goals to the arithmetic mean of the relevant attack and
   opponent-defence averages, clamped to [0.15, 4.5].
5. Calculates independent Poisson goal probabilities for each team for goals
   0 through 8, multiplies them into a score grid, then renormalizes the
   truncated grid to sum to 1.
6. Sums the grid into home win (`ph`), draw (`px`), away win (`pa`), and
   other markets. The most likely individual cell becomes `bestHome/bestAway`.
7. Top Trends sorts the qualifying market options by probability and displays
   up to three options with probability >= 62%. That 62% is an existing display
   filter and is out of scope for changes in this work.

## Why 1-1 can coexist with 44% / 23% / 33%

The exact-score probability is the probability of one cell, e.g. P(1-1).
The draw probability is the sum of every draw cell: P(0-0)+P(1-1)+P(2-2)+...
The home-win probability is the sum of all home-win cells. Consequently, the
most likely single score can be 1-1 even while the home-win aggregate is the
largest 1X2 outcome. It is not, by itself, a contradiction.

## Issues to investigate before changing the model

- The minimum sample gate is weak: 4 competition matches overall and 2
  appearances per team can produce unstable estimates.
- Current team averages are not time-decayed; old matches can have the same
  influence as recent matches.
- Venue adjustment is a hard switch based on two samples, rather than a
  shrinkage/blending approach that reflects sample size.
- Independent Poisson assumptions may understate low-score dependence.
- The 0..8 goal grid is truncated and renormalized. The omitted tail is
  probably small for ordinary rates but should be measured, not assumed.
- No calibration or out-of-sample performance evidence is exposed by this
  function. A higher-looking probability is not necessarily a better forecast.

## Proposed implementation sequence

### Phase 1 — Characterization tests (no prediction changes)

Create deterministic tests for:
- score-grid probabilities sum to 1 after normalization;
- 1X2 probabilities sum to 1 within floating-point tolerance;
- `ph`, `px`, and `pa` equal sums of the corresponding score cells;
- `bestHome/bestAway` identifies the highest-probability score cell;
- exact-score probability is never confused with the aggregate draw chance;
- insufficient history returns no prediction;
- zero/invalid scores and missing team data do not silently become valid samples.

### Phase 2 — Backtest baseline

Run rolling-origin tests by competition and date, using only matches available
before each forecast date. Record sample counts and evaluate:
- multiclass Brier score and log loss for 1X2;
- exact-score log loss (with a documented probability floor);
- calibration buckets for 1/X/2;
- coverage: how many fixtures have enough valid history;
- results split by competition and sample-size band.

Do not tune on the same fixtures used for final evaluation. Keep a chronological
holdout period.

### Phase 3 — Candidate model (behind a separate function/flag)

Only if baseline evidence supports it, test:
- recency weighting with a documented decay half-life;
- attack/defence strength relative to league scoring rates;
- venue estimates shrunk toward overall team estimates when venue samples are
  small;
- a low-score dependence correction (e.g. Dixon-Coles) only if it improves
  out-of-sample calibration;
- a sufficiently wide Poisson score grid with explicit tail-mass reporting.

All 1X2, exact-score, totals and BTTS outputs must be derived from the same
normalized score matrix.

### Phase 4 — Shadow comparison and release

Run old and candidate models side by side without changing displayed picks.
Compare them on a fixed holdout and shadow period. Promote only if the
pre-agreed metrics improve without unacceptable loss of coverage. Keep the
existing model as a rollback path.

## Acceptance criteria

- No changes to alert protocols, thresholds, provider limits, or live code paths.
- No forecast when required history is insufficient or malformed.
- 1X2 and all derived markets reconcile exactly with the score matrix.
- The displayed top exact scores include their individual probabilities.
- Sample size and data coverage are visible, so a forecast from a tiny sample
  is not presented as equally reliable as one from a large sample.
- Baseline and candidate metrics are reproducible and saved with the PR.
- No candidate replaces the current model solely because it produces more
  decisive-looking percentages.

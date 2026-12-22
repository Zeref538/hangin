# Second attempt: 6, 12 and 24 hours

**Status: written and committed before the holdout was scored.**

The first attempt (`docs/ATTEMPT_NEXT.md`) stopped at 1.8% on 24 h, under its 2% bar. Its test year (2025-09-20..2026-09-20) has been scored more than once, so it is now development data only.

## Development screen

`python ml/attempt_next2.py dev`. Train before the spent test year, score on it, 1 seed, n = 43,775 / 43,745 / 43,685 hours (6 / 12 / 24 h), 5 cities. MAE in ug/m3, gain against `base`.

| Arm | 6 h | 12 h | 24 h |
|--|--|--|--|
| base | 3.176 (+0.00%) | 3.813 (+0.00%) | 4.096 (+0.00%) |
| pair | 3.102 (+2.32%) | 3.702 (+2.91%) | 4.026 (+1.70%) |
| path | 3.106 (+2.21%) | 3.693 (+3.15%) | 4.005 (+2.23%) |
| nb | 3.094 (+2.58%) | 3.696 (+3.08%) | 3.990 (+2.59%) |
| delta | 3.213 (-1.18%) | 3.839 (-0.67%) | 4.111 (-0.38%) |
| pairdelta | 3.191 (-0.48%) | 3.771 (+1.12%) | 4.031 (+1.58%) |
| l2 | 3.150 (+0.81%) | 3.768 (+1.20%) | 4.061 (+0.84%) |
| all | 3.098 (+2.46%) | 3.695 (+3.10%) | 3.987 (+2.65%) |
| alll2 | 3.136 (+1.27%) | 3.740 (+1.94%) | 4.017 (+1.92%) |
| pair+l2 | 3.089 (+2.73%) | 3.702 (+2.93%) | 4.007 (+2.17%) |
| path+pairdelta | 3.085 (+2.86%) | 3.704 (+2.88%) | 3.978 (+2.87%) |
| path+l2 | 3.089 (+2.73%) | 3.688 (+3.29%) | 3.971 (+3.05%) |
| all+l2 | 3.080 (+3.02%) | 3.682 (+3.44%) | 3.955 (+3.44%) |

- `pair`: forecast wind and rain at the target hour (issued about a day earlier) and the same-hour 7-day mean.
- `path`: `pair` plus the mean day-ahead forecast over every hour between now and the target.
- `nb`: `pair` plus the mean PM2.5 of the other training cities now, and its gap to this city.
- `delta`, `pairdelta`: predict the change from half "now" and half "same hour yesterday".
- `l2`, `alll2`: same trees with squared-error loss (the live recipe uses absolute error).
- `all`: `pair` + `path` + `nb`. `x+y`: average of the two predictions.

Not tried: more training cities (needs a long extra download) and averaging with the LSTM (would add torch to the hourly job).

## Candidate (one, for all three horizons)

`all+l2`: the average of two tree models on the same features, one with absolute-error loss and one with squared-error loss. It had the lowest development MAE at 6, 12 and 24 h. 1 h is not attempted and keeps its model.

## Holdout

- Issue hours 2026-09-21 00:00 to 2026-12-15 23:00 (86 days, 5 cities). Targets run up to 24 h later. The weather archive lags about 5 days, so later days are left out.
- **This covers one part of the year only** (late wet season into the start of the dry season). It says nothing about February to August.
- Purge: a training row's target hour must be before 2026-09-21 00:00.
- Availability was checked by counting non-empty values only: all 93 days from 09-21 to 12-22 have 120 of 120 city-hours for PM2.5, weather and day-ahead weather. No model was scored on them.
- The live models' monthly retrain gate and live scorecard have already graded the current feature set on some of these days. The new features have never been scored on them.
- Seeds 0, 1, 2. Baseline: the current 43 features on exactly the same training and test rows, same hyperparameters.

## Win rule, per horizon

A horizon wins only if all three hold:

1. Mean MAE over seeds at least 2% below the baseline's.
2. The gain is more than 3 times the larger seed range.
3. A paired bootstrap over whole days (2,000 draws, seed 0) puts the 95% interval of the MAE difference below zero.

A horizon that does not win keeps its current model. If none wins, nothing ships. The holdout is scored once: no changed features and no second run.

## Results

Scored once on 2026-12-23 (`python ml/attempt_next2.py holdout`, full output in `data/attempt_next2.json`). Each horizon: 10,320 hours, 86 days, 5 cities, 3 seeds. MAE in ug/m3.

| Horizon | Naive | Baseline | Candidate | Gain | 3x seed range | 95% interval of the difference | Wins |
|--|--|--|--|--|--|--|--|
| 6 h | 4.095 | 2.657 | 2.629 | 1.06% | 0.028 | -0.084 to +0.028 | no |
| 12 h | 5.252 | 3.093 | 3.046 | 1.52% | 0.038 | -0.133 to +0.036 | no |
| 24 h | 3.705 | 3.228 | 3.139 | 2.78% | 0.057 | -0.175 to -0.008 | **yes** |

- 24 h wins on all three tests, so it gets the new model. The interval's upper end is close to zero: the gain is real by the rule but small and not certain to be 2% or more.
- 6 and 12 h gained on average but under the bar, and their intervals include zero. They keep their models.
- One part of the year only (2026-09-21 to 2026-12-15).
- Against the naive guess, 24 h goes from +12.9% to +15.3% on these days.

### Likely-range band for the new 24 h model

Measured on the spent test year (development data, n = 43,685), same method as `ml/intervals.py`: coverage 83.9% (below 5.2%, above 11.0%), median width 11.0. With the current inputs on the same run: 81.2%, width 10.6.

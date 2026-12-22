"""
Hangin: second attempt at the longer horizons. Rules: docs/ATTEMPT_NEXT_2.md.

  python ml/attempt_next2.py dev       screen ideas on the spent test year (seed 0)
  python ml/attempt_next2.py holdout   score the pre-written candidates, once (seeds 0,1,2)

Needs data/history.parquet, data/unseen.parquet, data/prevday_weather.parquet and
data/models/. Every finished fit is saved to data/attempt_next2_parts/, so a
crashed or stopped run picks up where it left off when started again.
"""
import json
import os
import pickle
import sys
import time

import numpy as np
import pandas as pd
from sklearn.base import clone

import common as C
from attempt_24h import A1, A2, add_features

HORIZONS = [6, 12, 24]
DEV_END = pd.Timestamp("2026-09-20 23:00")
HOLDOUT_START = pd.Timestamp("2026-09-21 00:00")
HOLDOUT_END = pd.Timestamp("2026-12-15 23:00")  # last issue hour scored
PARTS = C.DATA / "attempt_next2_parts"
PATH = ["fc_precip_path", "fc_wind_path", "fc_u_path", "fc_v_path"]
NB = ["pm2_5_nb", "pm2_5_nb_diff"]
PAIR = A1 + A2
# arm -> (extra features, predict the change from the anchor?, loss override)
ARMS = {
    "base": ([], False, None),
    "pair": (PAIR, False, None),
    "path": (PAIR + PATH, False, None),
    "nb": (PAIR + NB, False, None),
    "delta": ([], True, None),
    "pairdelta": (PAIR, True, None),
    "l2": (PAIR, False, "squared_error"),
    "all": (PAIR + PATH + NB, False, None),
    "alll2": (PAIR + PATH + NB, False, "squared_error"),
}
# holdout candidate per horizon, filled in from the development table BEFORE scoring
CANDIDATE = {h: ["all", "alll2"] for h in HORIZONS}  # their predictions are averaged


def build(df, w, h):
    f = add_features(C.make_features(df, horizon=h), w, h)
    g = f.groupby("city", sort=False)
    # hours (t, t+h]: each was forecast ~24 h before it, so all issued at or before t
    for src, dst in (("precipitation_previous_day1", "fc_precip_path"),
                     ("wind_speed_10m_previous_day1", "fc_wind_path"),
                     ("_u", "fc_u_path"), ("_v", "fc_v_path")):
        f[dst] = g[src].transform(lambda s: s.rolling(h, min_periods=max(1, h // 2)).mean().shift(-h))
    # mean of the other training cities right now
    t = f.groupby("time")["pm2_5"]
    n = t.transform("count") - f["pm2_5"].notna()
    f["pm2_5_nb"] = (t.transform("sum") - f["pm2_5"].fillna(0)) / n.where(n > 0)
    f["pm2_5_nb_diff"] = f["pm2_5_nb"] - f["pm2_5"]
    # half "now", half "same hour as the target, one day earlier" (at or before t for h <= 24)
    yday = f.groupby("city", sort=False)["pm2_5"].shift(24 - h)
    f["anchor"] = 0.5 * f["pm2_5"] + 0.5 * yday.fillna(f["pm2_5"])
    return f.dropna(subset=["target", "pm2_5", "pm2_5_lag1"])


def load():
    df = pd.concat([pd.read_parquet(C.DATA / "history.parquet"),
                    pd.read_parquet(C.DATA / "unseen.parquet")]).reset_index(drop=True)
    return df, pd.read_parquet(C.DATA / "prevday_weather.parquet")


def fit_predict(tag, arm, h, seed, tr, te, recipe):
    """One fit, saved to disk; returns predictions for the rows of te."""
    path = PARTS / f"{tag}_{arm}_h{h}_s{seed}.npy"
    if path.exists():
        return np.load(path)
    extra, delta, loss = ARMS[arm]
    cols = C.FEATURES + extra
    m = clone(recipe).set_params(random_state=seed, **({"loss": loss} if loss else {}))
    t0 = time.perf_counter()
    m.fit(tr[cols], tr["target"] - tr["anchor"] if delta else tr["target"])
    p = m.predict(te[cols]) + (te["anchor"].values if delta else 0)
    p = np.clip(p, 0, None)
    PARTS.mkdir(exist_ok=True)
    with open(str(path) + ".tmp", "wb") as fh:
        np.save(fh, p)
    os.replace(str(path) + ".tmp", path)
    print(f"  fit {tag} {arm} h{h} s{seed}: {time.perf_counter() - t0:.0f}s "
          f"(train {len(tr)}, scored {len(te)})", flush=True)
    return p


def recipe_for(h):
    return pickle.load(open(C.DATA / "models" / f"model_h{h}.pkl", "rb"))


def dev():
    df, w = load()
    df = df[df["time"] <= DEV_END]  # nothing from the holdout is even built
    test_start = DEV_END - pd.Timedelta(days=365)
    rows = []
    for h in HORIZONS:
        f = build(df, w, h)
        tr = f[f["time"] + pd.Timedelta(hours=h) < test_start]
        te = f[f["time"] >= test_start]
        y = te["target"].values
        season = ((te["time"] >= "2025-09-21") & (te["time"] < "2025-12-16")).values
        preds = {a: fit_predict("dev", a, h, 0, tr, te, recipe_for(h)) for a in ARMS}
        preds["pair+l2"] = (preds["pair"] + preds["l2"]) / 2
        preds["path+pairdelta"] = (preds["path"] + preds["pairdelta"]) / 2
        preds["path+l2"] = (preds["path"] + preds["l2"]) / 2
        preds["all+l2"] = (preds["all"] + preds["alll2"]) / 2
        base = np.mean(np.abs(y - preds["base"]))
        for a, p in preds.items():
            err = np.abs(y - p)
            r = {"horizon_h": h, "arm": a, "n": len(y), "mae": round(float(err.mean()), 4),
                 "gain_pct": round(float(100 * (base - err.mean()) / base), 2),
                 "n_season": int(season.sum()),
                 "mae_season": round(float(err[season].mean()), 4)}
            rows.append(r)
            print(f"{h:>2}h {a:<15} MAE {r['mae']:.4f} gain {r['gain_pct']:+.2f}%  "
                  f"(Sep-Dec 2025: {r['mae_season']:.4f}, n={r['n_season']})", flush=True)
        dump({"period": f"{test_start:%Y-%m-%d}..{DEV_END:%Y-%m-%d}", "seed": 0, "rows": rows},
             "attempt_next2_dev.json")


def dump(obj, name):
    tmp = C.DATA / (name + ".tmp")
    json.dump(obj, open(tmp, "w"), indent=1)
    os.replace(tmp, C.DATA / name)


def day_bootstrap(diff, days, draws=2000):
    """95% interval of the mean per-row error difference, resampling whole days."""
    g = pd.DataFrame({"d": diff, "day": days}).groupby("day")["d"].agg(["sum", "count"])
    idx = np.random.default_rng(0).integers(0, len(g), (draws, len(g)))
    means = g["sum"].values[idx].sum(axis=1) / g["count"].values[idx].sum(axis=1)
    return [float(np.quantile(means, q)) for q in (0.025, 0.975)]


def holdout():
    assert CANDIDATE, "write the candidates (and commit the rules) first"
    out_path = C.DATA / "attempt_next2.json"
    assert not out_path.exists(), "the holdout has already been scored"
    df, w = load()
    rows = []
    for h in HORIZONS:
        f = build(df, w, h)
        tr = f[f["time"] + pd.Timedelta(hours=h) < HOLDOUT_START]
        te = f[(f["time"] >= HOLDOUT_START) & (f["time"] <= HOLDOUT_END)]
        y = te["target"].values
        errs = {}
        for name, arms in (("base", ["base"]), ("cand", CANDIDATE[h])):
            errs[name] = [np.abs(y - np.mean([fit_predict("hold", a, h, s, tr, te, recipe_for(h))
                                              for a in arms], axis=0)) for s in (0, 1, 2)]
        b, c = ([float(e.mean()) for e in errs[k]] for k in ("base", "cand"))
        gain = np.mean(b) - np.mean(c)
        noise = 3 * max(max(b) - min(b), max(c) - min(c))
        lo, hi = day_bootstrap(np.mean(errs["cand"], axis=0) - np.mean(errs["base"], axis=0),
                               te["time"].dt.date.values)
        naive = float(np.mean(np.abs(y - te["pm2_5"].values)))
        rows.append({
            "horizon_h": h, "candidate": CANDIDATE[h], "n_train": len(tr), "n_test": len(te),
            "n_days": int(te["time"].dt.date.nunique()), "naive_mae": round(naive, 4),
            "base_seeds": [round(v, 4) for v in b], "cand_seeds": [round(v, 4) for v in c],
            "base_mae": round(float(np.mean(b)), 4), "cand_mae": round(float(np.mean(c)), 4),
            "gain_pct": round(float(100 * gain / np.mean(b)), 2), "noise_3x_range": round(noise, 4),
            "diff_ci95": [round(lo, 4), round(hi, 4)],
            "wins": bool(gain >= 0.02 * np.mean(b) and gain > noise and hi < 0)})
        print(json.dumps(rows[-1]), flush=True)
    dump({"plan": "docs/ATTEMPT_NEXT_2.md",
          "holdout": f"{HOLDOUT_START:%Y-%m-%d}..{HOLDOUT_END:%Y-%m-%d}", "horizons": rows},
         "attempt_next2.json")


if __name__ == "__main__":
    {"dev": dev, "holdout": holdout}[sys.argv[1]]()

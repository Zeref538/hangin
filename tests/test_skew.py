"""The live job must build the same model inputs as training for the same city and hour."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import common as C  # noqa: E402
import forecast as F  # noqa: E402

NOW = pd.Timestamp("2026-03-20 14:00")
H = 24


def _times():
    return pd.date_range("2026-03-01", "2026-03-22 23:00", freq="h")


def _raw(city, i):
    t = _times()
    rng = np.random.default_rng(i)
    cols = ("pm2_5", "pm10", "carbon_monoxide", "nitrogen_dioxide", "ozone", "sulphur_dioxide",
            *C.WX_VARS.split(","))
    df = pd.DataFrame({c: rng.uniform(1, 50, len(t)) for c in cols})
    return df.assign(time=t, city=city["id"], lat=city["lat"], lon=city["lon"])


def _prev(city, i):
    t = _times()
    rng = np.random.default_rng(100 + i)
    return pd.DataFrame({c: rng.uniform(0, 30, len(t)) for c in C.PREV_VARS}).assign(time=t, city=city["id"])


def _window(df, past_days, forecast_days):
    """What Open-Meteo returns for past_days/forecast_days when asked at NOW."""
    start = NOW.normalize() - pd.Timedelta(days=past_days)
    end = NOW.normalize() + pd.Timedelta(days=forecast_days)
    return df[(df["time"] >= start) & (df["time"] < end)].copy()


class Spy:
    """Stands in for a fitted model and keeps the row it was asked about."""
    feature_names_in_ = np.array(C.FEATURES + C.EXTRA_FEATURES)

    def predict(self, X):
        self.X = X
        return np.array([10.0])


@pytest.mark.parametrize("city", [C.CITIES[0], C.EXTRA_CITIES[0]], ids=lambda c: c["id"])
def test_live_features_match_training(monkeypatch, city):
    everyone = C.CITIES if city in C.CITIES else C.CITIES + [city]
    raws = {c["id"]: _raw(c, i) for i, c in enumerate(everyone)}
    prevs = {c["id"]: _prev(c, i) for i, c in enumerate(everyone)}

    # training: the whole record at once, the future included, as refit.py builds it
    ids = [c["id"] for c in C.CITIES]
    ref = C.make_features(pd.concat([raws[i] for i in ids]), horizon=H)
    f = ref if city["id"] in ids else C.make_features(raws[city["id"]], horizon=H)
    train = C.add_extra_features(f, pd.concat(prevs.values()), H, ref)
    want = train[(train["city"] == city["id"]) & (train["time"] == NOW)].iloc[0]

    # live: only what the hourly job can download at NOW
    monkeypatch.setattr(C, "fetch_recent", lambda c, past_days=3: _window(raws[c["id"]], past_days, 2))
    monkeypatch.setattr(C, "fetch_prevday",
                        lambda c, past_days, forecast_days: _window(prevs[c["id"]], past_days, forecast_days))
    spy = Spy()
    models = {h: {"mid": spy if h == H else Spy(), "lo": Spy(), "hi": Spy(), "margin": 0.0}
              for h in C.HORIZONS}
    F.city_payload(city, models, NOW, [], {}, {})

    cols = C.FEATURES + C.EXTRA_FEATURES
    got = spy.X.iloc[0][cols].to_numpy(float)
    expected = want[cols].to_numpy(float)
    differs = [c for c, a, b in zip(cols, got, expected) if not np.isclose(a, b, equal_nan=True)]
    assert not differs, f"train/serve skew in {differs}"
    assert not np.isnan(want[C.EXTRA_FEATURES].to_numpy(float)).any(), "test data left a new input empty"

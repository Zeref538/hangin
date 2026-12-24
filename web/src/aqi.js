// EPA AQI categories mapped to plain language + display colors.
// `word` is the one-word verdict shown to non-technical users;
// the official category name still appears as secondary text.
export const AQI_META = {
  "Good": {
    word: "Clean", bg: "#4dd179", ink: "var(--cat-good)", glow: "rgba(77,209,121,.18)",
    plain: "The air is clean. Perfect for a run, a walk, or leaving the windows open.",
  },
  "Moderate": {
    word: "Okay", bg: "#f5d442", ink: "var(--cat-moderate)", glow: "rgba(245,212,66,.14)",
    plain: "The air is okay for most people. If you're extra sensitive (asthma, allergies), just take it easy outside.",
  },
  "Unhealthy for Sensitive Groups": {
    word: "Risky for some", bg: "#f5a35c", ink: "var(--cat-usg)", glow: "rgba(245,163,92,.16)",
    plain: "Fine for most, but kids, seniors, pregnant women, and people with asthma or heart issues should cut back on time outdoors.",
  },
  "Unhealthy": {
    word: "Bad", bg: "#e66767", ink: "var(--cat-unhealthy)", glow: "rgba(230,103,103,.18)",
    plain: "Not a good day to be outside for long. Anyone can start feeling it, so consider a mask and keep windows closed.",
  },
  "Very Unhealthy": {
    word: "Very bad", bg: "#a678b8", ink: "var(--cat-very)", glow: "rgba(166,120,184,.2)",
    plain: "Health alert. Stay indoors as much as you can and wear a good mask (N95) if you must go out.",
  },
  "Hazardous": {
    word: "Dangerous", bg: "#c46a7d", ink: "var(--cat-hazardous)", glow: "rgba(196,106,125,.22)",
    plain: "Emergency levels. Stay inside, seal windows, and use an air purifier if you have one.",
  },
};

// bg = fill behind dark text (same in both themes); ink = the colour as TEXT (per theme)
const FALLBACK = { word: "n/a", bg: "#7d8894", ink: "var(--muted)", glow: "transparent", plain: "" };
export const catMeta = (category) => AQI_META[category] ?? FALLBACK;

// Open-Meteo times carry no zone and mean Manila time; generated_at is UTC and ends in Z.
const toDate = (iso) => new Date(iso.endsWith("Z") ? iso : `${iso}+08:00`);
const PH = { timeZone: "Asia/Manila", hour: "numeric", hour12: true };

export const fmtTime = (iso) =>
  toDate(iso).toLocaleString("en-PH", { ...PH, month: "short", day: "numeric" });

export const fmtHour = (iso) => toDate(iso).toLocaleString("en-PH", PH);

export const addHours = (iso, h) =>
  new Date(Date.parse(`${iso}Z`) + h * 36e5).toISOString().slice(0, 16);

export const agoLabel = (iso, at = Date.now()) => {
  const h = Math.floor((at - toDate(iso)) / 36e5);
  return h < 1 ? "less than an hour ago" : h === 1 ? "1 hour ago" : `${h} hours ago`;
};

// Forecasts count from the last reading, and GitHub often starts the hourly refresh hours
// late. Keep the ones still ahead, with `left` = hours from the visitor's clock.
export const upcoming = (city, at = Date.now()) =>
  city.forecast
    .map((f) => ({ ...f, time: addHours(city.now.time, f.horizon_h) }))
    .filter((f) => toDate(f.time) > at)
    .map((f) => ({ ...f, left: Math.max(1, Math.round((toDate(f.time) - at) / 36e5)) }));

// "in 1 hour", "in 6 hours", "this time tomorrow"
export const horizonLabel = (h) =>
  h === 24 ? "This time tomorrow" : h === 1 ? "In 1 hour" : `In ${h} hours`;

// severity rank 0 (Good) .. 5 (Hazardous) for activity advice
const CAT_ORDER = Object.keys(AQI_META);
export const severity = (category) => Math.max(0, CAT_ORDER.indexOf(category));

export const haversineKm = (a, b) => {
  const R = 6371, d = Math.PI / 180;
  const dLat = (b.lat - a.lat) * d, dLon = (b.lon - a.lon) * d;
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * d) * Math.cos(b.lat * d) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};

// EPA 2024 PM2.5 table, the same rows as AQI_BP in ml/common.py: [pm low, pm high, score low, score high]
const AQI_BP = [
  [0, 9, 0, 50], [9.1, 35.4, 51, 100], [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200], [125.5, 225.4, 201, 300], [225.5, 325.4, 301, 500],
];
// The history in forecasts.json carries PM2.5 only, so past hours get their score here.
// It can be 1 point off: the file rounds PM2.5 to 0.1 and Python scored the unrounded number.
export const pmToAqi = (pm) => {
  const i = AQI_BP.findIndex(([, hi]) => pm <= hi);
  if (i < 0) return { aqi: 500, category: CAT_ORDER[5] };
  const [lo, hi, a, b] = AQI_BP[i];
  return { aqi: Math.round((b - a) / (hi - lo) * (pm - lo) + a), category: CAT_ORDER[i] };
};

// Every hour we can stand behind, in order: 48 measured, then the 4 predicted.
// h = hours from the last reading. Nothing is filled in between predictions.
export const timeline = (city) => [
  ...city.history.filter((p) => p.pm2_5 != null).map((p) => ({
    ...p, ...(p.time === city.now.time ? city.now : pmToAqi(p.pm2_5)), kind: "measured",
    h: (Date.parse(`${p.time}Z`) - Date.parse(`${city.now.time}Z`)) / 36e5,
  })),
  ...city.forecast.map((f) => ({
    ...f, kind: "predicted", h: f.horizon_h, time: addHours(city.now.time, f.horizon_h),
  })),
];

// The score line shows its six bands at equal width, so the marker moves band by band.
const SCORE_STOPS = [0, 50, 100, 150, 200, 300, 500];
export const scorePct = (aqi) => {
  const a = Math.min(Math.max(aqi, 0), 500);
  const i = Math.max(1, SCORE_STOPS.findIndex((s) => a <= s));
  const [lo, hi] = [SCORE_STOPS[i - 1], SCORE_STOPS[i]];
  return ((i - 1 + (a - lo) / (hi - lo)) / 6) * 100;
};

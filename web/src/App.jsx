import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import CityMap from "./CityMap.jsx";
import Air from "./Air.jsx";
import Wind from "./Wind.jsx";
import { calm } from "./glide.js";
import { CityRanking, Pollutants } from "./Panels.jsx";
import { Learned, Trust } from "./Trust.jsx";
import { catMeta, fmtTime, haversineKm } from "./aqi.js";

function ThemeButton() {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute("data-theme") || "dark");
  const next = theme === "dark" ? "light" : "dark";
  const flip = (e) => {
    const root = document.documentElement;
    const go = () => {
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) { /* private mode: still switches, just not remembered */ }
      flushSync(() => setTheme(next));
    };
    if (!document.startViewTransition || calm()) return go();
    // the new theme spreads out from the button
    const b = e.currentTarget.getBoundingClientRect();
    root.style.setProperty("--from", `${b.x + b.width / 2}px ${b.y + b.height / 2}px`);
    document.startViewTransition(go);
  };
  return (
    <button className="themebtn" onClick={flip} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
           strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {theme === "dark"
          ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
          : <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />}
      </svg>
    </button>
  );
}

const GitHubIcon = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>
);

/* ---------- searchable city picker ---------- */
function CitySearch({ cities, activeId, onPick }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const boxRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const matches = useMemo(() => {
    const all = [...cities].sort((a, b) => a.name.localeCompare(b.name));
    const s = q.trim().toLowerCase();
    return s ? all.filter((c) => c.name.toLowerCase().includes(s)) : all;
  }, [cities, q]);

  useEffect(() => { setHi(0); }, [q]);

  const choose = (id) => { onPick(id); setOpen(false); setQ(""); };

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, matches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter" && open && matches[hi]) { e.preventDefault(); choose(matches[hi].id); }
    else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div className="citysearch" ref={boxRef}>
      <svg className="mag" width="15" height="15" viewBox="0 0 24 24" fill="none"
           stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
      </svg>
      <input type="text" placeholder={`Search all ${cities.length} cities…`} value={q}
             aria-label="Search cities" aria-expanded={open} role="combobox"
             onFocus={() => setOpen(true)}
             onChange={(e) => { setQ(e.target.value); setOpen(true); }}
             onKeyDown={onKey} />
      {open && (
        <div className="citymenu" role="listbox">
          {matches.length === 0 && <div className="empty">No city matches "{q}"</div>}
          {matches.map((c, i) => {
            const meta = catMeta(c.now.category);
            return (
              <button key={c.id} role="option"
                      aria-selected={c.id === activeId}
                      className={`${c.id === activeId ? "active" : ""} ${i === hi ? "hi" : ""}`}
                      onPointerEnter={() => setHi(i)}
                      onClick={() => choose(c.id)}>
                <span>{c.name}{c.featured ? " ★" : ""}</span>
                <span className="pill" style={{ background: meta.bg }}>
                  {c.now.aqi} · {meta.word}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- the country in one sentence ---------- */
function Summary({ cities, onPick }) {
  const sorted = [...cities].sort((a, b) => a.now.pm2_5 - b.now.pm2_5);
  const avg = sorted.reduce((sum, c) => sum + c.now.pm2_5, 0) / sorted.length;
  const clean = sorted.filter((c) => c.now.category === "Good").length;
  const city = (c) => <button className="inline" onClick={() => onPick(c.id)}>{c.name}</button>;
  return (
    <p className="settle">
      <b>{clean} of {cities.length} Philippine cities</b> had clean air at the last check.
      Cleanest: {city(sorted[0])} ({sorted[0].now.pm2_5}). Haziest: {city(sorted.at(-1))} ({sorted.at(-1).now.pm2_5}).
      The average was {avg.toFixed(1)} µg/m³ of fine dust.
    </p>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [cityId, setCityId] = useState("manila");
  const [followMap, setFollowMap] = useState(false);
  const [userLoc, setUserLoc] = useState(null); // {lat, lon, km, cityName} | "asking" | "denied"

  const locate = () => {
    if (!navigator.geolocation || !data) return;
    setUserLoc("asking");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const me = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        const nearest = data.cities.reduce((a, b) =>
          haversineKm(me, b) < haversineKm(me, a) ? b : a);
        setUserLoc({ ...me, km: Math.round(haversineKm(me, nearest)),
                     cityName: nearest.name });
        setCityId(nearest.id);
        setFollowMap(true);
      },
      () => setUserLoc("denied"),
      { timeout: 10000 });
  };

  const load = () => {
    setErr(null);
    fetch("/forecasts.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .then(setData)
      .catch((e) => setErr(e));
  };
  useEffect(load, []);

  const pick = (id) => { setCityId(id); setFollowMap(true); };
  const pickAndShow = (id) => { pick(id); document.getElementById("air").scrollIntoView(); };

  // GitHub delays scheduled runs, so a few hours old is normal; the usual gap is about 8h, so past that say so
  const ageH = data ? (Date.now() - Date.parse(data.generated_at)) / 36e5 : 0;
  const winds = data ? data.cities.map((c) => c.weather?.wind_speed_10m).filter((v) => v != null) : [];
  const wind = winds.length ? winds.reduce((a, b) => a + b, 0) / winds.length : undefined;
  const city = data && (data.cities.find((c) => c.id === cityId) ?? data.cities[0]);

  return (
    <>
      <a className="skip" href="#air">Skip the map</a>
      <nav className="top" aria-label="Site">
        <a className="brand" href="/"><img src="/hangin-logo.png" alt="" width="28" height="28" />Hangin'</a>
        {data && <p className="stamp">Last checked {fmtTime(data.generated_at)}, Manila time
          {ageH > 8 && <b>{Math.round(ageH)}h old, may be out of date</b>}</p>}
        <a href="/case-study.html">Case study</a>
        <a href="https://github.com/Zeref538/hangin" aria-label="Source on GitHub"><GitHubIcon /> <span>Source</span></a>
        <ThemeButton />
      </nav>

      <header className="hero">
        <Wind kmh={wind} />
        <h1><span><i>How's</i> <i>the</i> <i>air</i></span> <span><i>hangin'?</i></span></h1>
        <div>
          <p>
            <i lang="tl">Hangin</i> is Tagalog for wind. We watch the air over the Philippines and
            predict where it's heading over the next 24 hours, in words anyone can understand.
          </p>
          {data ? <Summary cities={data.cities} onPick={pickAndShow} />
            : err ? <p role="alert">Couldn't load the forecasts ({err.message}). <button className="inline" onClick={load}>Try again</button></p>
            : <p role="status">Checking the air…</p>}
        </div>
      </header>

      {!data && <section className="mapsection" aria-hidden="true"><div className="mapbox full" /></section>}
      {data && <main>
      {/* full-bleed live map */}
      <section className="mapsection" aria-label="Live air quality map">
        <CityMap cities={data.cities} grid={data.grid ?? []} activeId={city.id}
                 onPick={pick} follow={followMap} full
                 userLoc={typeof userLoc === "object" ? userLoc : null} />
        <div className="mapcontrols">
          <div className="citylist row">
            <button className="locbtn" onClick={locate}
                    disabled={userLoc === "asking"}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" strokeWidth="2" strokeLinecap="round"
                   aria-hidden="true">
                <circle cx="12" cy="12" r="3.5" />
                <path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" />
              </svg>
              {userLoc === "asking" ? "Locating…"
                : userLoc === "denied" ? "Location blocked"
                : userLoc ? `${userLoc.cityName} · ${userLoc.km} km from you`
                : "Use my location"}
            </button>
            {data.cities.filter((c) => c.featured).map((c) => {
              const meta = catMeta(c.now.category);
              return (
                <button key={c.id} className={c.id === city.id ? "active" : ""}
                        onClick={() => pick(c.id)}>
                  <span>{c.name}</span>
                  <span className="pill" style={{ background: meta.bg }}>
                    {c.now.aqi} · {meta.word}
                  </span>
                </button>
              );
            })}
            <CitySearch cities={data.cities} activeId={city.id} onPick={pick} />
          </div>
        </div>
      </section>

      <Air city={city} cities={data.cities} onPick={pick} />
        <Pollutants city={city} />
        <CityRanking cities={data.cities} activeId={city.id} onPick={pickAndShow} />
        <Trust data={data} />
        <Learned backtest={data.backtest} model={data.model} />
      </main>}

      <footer className="site">
        <div className="inner">
          <a className="maker" href="https://johnandrei.vercel.app">
            Made by John Andrei Martinez
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 12 12 4M5.5 4H12v6.5" /></svg>
          </a>
          <a className="study" href="/case-study.html">Read the case study</a>
          <p>
            Forecasts are estimates, not official government readings. Air and weather data
            from <a href="https://open-meteo.com/">Open-Meteo</a>. Health levels follow the US EPA air-quality index.
          </p>
        </div>
      </footer>
    </>
  );
}

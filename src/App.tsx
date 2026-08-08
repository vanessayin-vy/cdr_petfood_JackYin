// CDAR 2026 · Capstone · Team 01
// App.tsx—the forecast artefact, drawn in the browser.
//
// Prof. Sungjong Roh, PhD (talktoroh.com) · SMU · sroh@smu.edu.sg
// Academic Director, Master of Science in Business Artificial Intelligence (MB+AI)
//
// Team 01, notice what this file does NOT do. It does not fit anything, forecast
// anything, or compute a CAGR. Every number on screen was computed in R and read
// out of forecast_card.json. This file chooses which rows to show and where to
// put the ink.
//
// That separation is the reason your project ported in an afternoon rather than a
// week: CDAR2026_Shiny_Country_Dashboard.R already did nothing but read the
// artefact, so there was no arithmetic to carry across and nothing to get wrong.

import { useMemo, useState } from "react";
import card from "./model/forecast_card.json";

type Row = {
  country: string; subcategory: string; year: number;
  type: string; volume: number; lo95: number | null; hi95: number | null;
};
type Segment = {
  subcategory: string; segment: string; price_tier: string;
  cluster: string; cagr_12_25: number; vol_2025: number;
};

const SERIES = card.series as Row[];
const SEGMENTS = card.segments as Segment[];
const COUNTRIES = card.countries as string[];
const SUBCATS = card.subcats as string[];

// Which country and subcategory pairs actually carry data. Seven of the 72
// possible combinations do not, and they are absent from the source rather than
// dropped by the pipeline: Euromonitor reports no Economy tier for Singapore at
// all. An interface that offers a choice it cannot answer looks broken; one that
// says why looks careful.
const AVAILABLE = new Set(SERIES.map((r) => `${r.country}||${r.subcategory}`));

const fmtKg = (v: number) =>
  v >= 1e6 ? `${(v / 1e6).toFixed(1)}M kg` : `${(v / 1e3).toFixed(0)}k kg`;
const fmtPct = (v: number) => `${(v * 100).toFixed(2)}%`;

export default function App() {
  const [country, setCountry] = useState("APAC Total");
  const [subcat, setSubcat] = useState("Premium Dry Dog Food");

  const rows = useMemo(
    () =>
      SERIES.filter((r) => r.country === country && r.subcategory === subcat)
        .sort((a, b) => a.year - b.year),
    [country, subcat],
  );

  const seg = SEGMENTS.find((s) => s.subcategory === subcat);
  const available = AVAILABLE.has(`${country}||${subcat}`);

  return (
    <div className="page">
      <header className="masthead">
        <div>
          <p className="eyebrow">CDAR 2026 · Capstone · Team 01</p>
          <h1>APAC Pet Food · Volume to 2030</h1>
          <p className="sub">
            Historical 2012&ndash;2025 and forecast 2026&ndash;2030, by market and
            subcategory. {card.meta.conf_level * 100}% intervals,{" "}
            {card.meta.conf_method.replace("_", " ")}.
          </p>
        </div>
        <div className="prov">
          <span>{card.meta.team.replace(" | ", " \u00b7 ")}</span>
          <span>{SERIES.length.toLocaleString()} rows · exported {card.meta.exported_on.slice(0, 10)}</span>
        </div>
      </header>

      <section className="controls">
        <label className="field">
          <span>Market</span>
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>

        <label className="field">
          <span>Subcategory</span>
          <select value={subcat} onChange={(e) => setSubcat(e.target.value)}>
            {SUBCATS.map((s) => {
              const has = AVAILABLE.has(`${country}||${s}`);
              return (
                <option key={s} value={s} disabled={!has}>
                  {s}{has ? "" : "  (not reported)"}
                </option>
              );
            })}
          </select>
        </label>

        {seg && (
          <div className="segbox">
            <span className={`segtag tier-${seg.price_tier.toLowerCase().replace(/[^a-z]/g, "")}`}>
              {seg.price_tier}
            </span>
            <strong>{seg.segment}</strong>
            <span className="segnum">
              CAGR 2012&ndash;2025 {fmtPct(seg.cagr_12_25)} · 2025 volume {fmtKg(seg.vol_2025)}
            </span>
          </div>
        )}
      </section>

      {available ? (
        <Chart rows={rows} />
      ) : (
        <div className="empty">
          <h2>Euromonitor does not report this tier for this market</h2>
          <p>
            {country} has no {subcat} series in the source data. This is an
            absence upstream, not a gap in the pipeline&mdash;Singapore reports
            no Economy tier at all, which is itself a finding: a market where the
            economy tier is too small to report is one that has already made the
            move this forecast projects elsewhere.
          </p>
        </div>
      )}

      <footer className="foot">
        <span>
          Every figure read from <code>country_forecast_artefact.rds</code> via
          the exported card. Nothing is computed in this page.
        </span>
        <span>{card.meta.project.replace(": ", "\u2014")}</span>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ chart -- */

function Chart({ rows }: { rows: Row[] }) {
  if (!rows.length) return null;

  const W = 900, H = 380, P = { t: 24, r: 26, b: 44, l: 74 };
  const iw = W - P.l - P.r, ih = H - P.t - P.b;

  const years = rows.map((r) => r.year);
  const x0 = Math.min(...years), x1 = Math.max(...years);
  // The band, not just the line, sets the vertical extent. Scaling to the point
  // estimate alone would clip the interval and make the forecast look far more
  // certain than the model says it is.
  const lo = Math.min(...rows.map((r) => r.lo95 ?? r.volume));
  const hi = Math.max(...rows.map((r) => r.hi95 ?? r.volume));
  const pad = (hi - lo) * 0.12 || hi * 0.1;
  const y0 = Math.max(0, lo - pad), y1 = hi + pad;

  const X = (y: number) => P.l + ((y - x0) / (x1 - x0 || 1)) * iw;
  const Y = (v: number) => P.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih;

  const hist = rows.filter((r) => r.type === "Historical");
  const fc = rows.filter((r) => r.type !== "Historical");
  // Join the two lines at the last historical point so the series is continuous
  // rather than showing a phantom gap between 2025 and 2026.
  const fcLine = hist.length ? [hist[hist.length - 1], ...fc] : fc;

  const path = (rs: Row[]) => rs.map((r, i) => `${i ? "L" : "M"}${X(r.year)},${Y(r.volume)}`).join(" ");
  const band = fc.length
    ? [...fc.map((r) => `${X(r.year)},${Y(r.hi95 ?? r.volume)}`),
       ...fc.slice().reverse().map((r) => `${X(r.year)},${Y(r.lo95 ?? r.volume)}`)].join(" ")
    : "";

  const ticks = Array.from({ length: 5 }, (_, i) => y0 + ((y1 - y0) * i) / 4);
  const firstFc = fc.length ? fc[0].year : null;

  return (
    <section className="chartwrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img"
           aria-label="Volume in kilograms by year, historical then forecast with 95 percent intervals">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} className="grid" />
            <text x={P.l - 10} y={Y(t) + 4} className="ytick">{fmtKg(t)}</text>
          </g>
        ))}

        {years.filter((y) => y % 2 === 0).map((y) => (
          <text key={y} x={X(y)} y={H - 16} className="xtick">{y}</text>
        ))}

        {firstFc !== null && (
          <>
            <line x1={X(firstFc) - (iw / (x1 - x0)) / 2} x2={X(firstFc) - (iw / (x1 - x0)) / 2}
                  y1={P.t} y2={P.t + ih} className="divide" />
            <text x={X(firstFc) + 4} y={P.t + 14} className="divlabel">forecast</text>
          </>
        )}

        {band && <polygon points={band} className="band" />}
        <path d={path(hist)} className="line hist" />
        <path d={path(fcLine)} className="line fc" />

        {hist.map((r) => <circle key={`h${r.year}`} cx={X(r.year)} cy={Y(r.volume)} r="3" className="dot hist" />)}
        {fc.map((r) => <circle key={`f${r.year}`} cx={X(r.year)} cy={Y(r.volume)} r="3" className="dot fc" />)}
      </svg>

      <div className="legend">
        <span><i className="sw hist" /> Historical 2012&ndash;2025</span>
        <span><i className="sw fc" /> Forecast 2026&ndash;2030</span>
        <span><i className="sw band" /> 95% interval</span>
      </div>
    </section>
  );
}

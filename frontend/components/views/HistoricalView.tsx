"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { activityColor, fmtFullDate, fmtHM } from "../../lib/constants";
import type { ActivityCategory, MetricDefinition } from "../../lib/types";
import { EditorialChartTip, EmptyState, SectionHeader } from "../ui/Primitives";

export function HistoricalView({
  historical,
  correlations,
  categories,
  dateFormat,
}: {
  historical: any;
  correlations: any;
  categories: ActivityCategory[];
  dateFormat: string;
}) {
  const colorMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.name, c.color])),
    [categories],
  );

  const months = historical?.months || [];
  const stackedMonthly = useMemo(
    () =>
      months.map((m: any) => ({
        month: m.label,
        Coding: Number(((m.activities?.Coding || 0) / 60).toFixed(1)),
        Study: Number(((m.activities?.Study || 0) / 60).toFixed(1)),
        University: Number(((m.activities?.University || 0) / 60).toFixed(1)),
        Fitness: Number(((m.activities?.Fitness || 0) / 60).toFixed(1)),
        Sleep: Number(((m.activities?.Sleep || 0) / 60).toFixed(1)),
        Other: Number(((m.activities?.Other || 0) / 60).toFixed(1)),
      })),
    [months],
  );

  const weekdayData = useMemo(
    () =>
      (historical?.weekday_pattern || []).map((d: any) => ({
        day: d.day,
        Coding: d.Coding || 0,
        Study: d.Study || 0,
        University: d.University || 0,
        Fitness: d.Fitness || 0,
      })),
    [historical],
  );

  const half = historical?.first_half_vs_second_half;
  const dq = historical?.data_quality || {};
  const ix = historical?.indices || {};
  const defs: MetricDefinition[] = historical?.metric_definitions || [];

  const shortLabel = (m: string) =>
    ({
      Fitness: "Fit.",
      University: "Univ.",
      Feeling: "Feel.",
      Satisfaction: "Sat.",
      Coding: "Code",
    })[m] || m;

  const corrColor = (r: number | null) => {
    if (r == null) return "transparent";
    const abs = Math.min(1, Math.abs(r));
    if (r > 0) return `color-mix(in srgb, var(--coding) ${Math.round(abs * 52)}%, transparent)`;
    if (r < 0) return `color-mix(in srgb, var(--university) ${Math.round(abs * 52)}%, transparent)`;
    return "transparent";
  };

  return (
    <div>
      {/* Narrative Cover */}
      <section className="editorial-header">
        <div>
          <p className="eyebrow">Chapter 01 · The historical span</p>
          <h2>
            A structured look at <em>how habits shifted.</em>
          </h2>
          <p className="editorial-lead">
            Longitudinal analysis across {dq.tracked_days || 0} recorded days
            {historical?.range?.start
              ? ` from ${fmtFullDate(historical.range.start, dateFormat)} to ${fmtFullDate(historical.range.end, dateFormat)}`
              : ""}
            . Every Season 2 index formula and data-quality warning is documented verbatim below.
          </p>
        </div>
        <div className="editorial-meta">
          <div className="editorial-meta-row">
            <span>Span covered</span>
            <strong>{historical?.range?.span_days || 0} calendar days</strong>
          </div>
          <div className="editorial-meta-row">
            <span>Completeness</span>
            <strong>{dq.completeness_pct ?? 0}%</strong>
          </div>
          <div className="editorial-meta-row">
            <span>Continuity (DCI)</span>
            <strong>{dq.continuity_pct ?? 0}%</strong>
          </div>
          <div className="editorial-meta-row">
            <span>Missing dates</span>
            <strong>{(dq.missing_dates || []).length}</strong>
          </div>
        </div>
      </section>

      {/* Chapter 02 — Month by Month */}
      <section className="section-band" style={{ marginTop: 30 }}>
        <SectionHeader
          chapter="Chapter 02 · Trajectory"
          title="How your time changed, month by month"
          description="Stacked hours across all six core categories alongside monthly coding & study consistency."
        />
        {stackedMonthly.length ? (
          <>
            <div className="panel" style={{ marginBottom: 22 }}>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={stackedMonthly} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
                  <YAxis tickFormatter={(v) => `${v}h`} tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<EditorialChartTip unit="hours" colorMap={colorMap} />} />
                  {["Coding", "Study", "University", "Fitness", "Sleep", "Other"].map((k) => (
                    <Bar key={k} dataKey={k} stackId="m" fill={activityColor(k, colorMap)} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="table-scroll">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="num">Days</th>
                    <th className="num">Total</th>
                    <th className="num">Coding / day</th>
                    <th className="num">Study / day</th>
                    <th className="num">University / day</th>
                    <th className="num">Coding % days</th>
                    <th className="num">Satisfaction</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m: any) => (
                    <tr key={m.month}>
                      <td>
                        <strong>{m.label}</strong>
                      </td>
                      <td className="num">{m.days}</td>
                      <td className="num">{m.tracked_hours.toFixed(1)}h</td>
                      <td className="num">{fmtHM(m.activities_daily_avg?.Coding || 0)}</td>
                      <td className="num">{fmtHM(m.activities_daily_avg?.Study || 0)}</td>
                      <td className="num">{fmtHM(m.activities_daily_avg?.University || 0)}</td>
                      <td className="num">{m.coding_consistency}%</td>
                      <td className="num">{m.satisfaction_avg != null ? `${m.satisfaction_avg}/5` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <EmptyState text="No monthly records available." />
        )}
      </section>

      {/* Chapter 03 — First Half vs Second Half */}
      {half && (
        <section className="section-band">
          <SectionHeader
            chapter="Chapter 03 · Structural shift"
            title="First half versus second half"
            description={`Comparing ${fmtFullDate(half.first_half.start, dateFormat)}–${fmtFullDate(half.first_half.end, dateFormat)} (${half.first_half.days}d) against ${fmtFullDate(half.second_half.start, dateFormat)}–${fmtFullDate(half.second_half.end, dateFormat)} (${half.second_half.days}d).`}
          />
          <div className="table-scroll">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th className="num">First half / day</th>
                  <th className="num">Second half / day</th>
                  <th className="num">Net change</th>
                  <th className="num">% Shift</th>
                </tr>
              </thead>
              <tbody>
                {half.activities.map((a: any) => (
                  <tr key={a.activity}>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <i className="dot" style={{ background: a.color || activityColor(a.activity, colorMap) }} />
                        <strong>{a.activity}</strong>
                      </span>
                    </td>
                    <td className="num">{fmtHM(a.first_half_avg)}</td>
                    <td className="num">{fmtHM(a.second_half_avg)}</td>
                    <td className="num" style={{ color: a.diff_minutes >= 0 ? "var(--success)" : "var(--danger)" }}>
                      {a.diff_minutes >= 0 ? "+" : "−"}
                      {fmtHM(Math.abs(a.diff_minutes))}
                    </td>
                    <td className="num" style={{ color: (a.delta_pct || 0) >= 0 ? "var(--success)" : "var(--danger)" }}>
                      {a.delta_pct != null ? `${a.delta_pct >= 0 ? "+" : ""}${a.delta_pct}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Chapter 04 — Weekday Rhythm */}
      <section className="section-band">
        <SectionHeader
          chapter="Chapter 04 · Weekly rhythm"
          title="Average allocation by day of week"
          description="Focused categories stacked by weekday (mean minutes per day)."
        />
        <div className="panel">
          {weekdayData.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={weekdayData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
                <YAxis tickFormatter={(v) => `${Math.round(v / 60)}h`} tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} />
                <Tooltip content={<EditorialChartTip unit="min" colorMap={colorMap} />} />
                {["Coding", "Study", "University", "Fitness"].map((k) => (
                  <Bar key={k} dataKey={k} stackId="wd" fill={activityColor(k, colorMap)} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState text="No weekday pattern available." />
          )}
        </div>
      </section>

      {/* Chapter 05 — Preserved Season 2 Indices */}
      <section className="section-band">
        <SectionHeader
          chapter="Chapter 05 · Season 2 methodology"
          title="Preserved analytical indices"
          description="Exact formulas retained from My Data, My Story — Season 2, with full inputs, interpretation, and limitations."
        />
        <div className="indices-grid">
          {defs.map((def) => (
            <div key={def.code} className="index-cell">
              <div className="index-cell-head">
                <span className="index-code">{def.code}</span>
                <span className="index-unit">{def.unit}</span>
              </div>
              <div className="index-val">
                {ix[def.code] != null ? ix[def.code] : "—"}
              </div>
              <div className="index-name">{def.name}</div>
              <p className="index-formula">{def.formula}</p>
              <p className="index-desc">{def.interpretation}</p>
              <p className="index-desc" style={{ marginTop: 6, color: "var(--muted-dim)", fontSize: 10.5 }}>
                Limitation: {def.limitation}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Chapter 06 — Correlation Matrix */}
      {correlations?.matrix?.length > 0 && (
        <section className="section-band">
          <SectionHeader
            chapter="Chapter 06 · Associations"
            title="Pearson correlation matrix"
            description={`${correlations.note} Sample size: n = ${correlations.sample_size} logged days.`}
          />
          <div className="table-scroll" style={{ border: "none" }}>
            <table className="corr-table">
              <thead>
                <tr>
                  <th style={{ textAlign: "left", paddingLeft: 10 }}>Metric</th>
                  {correlations.metrics.map((m: string) => (
                    <th key={m} title={m}>
                      {shortLabel(m)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {correlations.matrix.map((row: any) => (
                  <tr key={row.metric}>
                    <td className="row-label">{row.metric}</td>
                    {correlations.metrics.map((m: string) => {
                      const val = row[m];
                      return (
                        <td
                          key={m}
                          style={{
                            background: row.metric === m ? "var(--surface)" : corrColor(val),
                            color: val != null && Math.abs(val) >= 0.4 ? "var(--text)" : "var(--muted)",
                          }}
                          title={`${row.metric} vs ${m}: r = ${val ?? "—"}`}
                        >
                          {val != null ? val.toFixed(2) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Chapter 07 — Data Quality Audit */}
      <section className="section-band">
        <SectionHeader
          chapter="Chapter 07 · Integrity audit"
          title="Data quality, missing dates & outliers"
          description="Historical source values are never silently altered. Anomalies and z-score spikes (|z| > 3) are surfaced with original notes."
        />
        <div className="split-even">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Flagged anomalies ({(dq.anomalies || []).length})</h4>
                <p>Missing dates: {(dq.missing_dates || []).length ? dq.missing_dates.join(", ") : "None"}</p>
              </div>
            </div>
            {(dq.anomalies || []).length ? (
              <div className="warning-list">
                {dq.anomalies.map((a: any, i: number) => (
                  <div key={i} className={`warning-row${a.severity === "info" ? " info" : ""}`}>
                    <strong className="mono" style={{ fontSize: 11, marginRight: 8 }}>
                      {a.date}
                    </strong>
                    {a.message}
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: "var(--muted)", fontSize: 12.5 }}>No structural anomalies detected in this range.</p>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Statistical outliers ({(dq.outliers || []).length})</h4>
                <p>Observations exceeding 3 standard deviations from the mean.</p>
              </div>
            </div>
            {(dq.outliers || []).length ? (
              <div className="table-scroll">
                <table className="editorial-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Activity</th>
                      <th className="num">Value</th>
                      <th className="num">z</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dq.outliers.map((o: any, i: number) => (
                      <tr key={i}>
                        <td className="mono" style={{ fontSize: 11 }}>{o.date}</td>
                        <td>{o.activity}</td>
                        <td className="num">{fmtHM(o.minutes)}</td>
                        <td className="num">{o.z_score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ color: "var(--muted)", fontSize: 12.5 }}>No |z| &gt; 3 outliers detected.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

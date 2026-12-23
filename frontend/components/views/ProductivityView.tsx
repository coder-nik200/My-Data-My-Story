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
import { activityColor, fmtHM } from "../../lib/constants";
import type { ActivityCategory, GoalRow, SectionKey } from "../../lib/types";
import { EditorialChartTip, EmptyState, SectionHeader } from "../ui/Primitives";

export function ProductivityView({
  data,
  goals,
  categories,
  onNavigate,
}: {
  data: any;
  goals: GoalRow[];
  categories: ActivityCategory[];
  onNavigate: (k: SectionKey) => void;
}) {
  const colorMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.name, c.color])),
    [categories],
  );

  const composite = data?.composite;
  const sub = data?.subjective || {};

  const feelingData = useMemo(() => {
    const counts = sub.feeling_counts || {};
    return ["Excellent", "Good", "Neutral", "Low", "Stressed"].map((label) => ({
      name: label,
      days: counts[label] || 0,
    }));
  }, [sub]);

  const wdWeRows = useMemo(() => {
    const wd = data?.weekday_vs_weekend?.weekday;
    const we = data?.weekday_vs_weekend?.weekend;
    if (!wd || !we) return [];
    return [
      { metric: "Coding", Weekdays: wd.coding_avg || 0, Weekends: we.coding_avg || 0 },
      { metric: "Study", Weekdays: wd.study_avg || 0, Weekends: we.study_avg || 0 },
      { metric: "Fitness", Weekdays: wd.fitness_avg || 0, Weekends: we.fitness_avg || 0 },
    ];
  }, [data]);

  return (
    <div>
      <section className="editorial-header">
        <div>
          <p className="eyebrow">Transparent scoring model</p>
          <h2>
            Consistency over <em>raw volume.</em>
          </h2>
          <p className="editorial-lead">
            {composite?.methodology ||
              "Time spent, habit consistency, goal completion, and subjective well-being are measured separately. More tracked hours do not automatically mean better productivity."}
          </p>
        </div>
        <div className="editorial-meta">
          <div className="editorial-meta-row">
            <span>Composite score</span>
            <strong>{composite?.score != null ? `${composite.score} / 100` : "—"}</strong>
          </div>
          <div className="editorial-meta-row">
            <span>Mean satisfaction</span>
            <strong>
              {sub.satisfaction_avg != null ? `${sub.satisfaction_avg} / ${sub.satisfaction_scale}` : "—"}
            </strong>
          </div>
          <div className="editorial-meta-row">
            <span>Mean feeling</span>
            <strong>{sub.feeling_avg != null ? `${sub.feeling_avg} / ${sub.feeling_scale}` : "—"}</strong>
          </div>
          <div className="editorial-meta-row">
            <span>Mean energy</span>
            <strong>{sub.energy_avg != null ? `${sub.energy_avg} / ${sub.energy_scale}` : "—"}</strong>
          </div>
        </div>
      </section>

      <section className="hero-strip">
        <div className="hero-cell dominant">
          <span className="hero-cell-label">Composite index</span>
          <div className="hero-value">
            {composite?.score ?? "—"}
            <small>/ 100</small>
          </div>
          <p className="hero-sub">Weighted across consistency, continuity, satisfaction & goals</p>
        </div>
        <div className="hero-cell">
          <span className="hero-cell-label">
            <i className="dot" style={{ background: activityColor("Coding", colorMap) }} />
            Coding consistency
          </span>
          <div className="hero-value">
            {data?.coding_consistency ?? 0}
            <small>%</small>
          </div>
          <p className="hero-sub">
            {data?.coding_streak?.current_at_last_record || 0}d current · {data?.coding_streak?.longest || 0}d longest
          </p>
        </div>
        <div className="hero-cell">
          <span className="hero-cell-label">
            <i className="dot" style={{ background: activityColor("Study", colorMap) }} />
            Study consistency
          </span>
          <div className="hero-value">
            {data?.study_consistency ?? 0}
            <small>%</small>
          </div>
          <p className="hero-sub">
            {data?.study_streak?.current_at_last_record || 0}d current · {data?.study_streak?.longest || 0}d longest
          </p>
        </div>
        <div className="hero-cell">
          <span className="hero-cell-label">
            <i className="dot" style={{ background: activityColor("Fitness", colorMap) }} />
            Fitness consistency
          </span>
          <div className="hero-value">
            {data?.fitness_consistency ?? 0}
            <small>%</small>
          </div>
          <p className="hero-sub">
            {data?.fitness_streak?.longest || 0}d longest streak
          </p>
        </div>
      </section>

      {/* Transparent Score Decomposition */}
      <section className="section-band">
        <SectionHeader
          chapter="Model breakdown"
          title="How the composite is calculated"
          description="Raw hours are intentionally excluded from scoring so high-hour crunch days are not rewarded automatically."
        />
        <div className="table-scroll">
          <table className="editorial-table">
            <thead>
              <tr>
                <th>Dimension</th>
                <th className="num">Weight</th>
                <th className="num">Score</th>
                <th style={{ width: "28%" }}>Visual</th>
                <th>Calculation basis</th>
              </tr>
            </thead>
            <tbody>
              {(composite?.components || []).map((c: any) => (
                <tr key={c.name}>
                  <td>
                    <strong>{c.name}</strong>
                  </td>
                  <td className="num">{Math.round(c.normalized_weight * 100)}%</td>
                  <td className="num">{c.score}%</td>
                  <td>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, c.score)}%`,
                          background: "var(--coding)",
                        }}
                      />
                    </div>
                  </td>
                  <td style={{ color: "var(--muted)" }}>{c.basis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Weekday vs Weekend + Subjective Feeling Distribution */}
      <section className="section-band">
        <div className="split-even">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Focus split: weekdays vs. weekends</h4>
                <p>Daily mean duration across core focus categories.</p>
              </div>
            </div>
            {wdWeRows.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={wdWeRows} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="metric" tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
                  <YAxis tickFormatter={(v) => `${Math.round(v / 60)}h`} tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<EditorialChartTip unit="min" colorMap={colorMap} />} />
                  <Bar dataKey="Weekdays" fill={activityColor("Coding", colorMap)} radius={[1, 1, 0, 0]} />
                  <Bar dataKey="Weekends" fill={activityColor("Study", colorMap)} radius={[1, 1, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="Not enough data for weekday comparison." />
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Subjective feeling distribution</h4>
                <p>Self-reported daily mood across {sub.feeling_n || 0} ratings.</p>
              </div>
            </div>
            {sub.feeling_n > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={feelingData} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
                  <YAxis tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<EditorialChartTip unit="raw" colorMap={colorMap} />} />
                  <Bar dataKey="days" name="Days" fill={activityColor("Fitness", colorMap)} radius={[1, 1, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="No mood ratings recorded in this window." />
            )}
          </div>
        </div>
      </section>

      {/* Streaks + Goal Achievement */}
      <section className="section-band">
        <div className="split-even">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Activity streaks</h4>
                <p>Consecutive logged days with duration above zero.</p>
              </div>
            </div>
            <div className="table-scroll">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Activity</th>
                    <th className="num">Current</th>
                    <th className="num">Longest</th>
                    <th className="num">Best span</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Coding", data?.coding_streak],
                    ["Study", data?.study_streak],
                    ["Fitness", data?.fitness_streak],
                  ].map(([label, st]: any) => (
                    <tr key={label}>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                          <i className="dot" style={{ background: activityColor(label, colorMap) }} />
                          {label}
                        </span>
                      </td>
                      <td className="num">{st?.current_at_last_record || 0}d</td>
                      <td className="num">
                        <strong>{st?.longest || 0}d</strong>
                      </td>
                      <td className="num" style={{ color: "var(--muted)", fontSize: 11 }}>
                        {st?.longest_start ? `${st.longest_start} → ${st.longest_end}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Goal attainment</h4>
                <p>Actual vs. target by period cadence.</p>
              </div>
              <button type="button" className="btn-ghost" onClick={() => onNavigate("goals")}>
                Edit goals
              </button>
            </div>
            {goals.length ? (
              <div>
                {goals.map((g) => (
                  <div key={g.id} className="goal-item">
                    <div className="goal-item-top">
                      <div>
                        <strong>{g.name}</strong>
                        <small>
                          {g.period} · {fmtHM(g.actual_minutes)} / {fmtHM(g.target_minutes)} · {g.period_note}
                        </small>
                      </div>
                      <span className="goal-pct" style={{ color: g.completion >= 100 ? "var(--success)" : "var(--text)" }}>
                        {g.completion}%
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{ width: `${Math.min(100, g.completion)}%`, background: activityColor(g.category, colorMap) }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="No active goals defined." />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

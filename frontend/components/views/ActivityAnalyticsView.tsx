"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { activityColor, fmtFullDate, fmtHM, fmtShortDate } from "../../lib/constants";
import type { ActivityCategory, DailyLog } from "../../lib/types";
import {
  EditorialChartTip,
  EditorialHeatmap,
  EmptyState,
} from "../ui/Primitives";

export function ActivityAnalyticsView({
  activity,
  onSelectActivity,
  data,
  logs,
  categories,
  dateFormat,
  onEditLog,
  onNewLogForDate,
}: {
  activity: string;
  onSelectActivity: (name: string) => void;
  data: any;
  logs: DailyLog[];
  categories: ActivityCategory[];
  dateFormat: string;
  onEditLog: (log: DailyLog) => void;
  onNewLogForDate: (isoDate: string) => void;
}) {
  const colorMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.name, c.color])),
    [categories],
  );
  const accent = data?.color || activityColor(activity, colorMap);

  const dailyChart = useMemo(
    () =>
      (data?.records || []).map((r: any) => ({
        date: fmtShortDate(r.date),
        fullDate: r.date,
        [activity]: r.minutes,
        "7d average": r.rolling_7d,
      })),
    [data, activity],
  );

  const handleDateClick = (iso: string) => {
    const found = logs.find((l) => l.date.slice(0, 10) === iso);
    if (found) onEditLog(found);
    else onNewLogForDate(iso);
  };

  const tabNames = categories.map((c) => c.name);

  return (
    <div>
      {/* Switcher */}
      <div className="activity-tabs" role="tablist" aria-label="Choose activity">
        {tabNames.map((name) => {
          const c = activityColor(name, colorMap);
          return (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={activity === name}
              className={`activity-tab${activity === name ? " active" : ""}`}
              style={{ ["--tab-color" as any]: c }}
              onClick={() => onSelectActivity(name)}
            >
              <i className="dot" style={{ background: c }} />
              {name}
            </button>
          );
        })}
      </div>

      {/* Editorial Activity Header */}
      <section className="editorial-header">
        <div>
          <p className="eyebrow" style={{ color: accent }}>
            Activity deep dive
          </p>
          <h2>{activity}</h2>
          <p className="editorial-lead">
            {data?.description || `Detailed duration, rhythm, and consistency analysis for ${activity}.`}
          </p>
        </div>
        <div className="editorial-meta">
          <div className="editorial-meta-row">
            <span>Share of tracked time</span>
            <strong>{data?.pct_of_tracked || 0}%</strong>
          </div>
          <div className="editorial-meta-row">
            <span>Active / inactive days</span>
            <strong>
              {data?.active_days || 0} / {data?.inactive_days || 0}
            </strong>
          </div>
          <div className="editorial-meta-row">
            <span>Current / longest streak</span>
            <strong>
              {data?.streak?.current_at_last_record || 0}d / {data?.streak?.longest || 0}d
            </strong>
          </div>
          {data?.delta_pct != null && (
            <div className="editorial-meta-row">
              <span>vs. previous period</span>
              <strong style={{ color: data.delta_pct >= 0 ? "var(--success)" : "var(--danger)" }}>
                {data.delta_pct >= 0 ? "+" : ""}
                {data.delta_pct}%
              </strong>
            </div>
          )}
        </div>
      </section>

      {/* Hero Stats */}
      <section className="hero-strip">
        <div className="hero-cell dominant">
          <span className="hero-cell-label">
            <i className="dot" style={{ background: accent }} />
            Total {activity}
          </span>
          <div className="hero-value">
            {((data?.total_minutes || 0) / 60).toFixed(1)}
            <small>hrs</small>
          </div>
          <p className="hero-sub">
            <strong>{fmtHM(data?.total_minutes || 0)}</strong> across {data?.tracked_days || 0} logged days
          </p>
        </div>
        <div className="hero-cell">
          <span className="hero-cell-label">Daily average</span>
          <div className="hero-value">
            {fmtHM(data?.average_minutes || 0)}
          </div>
          <p className="hero-sub">
            Active-day mean: <strong>{fmtHM(data?.active_day_average || 0)}</strong>
          </p>
        </div>
        <div className="hero-cell">
          <span className="hero-cell-label">Consistency</span>
          <div className="hero-value">
            {data?.consistency_pct || 0}
            <small>%</small>
          </div>
          <p className="hero-sub">
            Median: <strong>{fmtHM(data?.median_minutes || 0)}</strong> · σ {fmtHM(data?.std_minutes || 0)}
          </p>
        </div>
        <div className="hero-cell">
          <span className="hero-cell-label">Peak day</span>
          <div className="hero-value">{fmtHM(data?.maximum_minutes || 0)}</div>
          <p className="hero-sub">
            {data?.best_day ? fmtFullDate(data.best_day.date, dateFormat) : "—"}
          </p>
        </div>
      </section>

      {/* Additional Distribution Stat Line */}
      <section className="stat-strip">
        <div className="stat-strip-cell">
          <span>Weekly average</span>
          <strong>{fmtHM(data?.weekly_average_minutes || 0)}</strong>
          <small>Projected per 7 logged days</small>
        </div>
        <div className="stat-strip-cell">
          <span>Monthly average</span>
          <strong>{fmtHM(data?.monthly_average_minutes || 0)}</strong>
          <small>Across active calendar months</small>
        </div>
        <div className="stat-strip-cell">
          <span>25th / 90th percentile</span>
          <strong>
            {fmtHM(data?.p25_minutes || 0)} / {fmtHM(data?.p90_minutes || 0)}
          </strong>
          <small>Spread across all logged days</small>
        </div>
        <div className="stat-strip-cell">
          <span>Weekday vs. weekend</span>
          <strong>
            {fmtHM(data?.weekday_vs_weekend?.weekday_avg || 0)} vs {fmtHM(data?.weekday_vs_weekend?.weekend_avg || 0)}
          </strong>
          <small>
            n={data?.weekday_vs_weekend?.weekday_days || 0} wd · {data?.weekday_vs_weekend?.weekend_days || 0} we
          </small>
        </div>
      </section>

      {/* Daily Trend with 7d Rolling Average */}
      <section className="section-band">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h4>{activity} daily trend & 7-day moving average</h4>
              <p>Click any point on the chart to inspect or edit that day.</p>
            </div>
          </div>
          {dailyChart.length ? (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart
                data={dailyChart}
                margin={{ top: 8, right: 10, left: -14, bottom: 0 }}
                onClick={(st: any) => {
                  const iso = st?.activePayload?.[0]?.payload?.fullDate;
                  if (iso) handleDateClick(iso);
                }}
              >
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={false}
                  minTickGap={26}
                />
                <YAxis
                  tickFormatter={(v) => `${Math.round(v / 60)}h`}
                  tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<EditorialChartTip unit="min" colorMap={colorMap} />} />
                <Area
                  type="monotone"
                  dataKey={activity}
                  stroke={accent}
                  fill={accent}
                  fillOpacity={0.14}
                  strokeWidth={1.6}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="7d average"
                  stroke="var(--text)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState text={`No ${activity} data recorded yet.`} />
          )}
        </div>
      </section>

      {/* Monthly + Weekly + Weekday */}
      <section className="section-band">
        <div className="split-even">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Monthly totals</h4>
                <p>Total hours logged per calendar month.</p>
              </div>
            </div>
            {(data?.monthly || []).length ? (
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={data.monthly} margin={{ top: 4, right: 6, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
                  <YAxis tickFormatter={(v) => `${v}h`} tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<EditorialChartTip unit="hours" colorMap={colorMap} />} />
                  <Bar dataKey="hours" name={activity} fill={accent} radius={[1, 1, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="Not enough monthly data." />
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>By day of week</h4>
                <p>Average daily duration for each weekday.</p>
              </div>
            </div>
            {(data?.by_weekday || []).length ? (
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={data.by_weekday} margin={{ top: 4, right: 6, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
                  <YAxis tickFormatter={(v) => `${Math.round(v / 60)}h`} tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<EditorialChartTip unit="min" colorMap={colorMap} />} />
                  <Bar dataKey="avg_minutes" name={`${activity} avg`} fill={accent} fillOpacity={0.85} radius={[1, 1, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="Not enough weekday data." />
            )}
          </div>
        </div>
      </section>

      {/* Activity Calendar Heatmap */}
      <section className="section-band">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h4>{activity} consistency heatmap</h4>
              <p>
                {data?.best_day?.notes
                  ? `Best day (${fmtFullDate(data.best_day.date, dateFormat)}): “${data.best_day.notes}”`
                  : "Intensity across recorded dates. Click any cell to open its entry."}
              </p>
            </div>
          </div>
          <EditorialHeatmap logs={logs} activity={activity} color={accent} onSelectDate={handleDateClick} />
        </div>
      </section>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  activityColor,
  fmtFullDate,
  fmtHM,
  fmtShortDate,
  fmtWeekday,
} from "../../lib/constants";
import type {
  ActivityCategory,
  DailyLog,
  DashboardSummary,
  DateRange,
  DistributionItem,
  GoalRow,
  InsightItem,
  SectionKey,
} from "../../lib/types";
import {
  EditorialChartTip,
  EditorialHeatmap,
  EmptyState,
  SectionHeader,
} from "../ui/Primitives";

export function OverviewView({
  logs,
  summary,
  distribution,
  trends,
  insights,
  goals,
  historical,
  categories,
  period,
  range,
  dateFormat,
  onSelectPeriod,
  onEditLog,
  onNewLogForDate,
  onNavigate,
  onOpenActivity,
}: {
  logs: DailyLog[];
  summary: DashboardSummary;
  distribution: DistributionItem[];
  trends: any[];
  insights: InsightItem[];
  goals: GoalRow[];
  historical: any;
  categories: ActivityCategory[];
  period: string;
  range: DateRange;
  dateFormat: string;
  onSelectPeriod: (p: string) => void;
  onEditLog: (log: DailyLog) => void;
  onNewLogForDate: (isoDate: string) => void;
  onNavigate: (section: SectionKey) => void;
  onOpenActivity: (activity: string) => void;
}) {
  const [hoverActivity, setHoverActivity] = useState<string | null>(null);
  const [activeSeries, setActiveSeries] = useState<string[]>(["Coding", "Study", "University"]);
  const [heatActivity, setHeatActivity] = useState<string>("");

  const colorMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.name, c.color])),
    [categories],
  );

  const totalHours = summary.total_tracked_hours || 0;
  const codingHours = summary.total_hours?.Coding || 0;
  const studyHours = summary.total_hours?.Study || 0;
  const dailyAvgMin = summary.daily_avg_total_minutes || 0;

  const totalDistMinutes = distribution.reduce((a, d) => a + d.value, 0) || 1;

  const timelineData = useMemo(
    () =>
      trends.map((t) => ({
        ...t,
        fullDate: t.date,
        label: fmtShortDate(t.date),
      })),
    [trends],
  );

  const weekdayVsWeekendData = useMemo(() => {
    const wd = historical?.weekday_vs_weekend?.weekday;
    const we = historical?.weekday_vs_weekend?.weekend;
    if (!wd || !we) return [];
    return ["Coding", "Study", "University", "Fitness", "Sleep"].map((k) => ({
      name: k,
      Weekdays: Math.round(wd.activities_avg?.[k] || 0),
      Weekends: Math.round(we.activities_avg?.[k] || 0),
    }));
  }, [historical]);

  const monthCompareData = useMemo(
    () =>
      (historical?.months || []).map((m: any) => ({
        month: m.label,
        Coding: Number(((m.activities?.Coding || 0) / 60).toFixed(1)),
        Study: Number(((m.activities?.Study || 0) / 60).toFixed(1)),
        University: Number(((m.activities?.University || 0) / 60).toFixed(1)),
        Fitness: Number(((m.activities?.Fitness || 0) / 60).toFixed(1)),
      })),
    [historical],
  );

  const toggleSeries = (name: string) => {
    setActiveSeries((prev) =>
      prev.includes(name)
        ? prev.length > 1
          ? prev.filter((x) => x !== name)
          : prev
        : [...prev, name],
    );
  };

  const leadObservation =
    insights.find((i) => i.id === "wd-we-coding")?.headline ||
    insights.find((i) => i.id === "top-activity")?.headline ||
    "Add daily records or import a workbook to uncover patterns.";

  const recentLogs = useMemo(() => [...logs].reverse().slice(0, 6), [logs]);

  const handleHeatmapClick = (isoDate: string) => {
    const found = logs.find((l) => l.date.slice(0, 10) === isoDate);
    if (found) onEditLog(found);
    else onNewLogForDate(isoDate);
  };

  const goalCompletedCount = goals.filter((g) => g.completion >= 100).length;

  return (
    <div>
      {/* Period Selector */}
      <div className="period-bar">
        <div className="period-tabs" role="tablist" aria-label="Analytical period">
          {["Last 7 days", "Last 30 days", "Last 90 days", "Last 6 months", "All time"].map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              className={`period-tab${period === p ? " active" : ""}`}
              onClick={() => onSelectPeriod(p)}
            >
              {p}
            </button>
          ))}
        </div>
        <span className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>
          {range.start || summary.start_date
            ? `${fmtFullDate(range.start || summary.start_date || "", dateFormat)} — ${fmtFullDate(range.end || summary.end_date || "", dateFormat)}`
            : "No records"}
        </span>
      </div>

      {/* Editorial Introduction */}
      <section className="editorial-header">
        <div>
          <p className="eyebrow">Personal observatory · {period}</p>
          <h2>
            Your time, <em>in perspective.</em>
          </h2>
          <p className="editorial-lead">
            {summary.tracked_days
              ? `${leadObservation}. Based on ${summary.tracked_days} recorded days with ${summary.continuity_pct ?? 0}% calendar continuity.`
              : "No records exist in this date window yet. Add a daily log or import your Excel workbook to begin."}
          </p>
        </div>
        <div className="editorial-meta">
          <div className="editorial-meta-row">
            <span>Recorded days</span>
            <strong>
              {summary.tracked_days || 0} / {summary.span_days || 0}
            </strong>
          </div>
          <div className="editorial-meta-row">
            <span>Continuity (DCI)</span>
            <strong>{summary.continuity_pct ?? 0}%</strong>
          </div>
          <div className="editorial-meta-row">
            <span>Active coding streak</span>
            <strong>{summary.coding_streak?.current_at_last_record || 0} days</strong>
          </div>
          <div className="editorial-meta-row">
            <span>Missing dates</span>
            <strong>{summary.missing_days || 0}</strong>
          </div>
        </div>
      </section>

      {/* Asymmetrical Hero Statistics */}
      <section className="hero-strip" aria-label="Primary metrics">
        <div className="hero-cell dominant">
          <span className="hero-cell-label">Total tracked time</span>
          <div className="hero-value">
            {totalHours.toLocaleString(undefined, { maximumFractionDigits: 1 })}
            <small>hrs</small>
          </div>
          <p className="hero-sub">
            Across <strong>{summary.tracked_days || 0}</strong> logged days ({summary.missing_days || 0} gaps excluded from averages)
          </p>
        </div>

        <div className="hero-cell">
          <span className="hero-cell-label">Daily average</span>
          <div className="hero-value">
            {(dailyAvgMin / 60).toFixed(1)}
            <small>hrs</small>
          </div>
          <p className="hero-sub">
            <strong>{fmtHM(dailyAvgMin)}</strong> captured per day
          </p>
        </div>

        <div className="hero-cell">
          <span className="hero-cell-label">
            <i className="dot" style={{ background: activityColor("Coding", colorMap) }} />
            Coding
          </span>
          <div className="hero-value">
            {codingHours.toFixed(1)}
            <small>hrs</small>
          </div>
          <p className="hero-sub">
            <strong>{summary.coding_streak?.current_at_last_record || 0}d</strong> streak · best {summary.coding_streak?.longest || 0}d
          </p>
        </div>

        <div className="hero-cell">
          <span className="hero-cell-label">
            <i className="dot" style={{ background: activityColor("Study", colorMap) }} />
            Studying
          </span>
          <div className="hero-value">
            {studyHours.toFixed(1)}
            <small>hrs</small>
          </div>
          <p className="hero-sub">
            <strong>{summary.study_streak?.current_at_last_record || 0}d</strong> streak · best {summary.study_streak?.longest || 0}d
          </p>
        </div>
      </section>

      {/* Proportional Activity Composition */}
      {distribution.length > 0 && (
        <section className="composition-band" aria-label="Activity composition">
          <SectionHeader
            chapter="Distribution"
            title="Where every hour went"
            description="Hover or click any activity to isolate its share and open its detailed analytics."
            right={
              <span className="mono" style={{ fontSize: 12, color: "var(--text-soft)" }}>
                {hoverActivity
                  ? `${hoverActivity} · ${fmtHM(distribution.find((d) => d.name === hoverActivity)?.value || 0)}`
                  : fmtHM(totalDistMinutes)}
              </span>
            }
          />
          <div className="comp-bar" onMouseLeave={() => setHoverActivity(null)}>
            {distribution.map((item) => {
              const isDim = hoverActivity !== null && hoverActivity !== item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  className={`comp-segment${isDim ? " dimmed" : ""}`}
                  style={{
                    width: `${(item.value / totalDistMinutes) * 100}%`,
                    background: activityColor(item.name, colorMap),
                  }}
                  aria-label={`${item.name}: ${fmtHM(item.value)} (${item.pct}%)`}
                  title={`${item.name}: ${fmtHM(item.value)} (${item.pct}%)`}
                  onMouseEnter={() => setHoverActivity(item.name)}
                  onClick={() => onOpenActivity(item.name)}
                />
              );
            })}
          </div>
          <div className="comp-legend" onMouseLeave={() => setHoverActivity(null)}>
            {distribution.map((item) => {
              const c = activityColor(item.name, colorMap);
              const isDim = hoverActivity !== null && hoverActivity !== item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  className={`comp-item${hoverActivity === item.name ? " active" : ""}${isDim ? " dimmed" : ""}`}
                  style={{ ["--item-color" as any]: c }}
                  onMouseEnter={() => setHoverActivity(item.name)}
                  onClick={() => onOpenActivity(item.name)}
                >
                  <div className="comp-item-top">
                    <i className="dot" style={{ background: c }} />
                    <span>{item.name}</span>
                  </div>
                  <strong className="comp-item-val">{item.hours.toFixed(1)}h</strong>
                  <span className="comp-item-sub">
                    {item.pct}% · {fmtHM(summary.daily_avg_minutes?.[item.name] || 0)}/day
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Timeline + Consistency Heatmap */}
      <section className="section-band">
        <div className="split-grid">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Daily activity timeline</h4>
                <p>Toggle series to compare daily trajectories. Click a data point to edit that day.</p>
              </div>
              <div className="series-toggles">
                {["Coding", "Study", "University", "Fitness", "Sleep"].map((name) => {
                  const active = activeSeries.includes(name);
                  const c = activityColor(name, colorMap);
                  return (
                    <button
                      key={name}
                      type="button"
                      className={`series-chip${active ? " active" : ""}`}
                      onClick={() => toggleSeries(name)}
                    >
                      <i className="dot" style={{ background: active ? c : "var(--muted-dim)" }} />
                      {name}
                    </button>
                  );
                })}
              </div>
            </div>
            {timelineData.length ? (
              <ResponsiveContainer width="100%" height={290}>
                <AreaChart
                  data={timelineData}
                  margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                  onClick={(state: any) => {
                    const iso = state?.activePayload?.[0]?.payload?.fullDate;
                    if (iso) handleHeatmapClick(iso);
                  }}
                >
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                    minTickGap={28}
                  />
                  <YAxis
                    tickFormatter={(v) => `${Math.round(v / 60)}h`}
                    tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<EditorialChartTip unit="min" colorMap={colorMap} />} />
                  {activeSeries.map((name) => {
                    const c = activityColor(name, colorMap);
                    return (
                      <Area
                        key={name}
                        type="monotone"
                        dataKey={name}
                        name={name}
                        stroke={c}
                        fill={c}
                        fillOpacity={activeSeries.length === 1 ? 0.14 : 0.05}
                        strokeWidth={1.75}
                        dot={false}
                        activeDot={{ r: 3.5, strokeWidth: 0 }}
                      />
                    );
                  })}
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="No activity timeline available for this date range." />
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Consistency calendar</h4>
                <p>Dashed cells mark unrecorded dates.</p>
              </div>
              <select
                className="select-inline"
                style={{ height: 28, fontSize: 11 }}
                aria-label="Filter heatmap activity"
                value={heatActivity}
                onChange={(e) => setHeatActivity(e.target.value)}
              >
                <option value="">All tracked</option>
                {["Coding", "Study", "University", "Fitness", "Sleep", "Other"].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <EditorialHeatmap
              logs={logs}
              activity={heatActivity || undefined}
              color={heatActivity ? activityColor(heatActivity, colorMap) : colorMap.Coding || "#4F7CF5"}
              onSelectDate={handleHeatmapClick}
            />
          </div>
        </div>
      </section>

      {/* Secondary Context Strip */}
      {summary.tracked_days > 0 && (
        <section className="stat-strip" aria-label="Additional highlights">
          <div className="stat-strip-cell">
            <span>Most active day</span>
            <strong>{fmtHM(summary.most_active_day?.minutes || 0)}</strong>
            <small>{summary.most_active_day ? fmtFullDate(summary.most_active_day.date, dateFormat) : "—"}</small>
          </div>
          <div className="stat-strip-cell">
            <span>Least active day</span>
            <strong>{fmtHM(summary.least_active_day?.minutes || 0)}</strong>
            <small>{summary.least_active_day ? fmtFullDate(summary.least_active_day.date, dateFormat) : "—"}</small>
          </div>
          <div className="stat-strip-cell">
            <span>Largest share</span>
            <strong>{summary.most_time_consuming_activity?.name || "—"}</strong>
            <small>
              {summary.most_time_consuming_activity?.pct || 0}% of total tracked time
            </small>
          </div>
          <div className="stat-strip-cell">
            <span>Goals on track</span>
            <strong>
              {goalCompletedCount} / {goals.length}
            </strong>
            <small>Active targets meeting goal threshold</small>
          </div>
        </section>
      )}

      {/* Monthly Trajectory + Weekday vs Weekend */}
      <section className="section-band">
        <div className="split-even">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Monthly hours comparison</h4>
                <p>Cumulative hours logged by month across focus categories.</p>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onNavigate("historical")}
              >
                Full report <ArrowRight size={13} />
              </button>
            </div>
            {monthCompareData.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={monthCompareData} margin={{ top: 4, right: 6, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => `${v}h`}
                    tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<EditorialChartTip unit="hours" colorMap={colorMap} />} />
                  <Bar dataKey="Coding" fill={activityColor("Coding", colorMap)} radius={[1, 1, 0, 0]} />
                  <Bar dataKey="Study" fill={activityColor("Study", colorMap)} radius={[1, 1, 0, 0]} />
                  <Bar dataKey="University" fill={activityColor("University", colorMap)} radius={[1, 1, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="Not enough months recorded yet." />
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Weekday vs. weekend rhythm</h4>
                <p>Daily mean duration (Mon–Fri vs. Sat–Sun).</p>
              </div>
            </div>
            {weekdayVsWeekendData.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={weekdayVsWeekendData} margin={{ top: 4, right: 6, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => `${Math.round(v / 60)}h`}
                    tick={{ fill: "var(--muted)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<EditorialChartTip unit="min" colorMap={colorMap} />} />
                  <Bar dataKey="Weekdays" fill="var(--text-soft)" radius={[1, 1, 0, 0]}>
                    {weekdayVsWeekendData.map((d) => (
                      <Cell key={d.name} fill={activityColor(d.name, colorMap)} fillOpacity={0.9} />
                    ))}
                  </Bar>
                  <Bar dataKey="Weekends" fill="var(--muted)" radius={[1, 1, 0, 0]}>
                    {weekdayVsWeekendData.map((d) => (
                      <Cell key={d.name} fill={activityColor(d.name, colorMap)} fillOpacity={0.38} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="Not enough weekday/weekend records yet." />
            )}
          </div>
        </div>
      </section>

      {/* Editorial Personal Insights */}
      {insights.length > 0 && (
        <section className="section-band">
          <SectionHeader
            chapter="Annotations"
            title="Key observations from the data"
            description="Every statement is calculated directly from database records with its comparison basis."
            right={
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onNavigate("insights")}
              >
                All insights & reports <ArrowRight size={13} />
              </button>
            }
          />
          <div className="insights-list">
            {insights.slice(0, 4).map((ins) => (
              <article
                key={ins.id}
                className="insight-note"
                style={{ ["--insight-accent" as any]: ins.accent }}
              >
                <div className="insight-note-top">
                  <span className="insight-cat">{ins.category}</span>
                  <span className="insight-val">{ins.metric_value}</span>
                </div>
                <h4>{ins.headline}</h4>
                <p>{ins.detail}</p>
                <span className="insight-basis">
                  {ins.comparison_basis} · {ins.date_range}
                </span>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Recent Activity Feed + Goals */}
      <section className="section-band">
        <div className="split-grid">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Recent daily logs</h4>
                <p>Click any entry to inspect or update its durations and notes.</p>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onNavigate("tracker")}
              >
                View all ({logs.length}) <ArrowRight size={13} />
              </button>
            </div>
            {recentLogs.length ? (
              <div>
                {recentLogs.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className="feed-row"
                    onClick={() => onEditLog(l)}
                  >
                    <div className="feed-date">
                      <strong>{fmtShortDate(l.date)}</strong>
                      <small>{fmtWeekday(l.date, true)}</small>
                    </div>
                    <div className="feed-bar-wrap">
                      <div className="feed-bar">
                        {Object.entries(l.activities)
                          .filter(([, v]) => v > 0)
                          .map(([k, v]) => (
                            <i
                              key={k}
                              title={`${k}: ${fmtHM(v)}`}
                              style={{
                                flex: v,
                                background: activityColor(k, colorMap),
                              }}
                            />
                          ))}
                      </div>
                      <span className="feed-note-preview">
                        {l.notes || `${l.feeling || "No mood recorded"} · ${l.energy || "—"} energy`}
                      </span>
                    </div>
                    <span className="feed-total">{fmtHM(l.total)}</span>
                    <ChevronRight size={14} style={{ color: "var(--muted-dim)" }} />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState text="No recent records found." />
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <h4>Active goals</h4>
                <p>Live progress recalculated on every log update.</p>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onNavigate("goals")}
              >
                Manage <ArrowRight size={13} />
              </button>
            </div>
            {goals.length ? (
              <div>
                {goals.slice(0, 5).map((g) => {
                  const c = activityColor(g.category, colorMap);
                  return (
                    <div key={g.id} className="goal-item">
                      <div className="goal-item-top">
                        <div>
                          <strong>{g.name}</strong>
                          <small>
                            {g.category} · {g.period} · {fmtHM(g.actual_minutes)} / {fmtHM(g.target_minutes)}
                          </small>
                        </div>
                        <span className="goal-pct" style={{ color: g.completion >= 100 ? "var(--success)" : "var(--text)" }}>
                          {g.completion}%
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: `${Math.min(100, g.completion)}%`, background: c }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState text="No goals created yet." />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

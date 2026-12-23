"use client";

import { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { apiFetch } from "../../lib/api";
import { activityColor, fmtHM } from "../../lib/constants";
import type { ActivityCategory, DateRange, InsightItem } from "../../lib/types";
import { EmptyState, SectionHeader } from "../ui/Primitives";

export function InsightsReportsView({
  insights,
  categories,
  range,
}: {
  insights: InsightItem[];
  categories: ActivityCategory[];
  range: DateRange;
}) {
  const [catFilter, setCatFilter] = useState("All");
  const [reportType, setReportType] = useState("monthly");
  const [reportActivity, setReportActivity] = useState("Coding");
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const colorMap = Object.fromEntries(categories.map((c) => [c.name, c.color]));
  const cats = ["All", ...Array.from(new Set(insights.map((i) => i.category)))];
  const visibleInsights =
    catFilter === "All" ? insights : insights.filter((i) => i.category === catFilter);

  useEffect(() => {
    const params = new URLSearchParams({ format: "json", report_type: reportType });
    if (reportType === "custom") {
      if (range.start) params.set("start", range.start);
      if (range.end) params.set("end", range.end);
    }
    if (reportType === "activity") params.set("activity", reportActivity);
    setLoading(true);
    apiFetch(`/api/reports/summary?${params.toString()}`)
      .then((d) => setReportData(d))
      .catch(() => setReportData(null))
      .finally(() => setLoading(false));
  }, [reportType, reportActivity, range.start, range.end]);

  const buildExportUrl = (format: "pdf" | "xlsx" | "csv") => {
    const params = new URLSearchParams({ format, report_type: reportType });
    if (reportType === "custom") {
      if (range.start) params.set("start", range.start);
      if (range.end) params.set("end", range.end);
    }
    if (reportType === "activity") params.set("activity", reportActivity);
    return `/api/reports/export?${params.toString()}`;
  };

  return (
    <div>
      {/* Insights Section */}
      <section className="section-band">
        <SectionHeader
          chapter="Findings"
          title="Analytical observations"
          description="Automatically generated strictly from sufficient database observations — no unsupported advice."
        />
        <div className="period-tabs" style={{ marginBottom: 16 }}>
          {cats.map((c) => (
            <button
              key={c}
              type="button"
              className={`period-tab${catFilter === c ? " active" : ""}`}
              onClick={() => setCatFilter(c)}
            >
              {c}
            </button>
          ))}
        </div>
        {visibleInsights.length ? (
          <div className="insights-list">
            {visibleInsights.map((ins) => (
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
        ) : (
          <EmptyState text="Not enough valid observations to generate insights for this filter." />
        )}
      </section>

      {/* Editorial Report Preview & Export */}
      <section className="section-band">
        <SectionHeader
          chapter="Publications"
          title="Editorial reports & exports"
          description="Preview any report slice below, then export as a typeset PDF, styled Excel workbook, or CSV."
        />

        <div className="toolbar-row">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[
              ["daily", "Daily"],
              ["weekly", "Weekly"],
              ["monthly", "Monthly"],
              ["six_month", "Six-Month"],
              ["activity", "Activity"],
              ["custom", "Current Filter"],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`activity-tab${reportType === k ? " active" : ""}`}
                onClick={() => setReportType(k)}
              >
                {label}
              </button>
            ))}
            {reportType === "activity" && (
              <select
                className="select-inline"
                value={reportActivity}
                onChange={(e) => setReportActivity(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a className="btn-primary" href={buildExportUrl("pdf")} target="_blank" rel="noreferrer">
              <FileText size={14} /> Download PDF
            </a>
            <a className="btn-secondary" href={buildExportUrl("xlsx")} target="_blank" rel="noreferrer">
              <FileSpreadsheet size={14} /> Export Excel
            </a>
            <a className="btn-secondary" href={buildExportUrl("csv")} target="_blank" rel="noreferrer">
              <Download size={14} /> Export CSV
            </a>
          </div>
        </div>

        <div className="report-preview">
          {loading || !reportData ? (
            <div style={{ padding: "24px 0" }}>
              <div className="skeleton" style={{ height: 28, width: 280, marginBottom: 12 }} />
              <div className="skeleton" style={{ height: 14, width: "60%" }} />
            </div>
          ) : (
            <>
              <div className="report-preview-head">
                <div>
                  <p className="eyebrow">Report preview · {reportData.owner_name}</p>
                  <h3>{reportData.title}</h3>
                </div>
                <div className="mono" style={{ fontSize: 11, color: "var(--muted)", textAlign: "right" }}>
                  <div>
                    {reportData.range?.start || "—"} → {reportData.range?.end || "—"}
                  </div>
                  <div>{reportData.tracked_days} days logged · {reportData.summary?.continuity_pct ?? 0}% continuity</div>
                </div>
              </div>

              {(reportData.activity_distribution || []).length > 0 ? (
                <>
                  <div className="comp-bar" style={{ height: 18, margin: "0 0 18px" }}>
                    {reportData.activity_distribution.map((d: any) => (
                      <div
                        key={d.name}
                        className="comp-segment"
                        style={{
                          width: `${d.pct}%`,
                          background: activityColor(d.name, colorMap),
                          cursor: "default",
                        }}
                        title={`${d.name}: ${fmtHM(d.value)} (${d.pct}%)`}
                      />
                    ))}
                  </div>
                  <div className="table-scroll">
                    <table className="editorial-table">
                      <thead>
                        <tr>
                          <th>Activity</th>
                          <th className="num">Total</th>
                          <th className="num">Hours</th>
                          <th className="num">Daily mean</th>
                          <th className="num">Share</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportData.activity_distribution.map((d: any) => (
                          <tr key={d.name}>
                            <td>
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                                <i className="dot" style={{ background: activityColor(d.name, colorMap) }} />
                                {d.name}
                              </span>
                            </td>
                            <td className="num">{fmtHM(d.value)}</td>
                            <td className="num">{d.hours.toFixed(1)}h</td>
                            <td className="num">
                              {fmtHM(reportData.summary?.daily_avg_minutes?.[d.name] || 0)}
                            </td>
                            <td className="num">{d.pct}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <EmptyState text="No activity records in this report window." />
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

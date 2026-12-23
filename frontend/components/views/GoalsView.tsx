"use client";

import { useMemo } from "react";
import { Plus, Target } from "lucide-react";
import { activityColor, fmtFullDate, fmtHM } from "../../lib/constants";
import type { ActivityCategory, GoalRow } from "../../lib/types";
import { EmptyState, SectionHeader } from "../ui/Primitives";

export function GoalsView({
  goals,
  categories,
  dateFormat,
  onCreate,
  onEdit,
  onDelete,
}: {
  goals: GoalRow[];
  categories: ActivityCategory[];
  dateFormat: string;
  onCreate: () => void;
  onEdit: (g: GoalRow) => void;
  onDelete: (g: GoalRow) => void;
}) {
  const colorMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.name, c.color])),
    [categories],
  );

  const met = goals.filter((g) => g.completion >= 100).length;
  const activeCount = goals.filter((g) => g.active).length;
  const avgPct = goals.length
    ? Math.round(goals.reduce((a, g) => a + Math.min(100, g.completion), 0) / goals.length)
    : 0;

  return (
    <div>
      <SectionHeader
        chapter="Targets"
        title="Goals & pacing"
        description="Every target recalculates automatically as you add, edit, or delete daily records."
        right={
          <button type="button" className="btn-primary" onClick={onCreate}>
            <Plus size={14} /> New goal
          </button>
        }
      />

      <section className="stat-strip">
        <div className="stat-strip-cell">
          <span>Active goals</span>
          <strong>{activeCount}</strong>
          <small>{goals.length} total configured</small>
        </div>
        <div className="stat-strip-cell">
          <span>Targets met</span>
          <strong>
            {met} / {goals.length}
          </strong>
          <small>Completion ≥ 100%</small>
        </div>
        <div className="stat-strip-cell">
          <span>Mean attainment</span>
          <strong>{avgPct}%</strong>
          <small>Capped at 100% per goal</small>
        </div>
        <div className="stat-strip-cell">
          <span>Missed / behind</span>
          <strong>{Math.max(0, goals.length - met)}</strong>
          <small>Below current target threshold</small>
        </div>
      </section>

      {goals.length ? (
        <div className="table-scroll">
          <table className="editorial-table">
            <thead>
              <tr>
                <th>Goal</th>
                <th>Activity</th>
                <th>Period</th>
                <th className="num">Actual / Target</th>
                <th style={{ width: "22%" }}>Progress</th>
                <th className="num">Rate</th>
                <th>Window & Status</th>
                <th className="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              {goals.map((g) => {
                const c = activityColor(g.category, colorMap);
                const done = g.completion >= 100;
                return (
                  <tr key={g.id}>
                    <td>
                      <strong>{g.name}</strong>
                      {g.period_note && (
                        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                          {g.period_note}
                        </div>
                      )}
                    </td>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <i className="dot" style={{ background: c }} />
                        {g.category}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {g.period}
                    </td>
                    <td className="num">
                      {fmtHM(g.actual_minutes)} / {fmtHM(g.target_minutes)}
                    </td>
                    <td>
                      <div className="progress-track" style={{ height: 5 }}>
                        <div
                          className="progress-fill"
                          style={{
                            width: `${Math.min(100, g.completion)}%`,
                            background: done ? "var(--success)" : c,
                          }}
                        />
                      </div>
                    </td>
                    <td className="num" style={{ color: done ? "var(--success)" : "var(--text)" }}>
                      <strong>{g.completion}%</strong>
                    </td>
                    <td>
                      <span className={`tag ${done ? "ok" : g.active ? "info" : ""}`}>
                        {done ? "met" : g.active ? "active" : "paused"}
                      </span>
                      <div className="mono" style={{ fontSize: 10, color: "var(--muted-dim)", marginTop: 3 }}>
                        {fmtFullDate(g.start_date, dateFormat)}
                        {g.end_date ? ` → ${fmtFullDate(g.end_date, dateFormat)}` : ""}
                      </div>
                    </td>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>
                      <button type="button" className="action-link" onClick={() => onEdit(g)}>
                        Edit
                      </button>
                      <button type="button" className="action-link danger" onClick={() => onDelete(g)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Target}
          text="No goals configured yet. Create a daily, weekly, or monthly target to track pacing."
          action={
            <button type="button" className="btn-primary" onClick={onCreate}>
              <Plus size={14} /> Create first goal
            </button>
          }
        />
      )}
    </div>
  );
}

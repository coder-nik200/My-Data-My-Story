"use client";

import { useMemo, useState } from "react";
import { BarChart3, X } from "lucide-react";
import { activityColor, fmtHM, fmtShortDate } from "../../lib/constants";
import type { DailyLog } from "../../lib/types";

export function EditorialChartTip({
  active,
  payload,
  label,
  unit = "min",
  colorMap,
}: {
  active?: boolean;
  payload?: any[];
  label?: string;
  unit?: "min" | "hours" | "pct" | "raw";
  colorMap?: Record<string, string>;
}) {
  if (!active || !payload?.length) return null;
  const formatVal = (v: any) => {
    if (v == null || Number.isNaN(Number(v))) return "—";
    if (unit === "min") return fmtHM(Number(v));
    if (unit === "hours") return `${Number(v).toFixed(1)}h`;
    if (unit === "pct") return `${Number(v).toFixed(1)}%`;
    return String(v);
  };
  return (
    <div className="chart-tip">
      <div className="chart-tip-date">{label}</div>
      {payload.map((entry: any, i: number) => (
        <div className="chart-tip-row" key={`${entry.dataKey}-${i}`}>
          <span>
            <i
              className="dot"
              style={{ background: entry.color || activityColor(String(entry.name), colorMap) }}
            />
            {entry.name}
          </span>
          <strong>{formatVal(entry.value)}</strong>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon: Icon = BarChart3,
  text,
  action,
}: {
  icon?: any;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <Icon size={20} strokeWidth={1.5} />
      <p>{text}</p>
      {action}
    </div>
  );
}

export function SectionHeader({
  chapter,
  title,
  description,
  right,
}: {
  chapter?: string;
  title: string;
  description?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        {chapter && <span className="section-chapter">{chapter}</span>}
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      {right}
    </div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="modal narrow" role="alertdialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <p className="eyebrow">Confirmation</p>
            <h3>{title}</h3>
          </div>
          <button className="icon-btn" onClick={onCancel} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <p style={{ color: "var(--muted)", fontSize: 13, margin: 0, lineHeight: 1.55 }}>{message}</p>
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className={danger ? "btn-danger" : "btn-primary"} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EditorialHeatmap({
  logs,
  activity,
  color,
  onSelectDate,
}: {
  logs: DailyLog[];
  activity?: string; // undefined = total tracked
  color?: string;
  onSelectDate?: (isoDate: string) => void;
}) {
  const [hovered, setHovered] = useState<{ date: string; value: number; missing: boolean } | null>(null);
  const accent = color || (activity ? activityColor(activity) : "#4F7CF5");

  const { weeks, monthLabels, maxVal, activeCount } = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of logs) {
      const val = activity ? (l.activities?.[activity] || 0) : (l.total || 0);
      map.set(l.date.slice(0, 10), val);
    }
    if (map.size === 0) {
      return { weeks: [] as any[], monthLabels: [] as { col: number; label: string }[], maxVal: 0, activeCount: 0 };
    }
    const sorted = [...map.keys()].sort();
    const minD = new Date(sorted[0] + "T12:00:00");
    const maxD = new Date(sorted[sorted.length - 1] + "T12:00:00");

    // Pad start back to Monday (ISO weekday 0..6)
    const start = new Date(minD);
    const startDow = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - startDow);

    const end = new Date(maxD);
    const endDow = (end.getDay() + 6) % 7;
    end.setDate(end.getDate() + (6 - endDow));

    let localMax = 0;
    let actCnt = 0;
    const cells: { date: string; value: number; inRange: boolean; missing: boolean; col: number }[] = [];
    const mLabels: { col: number; label: string }[] = [];
    let lastMonth = -1;
    let col = 0;
    let dayIdx = 0;

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      const inRange = d >= minD && d <= maxD;
      const hasLog = map.has(iso);
      const val = hasLog ? map.get(iso)! : 0;
      if (inRange && val > localMax) localMax = val;
      if (inRange && val > 0) actCnt++;
      if (dayIdx % 7 === 0) {
        const m = d.getMonth();
        if (m !== lastMonth) {
          mLabels.push({
            col,
            label: d.toLocaleDateString("en-US", { month: "short" }),
          });
          lastMonth = m;
        }
      }
      cells.push({ date: iso, value: val, inRange, missing: inRange && !hasLog, col });
      dayIdx++;
      if (dayIdx % 7 === 0) col++;
    }

    return {
      weeks: Array.from({ length: col }, (_, ci) => cells.slice(ci * 7, ci * 7 + 7)),
      monthLabels: mLabels,
      maxVal: localMax,
      activeCount: actCnt,
    };
  }, [logs, activity]);

  if (!logs.length) {
    return <EmptyState text="No logged days available to render the calendar heatmap." />;
  }

  const getCellBg = (val: number, missing: boolean, inRange: boolean) => {
    if (!inRange || missing) return undefined;
    if (val <= 0 || maxVal <= 0) return "var(--surface)";
    const ratio = val / maxVal;
    if (ratio < 0.25) return `color-mix(in srgb, ${accent} 24%, var(--surface))`;
    if (ratio < 0.5) return `color-mix(in srgb, ${accent} 48%, var(--surface))`;
    if (ratio < 0.75) return `color-mix(in srgb, ${accent} 74%, var(--surface))`;
    return accent;
  };

  return (
    <div>
      <div className="heatmap-container">
        <div
          className="heatmap-months"
          style={{ gridTemplateColumns: `repeat(${weeks.length}, 13px)` }}
        >
          {weeks.map((_, ci) => {
            const lbl = monthLabels.find((m) => m.col === ci);
            return <span key={ci}>{lbl ? lbl.label : ""}</span>;
          })}
        </div>
        <div className="heatmap-body">
          <div className="heatmap-weekdays">
            <span>M</span>
            <span />
            <span>W</span>
            <span />
            <span>F</span>
            <span />
            <span>S</span>
          </div>
          <div className="heatmap-grid">
            {weeks.flat().map((cell) => (
              <button
                key={cell.date}
                type="button"
                className={`heat-cell${!cell.inRange ? " empty" : ""}${cell.missing ? " missing" : ""}`}
                style={{ background: getCellBg(cell.value, cell.missing, cell.inRange) }}
                aria-label={
                  cell.missing
                    ? `${cell.date}: unrecorded day`
                    : `${cell.date}: ${fmtHM(cell.value)}`
                }
                onMouseEnter={() =>
                  cell.inRange && setHovered({ date: cell.date, value: cell.value, missing: cell.missing })
                }
                onMouseLeave={() => setHovered(null)}
                onClick={() => cell.inRange && onSelectDate?.(cell.date)}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="heatmap-footer">
        <span className="heat-readout">
          {hovered
            ? hovered.missing
              ? `${fmtShortDate(hovered.date)} · Unrecorded (click to log)`
              : `${fmtShortDate(hovered.date)} · ${fmtHM(hovered.value)} ${activity || "tracked"}`
            : `${activeCount} active days · Hover or click any date`}
        </span>
        <div className="heatmap-legend">
          <span>0</span>
          {[0.2, 0.45, 0.72, 1].map((t) => (
            <i key={t} style={{ background: `color-mix(in srgb, ${accent} ${Math.round(t * 100)}%, var(--surface))` }} />
          ))}
          <span>{fmtHM(maxVal)}</span>
        </div>
      </div>
    </div>
  );
}

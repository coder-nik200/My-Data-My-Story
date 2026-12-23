"use client";

import { useState } from "react";
import { AlertTriangle, Plus, X } from "lucide-react";
import {
  ENERGY_OPTIONS,
  FEELING_OPTIONS,
  SATISFACTION_OPTIONS,
  activityColor,
  fmtHM,
} from "../../lib/constants";
import type { ActivityCategory, DailyLog } from "../../lib/types";

export function DayEditorModal({
  initial,
  categories,
  dailyLimit = 1440,
  onSave,
  onClose,
}: {
  initial: DailyLog;
  categories: ActivityCategory[];
  dailyLimit?: number;
  onSave: (log: DailyLog) => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState<DailyLog>({
    ...initial,
    activities: { ...(initial.activities || {}) },
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [newActName, setNewActName] = useState("");

  const colorMap = Object.fromEntries(categories.map((c) => [c.name, c.color]));
  const allNames = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...Object.keys(form.activities),
    ]),
  );

  const totalMinutes = Object.values(form.activities).reduce((a, b) => a + (Number(b) || 0), 0);
  const untracked = Math.max(0, 1440 - totalMinutes);
  const overDay = totalMinutes > 1440;
  const overWarn = totalMinutes > dailyLimit && !overDay;

  function setMinutes(name: string, mins: number) {
    setForm((prev) => {
      const next = { ...prev.activities };
      if (!mins || mins <= 0) {
        delete next[name];
      } else {
        next[name] = Math.min(1440, Math.round(mins));
      }
      return { ...prev, activities: next };
    });
  }

  function addCustomField() {
    const clean = newActName.trim();
    if (!clean) return;
    if (!Object.prototype.hasOwnProperty.call(form.activities, clean)) {
      setForm((prev) => ({
        ...prev,
        activities: { ...prev.activities, [clean]: 0 },
      }));
    }
    setNewActName("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.date) {
      setError("Please select a valid date.");
      return;
    }
    if (overDay) {
      setError(`Total duration (${fmtHM(totalMinutes)}) exceeds 24 hours (1440 min). Adjust durations before saving.`);
      return;
    }
    setSaving(true);
    try {
      await onSave(form);
    } catch (err: any) {
      setError(err?.message || "Could not save this record.");
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">{form.id ? "Update daily log" : "New daily log"}</p>
            <h3>{form.id ? `Edit ${form.date}` : "Record a day"}</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="form-grid" style={{ marginBottom: 18 }}>
          <div className="field">
            <label htmlFor="log-date">Date</label>
            <input
              id="log-date"
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="log-classes">Classes attended</label>
            <input
              id="log-classes"
              type="number"
              min="0"
              max="30"
              placeholder="Optional"
              value={form.classes ?? ""}
              onChange={(e) =>
                setForm({ ...form, classes: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </div>
        </div>

        <p className="eyebrow" style={{ marginBottom: 10 }}>
          Activity durations (hours & minutes)
        </p>
        <div className="form-grid" style={{ marginBottom: 14 }}>
          {allNames.map((name) => {
            const total = form.activities[name] || 0;
            const hrs = Math.floor(total / 60);
            const mins = total % 60;
            return (
              <div className="field" key={name}>
                <label>
                  <i className="dot" style={{ background: activityColor(name, colorMap) }} />
                  {name}
                  <span style={{ marginLeft: "auto", color: "var(--muted-dim)" }}>
                    {total > 0 ? `${total}m` : "—"}
                  </span>
                </label>
                <div className="hm-inputs">
                  <div className="hm-box">
                    <input
                      type="number"
                      min="0"
                      max="24"
                      aria-label={`${name} hours`}
                      value={hrs === 0 && mins === 0 ? "" : hrs}
                      placeholder="0"
                      onChange={(e) => {
                        const h = Math.max(0, Math.min(24, Number(e.target.value) || 0));
                        setMinutes(name, h * 60 + mins);
                      }}
                    />
                    <span>h</span>
                  </div>
                  <div className="hm-box">
                    <input
                      type="number"
                      min="0"
                      max="59"
                      aria-label={`${name} minutes`}
                      value={hrs === 0 && mins === 0 ? "" : mins}
                      placeholder="0"
                      onChange={(e) => {
                        const m = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                        setMinutes(name, hrs * 60 + m);
                      }}
                    />
                    <span>m</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Inline custom activity quick add */}
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <input
            type="text"
            placeholder="Add custom activity (e.g. Reading, Design)..."
            value={newActName}
            onChange={(e) => setNewActName(e.target.value)}
            style={{
              flex: 1,
              height: 32,
              border: "1px solid var(--border)",
              background: "var(--bg)",
              padding: "0 10px",
              fontSize: 12,
              borderRadius: 3,
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomField();
              }
            }}
          />
          <button type="button" className="btn-secondary" onClick={addCustomField}>
            <Plus size={13} /> Add
          </button>
        </div>

        {/* Live total allocation bar */}
        <div className="live-total-bar">
          <div className="live-total-numbers">
            <span>
              Tracked: <strong style={{ color: overDay ? "var(--danger)" : "var(--text)" }}>{fmtHM(totalMinutes)}</strong>{" "}
              <span style={{ color: "var(--muted)" }}>({totalMinutes} / 1440 min)</span>
            </span>
            <span style={{ color: "var(--muted)" }}>
              {overDay ? `Over by ${fmtHM(totalMinutes - 1440)}` : `Unaccounted: ${fmtHM(untracked)}`}
            </span>
          </div>
          <div className="feed-bar" style={{ height: 8 }}>
            {Object.entries(form.activities)
              .filter(([, v]) => v > 0)
              .map(([k, v]) => (
                <i
                  key={k}
                  title={`${k}: ${fmtHM(v)}`}
                  style={{
                    width: `${(v / Math.max(1440, totalMinutes)) * 100}%`,
                    background: activityColor(k, colorMap),
                  }}
                />
              ))}
          </div>
          {(overDay || overWarn) && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: 11.5, color: overDay ? "var(--danger)" : "var(--warning)" }}>
              <AlertTriangle size={13} />
              <span>
                {overDay
                  ? "Total exceeds 24 hours. Please verify your entries."
                  : `Total exceeds your configured daily limit (${fmtHM(dailyLimit)}).`}
              </span>
            </div>
          )}
        </div>

        <div className="form-grid three" style={{ marginBottom: 14 }}>
          <div className="field">
            <label>Feeling</label>
            <select
              value={form.feeling || ""}
              onChange={(e) => setForm({ ...form, feeling: e.target.value || null })}
            >
              <option value="">Not recorded</option>
              {FEELING_OPTIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Energy</label>
            <select
              value={form.energy || ""}
              onChange={(e) => setForm({ ...form, energy: e.target.value || null })}
            >
              <option value="">Not recorded</option>
              {ENERGY_OPTIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Satisfaction</label>
            <select
              value={form.satisfaction || ""}
              onChange={(e) => setForm({ ...form, satisfaction: e.target.value || null })}
            >
              <option value="">Not recorded</option>
              {SATISFACTION_OPTIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label>Reflection / notes</label>
          <textarea
            placeholder="Key highlights, blockers, or context for this day..."
            value={form.notes || ""}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        {error && (
          <p style={{ color: "var(--danger)", fontSize: 12, marginTop: 12, marginBottom: 0 }}>
            {error}
          </p>
        )}

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : form.id ? "Save changes" : "Save day"}
          </button>
        </div>
      </form>
    </div>
  );
}

"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { ActivityCategory, GoalRow } from "../../lib/types";
import { fmtHM } from "../../lib/constants";

export function GoalEditorModal({
  initial,
  categories,
  defaultStartDate,
  onSave,
  onClose,
}: {
  initial?: GoalRow | null;
  categories: ActivityCategory[];
  defaultStartDate: string;
  onSave: (body: any, id?: number) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name || "");
  const [category, setCategory] = useState(initial?.category || categories[0]?.name || "Coding");
  const [targetMinutes, setTargetMinutes] = useState(initial?.target_minutes || 120);
  const [period, setPeriod] = useState(initial?.period || "Daily");
  const [startDate, setStartDate] = useState(initial?.start_date || defaultStartDate);
  const [endDate, setEndDate] = useState(initial?.end_date || "");
  const [active, setActive] = useState(initial?.active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Please enter a goal name.");
      return;
    }
    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          category,
          target_minutes: Math.max(1, Number(targetMinutes)),
          period,
          start_date: startDate,
          end_date: endDate || null,
          active,
        },
        initial?.id,
      );
    } catch (err: any) {
      setError(err?.message || "Could not save goal.");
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
      <form className="modal narrow" onSubmit={handleSubmit}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">{initial ? "Edit target" : "New target"}</p>
            <h3>{initial ? initial.name : "Create goal"}</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
          <div className="field">
            <label>Goal name</label>
            <input
              required
              placeholder="e.g. Deep coding session"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid" style={{ marginTop: 14 }}>
          <div className="field">
            <label>Activity</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Period</label>
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="Daily">Daily</option>
              <option value="Weekly">Weekly</option>
              <option value="Monthly">Monthly</option>
            </select>
          </div>
          <div className="field">
            <label>Target (minutes · {fmtHM(targetMinutes)})</label>
            <input
              type="number"
              min="1"
              required
              value={targetMinutes}
              onChange={(e) => setTargetMinutes(Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label>Status</label>
            <select value={active ? "active" : "paused"} onChange={(e) => setActive(e.target.value === "active")}>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
            </select>
          </div>
          <div className="field">
            <label>Start date</label>
            <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="field">
            <label>End date (optional)</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>

        {error && <p style={{ color: "var(--danger)", fontSize: 12, marginTop: 12 }}>{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : initial ? "Update goal" : "Create goal"}
          </button>
        </div>
      </form>
    </div>
  );
}

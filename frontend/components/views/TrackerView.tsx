"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown, CalendarDays, Plus, Search } from "lucide-react";
import { activityColor, fmtFullDate, fmtHM } from "../../lib/constants";
import type { ActivityCategory, DailyLog } from "../../lib/types";
import { EmptyState, SectionHeader } from "../ui/Primitives";

type SortKey = "date" | "total" | "Coding" | "Study" | "University" | "Fitness" | "Sleep";

export function TrackerView({
  logs,
  categories,
  dateFormat,
  onAddNew,
  onEdit,
  onDelete,
}: {
  logs: DailyLog[];
  categories: ActivityCategory[];
  dateFormat: string;
  onAddNew: () => void;
  onEdit: (log: DailyLog) => void;
  onDelete: (log: DailyLog) => void;
}) {
  const [query, setQuery] = useState("");
  const [activityFilter, setActivityFilter] = useState("");
  const [feelingFilter, setFeelingFilter] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const colorMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.name, c.color])),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = logs.filter((l) => {
      if (activityFilter && !(l.activities?.[activityFilter] > 0)) return false;
      if (feelingFilter && l.feeling !== feelingFilter) return false;
      if (!q) return true;
      return (
        l.date.includes(q) ||
        (l.notes || "").toLowerCase().includes(q) ||
        (l.feeling || "").toLowerCase().includes(q) ||
        Object.keys(l.activities).some((k) => k.toLowerCase().includes(q))
      );
    });
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (sortKey === "date") return a.date.localeCompare(b.date) * dir;
      if (sortKey === "total") return ((a.total || 0) - (b.total || 0)) * dir;
      return ((a.activities?.[sortKey] || 0) - (b.activities?.[sortKey] || 0)) * dir;
    });
    return list;
  }, [logs, query, activityFilter, feelingFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(k);
      setSortDir("desc");
    }
    setPage(1);
  }

  const totalWindowMin = filtered.reduce((acc, l) => acc + (l.total || 0), 0);

  return (
    <div>
      <SectionHeader
        chapter="Daily ledger"
        title="Activity records"
        description={`${filtered.length} matching days · ${fmtHM(totalWindowMin)} total tracked. Click any row to edit details or notes.`}
        right={
          <button type="button" className="btn-primary" onClick={onAddNew}>
            <Plus size={14} /> Log a day
          </button>
        }
      />

      <div className="toolbar-row">
        <div className="search-box">
          <Search size={14} />
          <input
            placeholder="Search dates, notes, moods, or activities…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select
            className="select-inline"
            aria-label="Filter by activity"
            value={activityFilter}
            onChange={(e) => {
              setActivityFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All activities</option>
            {categories.map((c) => (
              <option key={c.name} value={c.name}>
                Has {c.name}
              </option>
            ))}
          </select>
          <select
            className="select-inline"
            aria-label="Filter by feeling"
            value={feelingFilter}
            onChange={(e) => {
              setFeelingFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All feelings</option>
            {["Excellent", "Good", "Neutral", "Low", "Stressed"].map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
      </div>

      {rows.length ? (
        <>
          <div className="table-scroll">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" onClick={() => toggleSort("date")}>
                      Date <ArrowUpDown size={10} />
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" onClick={() => toggleSort("Coding")}>
                      <i className="dot" style={{ background: activityColor("Coding", colorMap) }} />
                      Coding
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" onClick={() => toggleSort("Study")}>
                      <i className="dot" style={{ background: activityColor("Study", colorMap) }} />
                      Study
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" onClick={() => toggleSort("University")}>
                      Univ.
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" onClick={() => toggleSort("Fitness")}>
                      Fitness
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" onClick={() => toggleSort("Sleep")}>
                      Sleep
                    </button>
                  </th>
                  <th className="num">Other</th>
                  <th className="num">
                    <button type="button" onClick={() => toggleSort("total")}>
                      Total <ArrowUpDown size={10} />
                    </button>
                  </th>
                  <th>Feeling</th>
                  <th>Notes</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <strong>{fmtFullDate(l.date, dateFormat)}</strong>
                      {(l.classes || 0) > 10 && (
                        <span className="tag warn" style={{ marginLeft: 6 }} title="Possible swapped value preserved from import">
                          check classes ({l.classes})
                        </span>
                      )}
                    </td>
                    <td className="num" style={{ color: l.activities.Coding ? "var(--text)" : "var(--muted-dim)" }}>
                      {l.activities.Coding ? fmtHM(l.activities.Coding) : "—"}
                    </td>
                    <td className="num" style={{ color: l.activities.Study ? "var(--text)" : "var(--muted-dim)" }}>
                      {l.activities.Study ? fmtHM(l.activities.Study) : "—"}
                    </td>
                    <td className="num" style={{ color: l.activities.University ? "var(--text)" : "var(--muted-dim)" }}>
                      {l.activities.University ? fmtHM(l.activities.University) : "—"}
                    </td>
                    <td className="num" style={{ color: l.activities.Fitness ? "var(--text)" : "var(--muted-dim)" }}>
                      {l.activities.Fitness ? fmtHM(l.activities.Fitness) : "—"}
                    </td>
                    <td className="num" style={{ color: l.activities.Sleep ? "var(--text)" : "var(--muted-dim)" }}>
                      {l.activities.Sleep ? fmtHM(l.activities.Sleep) : "—"}
                    </td>
                    <td className="num" style={{ color: l.activities.Other ? "var(--text)" : "var(--muted-dim)" }}>
                      {l.activities.Other ? fmtHM(l.activities.Other) : "—"}
                    </td>
                    <td className="num">
                      <strong>{fmtHM(l.total)}</strong>
                    </td>
                    <td style={{ color: "var(--muted)", whiteSpace: "nowrap" }}>{l.feeling || "—"}</td>
                    <td style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--muted)" }} title={l.notes || ""}>
                      {l.notes || "—"}
                    </td>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>
                      <button type="button" className="action-link" onClick={() => onEdit(l)}>
                        Edit
                      </button>
                      <button type="button" className="action-link danger" onClick={() => onDelete(l)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <span>
              Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
            </span>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <span style={{ padding: "0 8px" }}>
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                className="btn-secondary"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </>
      ) : (
        <EmptyState
          icon={CalendarDays}
          text="No activity records match your current search or filter."
        />
      )}
    </div>
  );
}

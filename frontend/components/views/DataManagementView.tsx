"use client";

import { useState } from "react";
import { CheckCircle2, Database, Download, FileSpreadsheet, Upload } from "lucide-react";
import { apiFetch } from "../../lib/api";
import { fmtHM } from "../../lib/constants";
import type { DashboardSummary, ImportHistoryItem } from "../../lib/types";
import { SectionHeader } from "../ui/Primitives";

export function DataManagementView({
  summary,
  importHistory,
  quality,
  onImported,
  onToast,
}: {
  summary: DashboardSummary;
  importHistory: ImportHistoryItem[];
  quality: any;
  onImported: () => Promise<void>;
  onToast: (msg: string, kind?: "success" | "error") => void;
}) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [inspectInfo, setInspectInfo] = useState<any>(null);
  const [selectedSheet, setSelectedSheet] = useState("Daily Log");
  const [headerRow, setHeaderRow] = useState(4);
  const [overwrite, setOverwrite] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  async function handleFileSelect(file?: File) {
    if (!file) return;
    setSelectedFile(file);
    setPreview(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const info = await apiFetch("/api/data/inspect", { method: "POST", body: fd });
      setInspectInfo(info);
      setSelectedSheet(info.selected_sheet || "Daily Log");
      setHeaderRow(info.header_row ?? 4);
      onToast(`Inspected ${file.name} (${info.row_count} rows found)`, "success");
    } catch (err: any) {
      onToast(err?.message || "Could not inspect file", "error");
    } finally {
      setBusy(false);
    }
  }

  async function runPreview() {
    if (!selectedFile) return;
    setBusy(true);
    try {
      const isCsv = selectedFile.name.toLowerCase().endsWith(".csv");
      const fd = new FormData();
      fd.append("file", selectedFile);
      const url = isCsv
        ? "/api/data/import-csv?confirm=false"
        : `/api/data/import?confirm=false&sheet_name=${encodeURIComponent(selectedSheet)}&header_row=${headerRow}&overwrite=${overwrite}`;
      const res = await apiFetch(url, { method: "POST", body: fd });
      setPreview(res);
    } catch (err: any) {
      onToast(err?.message || "Validation preview failed", "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (!selectedFile) return;
    setBusy(true);
    try {
      const isCsv = selectedFile.name.toLowerCase().endsWith(".csv");
      const fd = new FormData();
      fd.append("file", selectedFile);
      const url = isCsv
        ? "/api/data/import-csv?confirm=true"
        : `/api/data/import?confirm=true&sheet_name=${encodeURIComponent(selectedSheet)}&header_row=${headerRow}&overwrite=${overwrite}`;
      const res = await apiFetch(url, { method: "POST", body: fd });
      onToast(
        `Committed ${res.valid + (res.updated || 0)} records (${res.skipped_duplicates} skipped, ${res.failed} failed).`,
        "success",
      );
      setPreview(null);
      setInspectInfo(null);
      setSelectedFile(null);
      await onImported();
    } catch (err: any) {
      onToast(err?.message || "Import transaction failed (no changes made)", "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(file?: File) {
    if (!file) return;
    if (!window.confirm(`Restore database from "${file.name}"? Current local records will be replaced.`)) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiFetch("/api/data/restore", { method: "POST", body: fd });
      onToast("Database restored from backup", "success");
      await onImported();
    } catch (err: any) {
      onToast(err?.message || "Could not restore backup", "error");
    } finally {
      setBusy(false);
    }
  }

  const dq = quality?.data_quality || {};

  return (
    <div>
      <section className="section-band">
        <SectionHeader
          chapter="Ingestion"
          title="Import Excel or CSV"
          description="Two-step transactional import: inspect workbook structure, preview validation warnings, then commit atomically."
        />
        <div className="split-grid">
          <div>
            <label
              className={`upload-zone${drag ? " dragover" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                handleFileSelect(e.dataTransfer.files?.[0]);
              }}
            >
              <Upload size={22} strokeWidth={1.5} style={{ color: "var(--muted)" }} />
              <strong>{selectedFile ? selectedFile.name : "Drop an .xlsx or .csv workbook"}</strong>
              <p>
                {selectedFile
                  ? `${(selectedFile.size / 1024).toFixed(1)} KB · Click to choose a different file`
                  : "Original files are never modified. Max 10 MB."}
              </p>
              <input
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </label>

            {inspectInfo && (
              <div className="panel-surface" style={{ marginTop: 16 }}>
                <div className="panel-head">
                  <div>
                    <h4>Step 1 · Workbook inspection</h4>
                    <p>
                      {inspectInfo.metadata?.name
                        ? `Detected owner: ${inspectInfo.metadata.name} · Reg ${inspectInfo.metadata.registration_no || "—"} · ${inspectInfo.metadata.course || ""}`
                        : `${inspectInfo.row_count} rows across ${inspectInfo.sheets.length} worksheet(s)`}
                    </p>
                  </div>
                  <span className="tag ok">{inspectInfo.file_type.toUpperCase()}</span>
                </div>

                <div className="form-grid" style={{ marginBottom: 14 }}>
                  <div className="field">
                    <label>Worksheet</label>
                    <select
                      value={selectedSheet}
                      onChange={(e) => setSelectedSheet(e.target.value)}
                      disabled={inspectInfo.file_type === "csv"}
                    >
                      {(inspectInfo.sheets || []).map((sh: string) => (
                        <option key={sh} value={sh}>
                          {sh}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Header row index (0-based)</label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={headerRow}
                      onChange={(e) => setHeaderRow(Number(e.target.value))}
                      disabled={inspectInfo.file_type === "csv"}
                    />
                  </div>
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--muted)", marginBottom: 14 }}>
                  <input
                    type="checkbox"
                    checked={overwrite}
                    onChange={(e) => setOverwrite(e.target.checked)}
                  />
                  Overwrite existing records with matching dates (unchecked skips duplicates)
                </label>

                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn-primary" disabled={busy} onClick={runPreview}>
                    Validate & preview import
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setSelectedFile(null);
                      setInspectInfo(null);
                      setPreview(null);
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {preview && (
              <div className="panel-surface" style={{ marginTop: 16 }}>
                <div className="panel-head">
                  <div>
                    <h4>Step 2 · Validation preview (not yet committed)</h4>
                    <p>Review counts and warnings before writing to the database.</p>
                  </div>
                  <span className={`tag ${preview.failed ? "warn" : "ok"}`}>
                    {preview.failed ? "warnings" : "ready"}
                  </span>
                </div>

                <div className="stat-strip" style={{ marginBottom: 14 }}>
                  <div className="stat-strip-cell">
                    <span>New valid</span>
                    <strong>{preview.valid}</strong>
                  </div>
                  <div className="stat-strip-cell">
                    <span>Updated</span>
                    <strong>{preview.updated || 0}</strong>
                  </div>
                  <div className="stat-strip-cell">
                    <span>Skipped dupes</span>
                    <strong>{preview.skipped_duplicates}</strong>
                  </div>
                  <div className="stat-strip-cell">
                    <span>Failed</span>
                    <strong>{preview.failed}</strong>
                  </div>
                </div>

                {(preview.warnings || []).length > 0 && (
                  <div className="warning-list" style={{ marginBottom: 14 }}>
                    {preview.warnings.map((w: string, i: number) => (
                      <div key={i} className="warning-row">
                        {w}
                      </div>
                    ))}
                  </div>
                )}

                {(preview.preview || []).length > 0 && (
                  <div className="table-scroll" style={{ marginBottom: 14 }}>
                    <table className="editorial-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th className="num">Coding</th>
                          <th className="num">Study</th>
                          <th className="num">Total</th>
                          <th>Feeling</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.preview.slice(0, 5).map((r: any) => (
                          <tr key={r.date}>
                            <td className="mono">{r.date}</td>
                            <td className="num">{fmtHM(r.activities?.Coding || 0)}</td>
                            <td className="num">{fmtHM(r.activities?.Study || 0)}</td>
                            <td className="num">{fmtHM(r.total)}</td>
                            <td>{r.feeling || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <button type="button" className="btn-primary" disabled={busy} onClick={confirmImport}>
                  <CheckCircle2 size={14} /> Confirm transactional import
                </button>
              </div>
            )}
          </div>

          {/* Right column: Database status + backups + exports */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div className="panel-surface">
              <div className="panel-head">
                <div>
                  <h4>Database health</h4>
                  <p>Persistent relational storage.</p>
                </div>
                <Database size={16} style={{ color: "var(--success)" }} />
              </div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 38, lineHeight: 1.05, marginBottom: 4 }}>
                {summary.tracked_days || 0}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 16 }}>
                daily logs · {dq.completeness_pct ?? 0}% complete · {dq.continuity_pct ?? 0}% continuity
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <a className="btn-secondary" href="/api/data/export?format=xlsx" target="_blank" rel="noreferrer">
                  <FileSpreadsheet size={13} /> Export Excel
                </a>
                <a className="btn-secondary" href="/api/data/export?format=csv" target="_blank" rel="noreferrer">
                  <Download size={13} /> Export CSV
                </a>
              </div>
            </div>

            <div className="panel-surface">
              <div className="panel-head">
                <div>
                  <h4>Backup & restore</h4>
                  <p>Download or restore a local SQLite snapshot.</p>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <a className="btn-secondary" href="/api/data/backup" target="_blank" rel="noreferrer">
                  <Download size={13} /> Download backup
                </a>
                <label className="btn-secondary" style={{ cursor: "pointer" }}>
                  Restore .db
                  <input
                    type="file"
                    accept=".db"
                    style={{ display: "none" }}
                    onChange={(e) => handleRestore(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Import History */}
      <section className="section-band">
        <SectionHeader
          chapter="Audit log"
          title="Import history"
          description="Record of every committed Excel or CSV ingestion, including preserved data-quality warnings."
        />
        {importHistory.length ? (
          <div className="table-scroll">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Filename</th>
                  <th>Type</th>
                  <th className="num">Total</th>
                  <th className="num">Imported</th>
                  <th className="num">Skipped</th>
                  <th className="num">Failed</th>
                  <th>Status</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {importHistory.map((h) => (
                  <tr key={h.id}>
                    <td>
                      <strong>{h.filename}</strong>
                      {h.warnings?.length > 0 && (
                        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3 }}>
                          {h.warnings.length} warning(s): {h.warnings[0]}
                        </div>
                      )}
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {h.file_type.toUpperCase()}
                    </td>
                    <td className="num">{h.total_rows}</td>
                    <td className="num">{h.imported_rows}</td>
                    <td className="num">{h.skipped_rows}</td>
                    <td className="num">{h.failed_rows}</td>
                    <td>
                      <span className={`tag ${h.status.includes("warn") ? "warn" : "ok"}`}>
                        {h.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 10.5, color: "var(--muted)", whiteSpace: "nowrap" }}>
                      {String(h.created_at).slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ color: "var(--muted)", fontSize: 12.5 }}>No imports recorded yet.</p>
        )}
      </section>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Menu, Moon, Plus, Sun, X } from "lucide-react";
import { ALL_NAV_ITEMS, Sidebar } from "../components/layout/Sidebar";
import { DayEditorModal } from "../components/modals/DayEditorModal";
import { GoalEditorModal } from "../components/modals/GoalEditorModal";
import { ConfirmDialog } from "../components/ui/Primitives";
import { ActivityAnalyticsView } from "../components/views/ActivityAnalyticsView";
import { DataManagementView } from "../components/views/DataManagementView";
import { GoalsView } from "../components/views/GoalsView";
import { HistoricalView } from "../components/views/HistoricalView";
import { InsightsReportsView } from "../components/views/InsightsReportsView";
import { OverviewView } from "../components/views/OverviewView";
import { ProductivityView } from "../components/views/ProductivityView";
import { SettingsView } from "../components/views/SettingsView";
import { TrackerView } from "../components/views/TrackerView";
import { apiFetch } from "../lib/api";
import { buildQuery, computeRangeForPreset } from "../lib/constants";
import type {
  ActivityCategory,
  DailyLog,
  DashboardSummary,
  DateRange,
  DistributionItem,
  GoalRow,
  ImportHistoryItem,
  InsightItem,
  SectionKey,
  UserSettings,
} from "../lib/types";

const DEFAULT_SETTINGS: UserSettings = {
  theme: "dark",
  date_format: "DD MMM YYYY",
  timezone: "Asia/Kolkata",
  display_name: "Nitish Kumar Bharti",
  registration_no: "12617175",
  course: "MCA",
  daily_limit_minutes: 1440,
  preferences: {},
};

export default function Page() {
  const [section, setSection] = useState<SectionKey>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dark, setDark] = useState(true);

  const [period, setPeriod] = useState("All time");
  const [range, setRange] = useState<DateRange>({ start: "", end: "" });
  const [activityFilter, setActivityFilter] = useState("Coding");

  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [allLatestDate, setAllLatestDate] = useState("");
  const [categories, setCategories] = useState<ActivityCategory[]>([]);
  const [summary, setSummary] = useState<DashboardSummary>({ tracked_days: 0 });
  const [distribution, setDistribution] = useState<DistributionItem[]>([]);
  const [trends, setTrends] = useState<any[]>([]);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [activityData, setActivityData] = useState<any>({});
  const [productivity, setProductivity] = useState<any>({});
  const [historical, setHistorical] = useState<any>({});
  const [correlations, setCorrelations] = useState<any>({});
  const [importHistory, setImportHistory] = useState<ImportHistoryItem[]>([]);
  const [quality, setQuality] = useState<any>({});
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState<DailyLog | null>(null);
  const [goalEditor, setGoalEditor] = useState<{ open: boolean; goal: GoalRow | null }>({ open: false, goal: null });
  const [confirmDelete, setConfirmDelete] = useState<{ kind: "log" | "goal"; id: number; label: string } | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: "success" | "error" } | null>(null);

  const showToast = useCallback((msg: string, kind: "success" | "error" = "success") => {
    setToast({ msg, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Theme initialization & persistence
  useEffect(() => {
    try {
      const saved = localStorage.getItem("mdms-theme");
      if (saved === "light" || saved === "dark") setDark(saved === "dark");
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("mdms-theme", dark ? "dark" : "light");
    } catch {}
  }, [dark]);

  // Escape closes modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditor(null);
        setGoalEditor({ open: false, goal: null });
        setConfirmDelete(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadAll = useCallback(async () => {
    const q = buildQuery(range);
    const actQ = buildQuery(range, { activity: activityFilter });
    try {
      const [
        ls,
        cats,
        sm,
        dist,
        tr,
        ins,
        gl,
        aa,
        pr,
        hi,
        co,
        ih,
        qu,
        st,
      ] = await Promise.all([
        apiFetch<DailyLog[]>(`/api/daily-logs?${q}`),
        apiFetch<ActivityCategory[]>("/api/activities"),
        apiFetch<DashboardSummary>(`/api/dashboard/summary?${q}`),
        apiFetch<DistributionItem[]>(`/api/dashboard/distribution?${q}`),
        apiFetch<any[]>(`/api/dashboard/trends?${q}`),
        apiFetch<{ insights: InsightItem[] }>(`/api/dashboard/insights?${q}`),
        apiFetch<GoalRow[]>("/api/goals"),
        apiFetch<any>(`/api/analytics/activity?${actQ}`),
        apiFetch<any>(`/api/analytics/productivity?${q}`),
        apiFetch<any>(`/api/analytics/historical?${q}`),
        apiFetch<any>(`/api/analytics/correlations?${q}`),
        apiFetch<ImportHistoryItem[]>("/api/data/import-history"),
        apiFetch<any>(`/api/data/quality?${q}`),
        apiFetch<UserSettings>("/api/settings"),
      ]);
      setLogs(ls);
      if (!range.start && !range.end && ls.length) {
        setAllLatestDate(ls[ls.length - 1].date);
      }
      setCategories(cats);
      setSummary(sm);
      setDistribution(dist);
      setTrends(tr);
      setInsights(ins.insights || []);
      setGoals(gl);
      setActivityData(aa);
      setProductivity(pr);
      setHistorical(hi);
      setCorrelations(co);
      setImportHistory(ih);
      setQuality(qu);
      setSettings(st);
    } catch (err: any) {
      showToast(err?.message || "Could not reach the analytics API", "error");
    } finally {
      setLoading(false);
    }
  }, [range, activityFilter, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function handleSelectPeriod(preset: string) {
    setPeriod(preset);
    const latest = allLatestDate || logs[logs.length - 1]?.date || new Date().toISOString().slice(0, 10);
    setRange(computeRangeForPreset(preset, latest));
  }

  function handleSelectSection(next: SectionKey) {
    setSection(next);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  function handleOpenActivity(name: string) {
    setActivityFilter(name);
    handleSelectSection("analytics");
  }

  async function handleSaveLog(form: DailyLog) {
    const { id, total, ...body } = form;
    await apiFetch(`/api/daily-logs${id ? "/" + id : ""}`, {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setEditor(null);
    showToast(id ? `Updated ${form.date}` : `Logged ${form.date}`, "success");
    await loadAll();
  }

  async function handleSaveGoal(body: any, id?: number) {
    await apiFetch(`/api/goals${id ? "/" + id : ""}`, {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setGoalEditor({ open: false, goal: null });
    showToast(id ? "Goal updated" : "Goal created", "success");
    await loadAll();
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.kind === "log") {
        await apiFetch(`/api/daily-logs/${confirmDelete.id}`, { method: "DELETE" });
        showToast(`Deleted ${confirmDelete.label}`, "success");
      } else {
        await apiFetch(`/api/goals/${confirmDelete.id}`, { method: "DELETE" });
        showToast(`Deleted goal "${confirmDelete.label}"`, "success");
      }
      setConfirmDelete(null);
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || "Delete failed", "error");
    }
  }

  const currentNav = ALL_NAV_ITEMS.find((i) => i.key === section) || ALL_NAV_ITEMS[0];

  return (
    <main className={`app-shell${sidebarCollapsed ? " collapsed" : ""}`}>
      <Sidebar
        section={section}
        onSelect={handleSelectSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        settings={settings}
        recordCount={summary.tracked_days || logs.length}
      />

      <section className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Open menu"
            >
              <Menu size={16} />
            </button>
            <div className="topbar-title-block">
              <h1>{currentNav.label}</h1>
              <p>{currentNav.desc}</p>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="date-pill" title="Filter date range across views">
              <CalendarDays size={13} />
              <input
                type="date"
                aria-label="Start date"
                value={range.start}
                onChange={(e) => {
                  setPeriod("Custom");
                  setRange((r) => ({ ...r, start: e.target.value }));
                }}
              />
              <span>–</span>
              <input
                type="date"
                aria-label="End date"
                value={range.end}
                onChange={(e) => {
                  setPeriod("Custom");
                  setRange((r) => ({ ...r, end: e.target.value }));
                }}
              />
              {(range.start || range.end) && (
                <button
                  type="button"
                  onClick={() => {
                    setPeriod("All time");
                    setRange({ start: "", end: "" });
                  }}
                  style={{ border: 0, background: "transparent", color: "var(--muted)", padding: 0, display: "grid" }}
                  aria-label="Clear date range"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle color theme"
              title={dark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {dark ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                setEditor({
                  date: new Date().toISOString().slice(0, 10),
                  activities: {},
                })
              }
            >
              <Plus size={14} />
              <span className="btn-label-hide-mobile">Log day</span>
            </button>
          </div>
        </header>

        <div className="canvas" key={section}>
          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div className="skeleton" style={{ height: 48, width: "52%" }} />
              <div className="skeleton" style={{ height: 140, width: "100%" }} />
              <div className="skeleton" style={{ height: 260, width: "100%" }} />
            </div>
          ) : (
            <>
              {section === "overview" && (
                <OverviewView
                  logs={logs}
                  summary={summary}
                  distribution={distribution}
                  trends={trends}
                  insights={insights}
                  goals={goals}
                  historical={historical}
                  categories={categories}
                  period={period}
                  range={range}
                  dateFormat={settings.date_format}
                  onSelectPeriod={handleSelectPeriod}
                  onEditLog={(l) => setEditor(l)}
                  onNewLogForDate={(iso) => setEditor({ date: iso, activities: {} })}
                  onNavigate={setSection}
                  onOpenActivity={handleOpenActivity}
                />
              )}

              {section === "tracker" && (
                <TrackerView
                  logs={logs}
                  categories={categories}
                  dateFormat={settings.date_format}
                  onAddNew={() => setEditor({ date: new Date().toISOString().slice(0, 10), activities: {} })}
                  onEdit={(l) => setEditor(l)}
                  onDelete={(l) => l.id && setConfirmDelete({ kind: "log", id: l.id, label: l.date })}
                />
              )}

              {section === "analytics" && (
                <ActivityAnalyticsView
                  activity={activityFilter}
                  onSelectActivity={setActivityFilter}
                  data={activityData}
                  logs={logs}
                  categories={categories}
                  dateFormat={settings.date_format}
                  onEditLog={(l) => setEditor(l)}
                  onNewLogForDate={(iso) => setEditor({ date: iso, activities: {} })}
                />
              )}

              {section === "productivity" && (
                <ProductivityView
                  data={productivity}
                  goals={goals}
                  categories={categories}
                  onNavigate={setSection}
                />
              )}

              {section === "historical" && (
                <HistoricalView
                  historical={historical}
                  correlations={correlations}
                  categories={categories}
                  dateFormat={settings.date_format}
                />
              )}

              {section === "goals" && (
                <GoalsView
                  goals={goals}
                  categories={categories}
                  dateFormat={settings.date_format}
                  onCreate={() => setGoalEditor({ open: true, goal: null })}
                  onEdit={(g) => setGoalEditor({ open: true, goal: g })}
                  onDelete={(g) => setConfirmDelete({ kind: "goal", id: g.id, label: g.name })}
                />
              )}

              {section === "insights" && (
                <InsightsReportsView
                  insights={insights}
                  categories={categories}
                  range={range}
                />
              )}

              {section === "data" && (
                <DataManagementView
                  summary={summary}
                  importHistory={importHistory}
                  quality={quality}
                  onImported={loadAll}
                  onToast={showToast}
                />
              )}

              {section === "settings" && (
                <SettingsView
                  settings={settings}
                  categories={categories}
                  dark={dark}
                  onToggleDark={setDark}
                  onSettingsSaved={loadAll}
                  onCategoriesChanged={loadAll}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </div>
      </section>

      {editor && (
        <DayEditorModal
          initial={editor}
          categories={categories}
          dailyLimit={settings.daily_limit_minutes}
          onSave={handleSaveLog}
          onClose={() => setEditor(null)}
        />
      )}

      {goalEditor.open && (
        <GoalEditorModal
          initial={goalEditor.goal}
          categories={categories}
          defaultStartDate={allLatestDate || new Date().toISOString().slice(0, 10)}
          onSave={handleSaveGoal}
          onClose={() => setGoalEditor({ open: false, goal: null })}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={confirmDelete.kind === "log" ? `Delete ${confirmDelete.label}?` : `Delete goal "${confirmDelete.label}"?`}
          message="This action removes the record permanently from the database and recalculates all affected statistics."
          confirmLabel="Delete"
          danger
          onConfirm={handleConfirmDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          <span>{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
            <X size={13} />
          </button>
        </div>
      )}
    </main>
  );
}

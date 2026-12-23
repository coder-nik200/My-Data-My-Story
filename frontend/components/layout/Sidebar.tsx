"use client";

import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  FileSpreadsheet,
  LayoutDashboard,
  Lightbulb,
  PanelLeft,
  Settings,
  Target,
  TrendingUp,
} from "lucide-react";
import type { SectionKey, UserSettings } from "../../lib/types";

export const NAV_GROUPS: {
  label: string;
  items: { label: string; key: SectionKey; icon: any; desc: string }[];
}[] = [
  {
    label: "Observatory",
    items: [
      { label: "Overview", key: "overview", icon: LayoutDashboard, desc: "A closer look at how you spend your time." },
      { label: "Daily Tracker", key: "tracker", icon: CalendarDays, desc: "Log, search, edit, and review every day." },
    ],
  },
  {
    label: "Analysis",
    items: [
      { label: "Activity Analytics", key: "analytics", icon: Activity, desc: "Focused breakdown of each activity category." },
      { label: "Productivity", key: "productivity", icon: TrendingUp, desc: "Consistency, streaks, goals, and subjective ratings." },
      { label: "Historical Analysis", key: "historical", icon: BarChart3, desc: "Narrative report across months, halves, and indices." },
    ],
  },
  {
    label: "Workspace",
    items: [
      { label: "Goals", key: "goals", icon: Target, desc: "Daily, weekly, and monthly duration targets." },
      { label: "Insights & Reports", key: "insights", icon: Lightbulb, desc: "Evidence-backed findings and PDF / Excel exports." },
      { label: "Data Management", key: "data", icon: FileSpreadsheet, desc: "Excel/CSV imports, quality checks, and backups." },
      { label: "Settings", key: "settings", icon: Settings, desc: "Profile, categories, preferences, and account." },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function Sidebar({
  section,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  settings,
  recordCount,
}: {
  section: SectionKey;
  onSelect: (k: SectionKey) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  settings?: UserSettings;
  recordCount: number;
}) {
  const displayName = settings?.display_name || "Personal Workspace";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <>
      <div
        className={`mobile-overlay${mobileOpen ? " show" : ""}`}
        onClick={onCloseMobile}
      />
      <aside className={`sidebar${mobileOpen ? " open" : ""}`} aria-label="Main navigation">
        <div
          className="brand-row"
          onClick={() => {
            if (collapsed) onToggleCollapse();
          }}
          title={collapsed ? "Expand sidebar" : undefined}
        >
          <div className="brand">
            <div className="brand-glyph">M</div>
            <div className="brand-text">
              <strong>My Data</strong>
              <small>MY STORY · S2</small>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse();
            }}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            title={collapsed ? "Expand navigation" : "Collapse navigation"}
          >
            {collapsed ? <PanelLeft size={14} /> : <ChevronLeft size={14} />}
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = section === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`nav-item${active ? " active" : ""}`}
                    onClick={() => {
                      onSelect(item.key);
                      onCloseMobile();
                    }}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={15} strokeWidth={active ? 2 : 1.6} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-profile"
            onClick={() => {
              onSelect("settings");
              onCloseMobile();
            }}
          >
            <div className="avatar-monogram">{initials || "MD"}</div>
            <div className="sidebar-profile-meta">
              <strong>{displayName}</strong>
              <small>{recordCount} days logged</small>
            </div>
          </button>
        </div>
      </aside>
    </>
  );
}

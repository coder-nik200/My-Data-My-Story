export type SectionKey =
  | "overview"
  | "tracker"
  | "analytics"
  | "productivity"
  | "historical"
  | "goals"
  | "insights"
  | "data"
  | "settings";

export interface ActivityCategory {
  id: number;
  name: string;
  description?: string | null;
  color: string;
  icon?: string | null;
  counts_toward_total: boolean;
  active: boolean;
}

export interface DailyLog {
  id?: number;
  date: string;
  activities: Record<string, number>;
  total?: number;
  feeling?: string | null;
  satisfaction?: string | null;
  energy?: string | null;
  classes?: number | null;
  notes?: string | null;
}

export interface GoalRow {
  id: number;
  name: string;
  category: string;
  target_minutes: number;
  period: string;
  start_date: string;
  end_date: string | null;
  active: boolean;
  actual_minutes: number;
  total_actual_minutes?: number;
  completion: number;
  status?: string;
  period_note?: string;
}

export interface StreakInfo {
  current_at_last_record: number;
  longest: number;
  longest_start?: string | null;
  longest_end?: string | null;
  active_days?: number;
}

export interface DashboardSummary {
  tracked_days: number;
  span_days?: number;
  missing_days?: number;
  continuity_pct?: number;
  start_date?: string;
  end_date?: string;
  total_tracked_minutes?: number;
  total_tracked_hours?: number;
  daily_avg_total_minutes?: number;
  total_hours?: Record<string, number>;
  total_minutes?: Record<string, number>;
  daily_avg_minutes?: Record<string, number>;
  most_active_day?: { date: string; minutes: number };
  least_active_day?: { date: string; minutes: number };
  most_time_consuming_activity?: { name: string | null; minutes: number; pct: number };
  coding_streak?: StreakInfo;
  study_streak?: StreakInfo;
  fitness_streak?: StreakInfo;
  tracking_streak?: StreakInfo;
  streaks?: Record<string, StreakInfo>;
}

export interface DistributionItem {
  name: string;
  value: number;
  hours: number;
  pct: number;
  color: string;
}

export interface InsightItem {
  id: string;
  category: string;
  headline: string;
  detail: string;
  metric_value: string;
  comparison_basis: string;
  date_range: string;
  accent: string;
}

export interface ImportHistoryItem {
  id: number;
  filename: string;
  file_type: string;
  total_rows: number;
  imported_rows: number;
  skipped_rows: number;
  failed_rows: number;
  status: string;
  warnings: string[];
  created_at: string;
}

export interface UserSettings {
  theme: string;
  date_format: string;
  timezone: string;
  display_name: string;
  registration_no: string;
  course: string;
  daily_limit_minutes: number;
  preferences: Record<string, any>;
}

export interface MetricDefinition {
  code: string;
  name: string;
  unit: string;
  formula: string;
  inputs: string[];
  interpretation: string;
  limitation: string;
}

export interface DateRange {
  start: string;
  end: string;
}

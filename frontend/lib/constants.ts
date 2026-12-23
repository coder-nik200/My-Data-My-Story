export const ACTIVITY_COLORS: Record<string, string> = {
  Coding: "#4F7CF5",
  Study: "#9E82D9",
  University: "#C99D55",
  Fitness: "#5CA678",
  Sleep: "#6F8CA6",
  Other: "#828791",
};

export const CORE_ACTIVITIES = [
  "Coding",
  "Study",
  "University",
  "Fitness",
  "Sleep",
  "Other",
];

export const FEELING_OPTIONS = ["Excellent", "Good", "Neutral", "Low", "Stressed"];
export const ENERGY_OPTIONS = ["High", "Medium", "Low"];
export const SATISFACTION_OPTIONS = [
  "Very Satisfied",
  "Satisfied",
  "Neutral",
  "Unsatisfied",
  "Very Unsatisfied",
];

export function activityColor(name: string, custom?: Record<string, string>): string {
  return custom?.[name] || ACTIVITY_COLORS[name] || "#828791";
}

export function fmtHM(minutes = 0): string {
  const m = Math.round(Math.max(0, Number(minutes) || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${rem}m`;
  const hStr = h.toLocaleString("en-US");
  if (rem === 0) return `${hStr}h`;
  return `${hStr}h ${rem}m`;
}

export function fmtHours(minutes = 0, decimals = 1): string {
  return `${((Number(minutes) || 0) / 60).toFixed(decimals)}h`;
}

export function fmtShortDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso.slice(0, 10) + "T12:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function fmtFullDate(iso: string, format = "DD MMM YYYY"): string {
  if (!iso) return "—";
  const d = new Date(iso.slice(0, 10) + "T12:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  if (format === "MM/DD/YYYY") {
    return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
  }
  if (format === "YYYY-MM-DD") {
    return iso.slice(0, 10);
  }
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtWeekday(iso: string, short = false): string {
  const d = new Date(iso.slice(0, 10) + "T12:00:00");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { weekday: short ? "short" : "long" });
}

export function computeRangeForPreset(preset: string, latestDate: string): { start: string; end: string } {
  if (preset === "All time" || !latestDate) return { start: "", end: "" };
  const end = new Date(latestDate + "T12:00:00");
  const start = new Date(end);
  if (preset === "Last 7 days") start.setDate(end.getDate() - 6);
  else if (preset === "Last 30 days") start.setDate(end.getDate() - 29);
  else if (preset === "Last 90 days") start.setDate(end.getDate() - 89);
  else if (preset === "Last 6 months") start.setMonth(end.getMonth() - 6);
  else if (preset === "Last 12 months") start.setFullYear(end.getFullYear() - 1);
  return { start: start.toISOString().slice(0, 10), end: latestDate };
}

export function buildQuery(range: { start: string; end: string }, extra?: Record<string, string>): string {
  const params = new URLSearchParams();
  if (range.start) params.set("start", range.start);
  if (range.end) params.set("end", range.end);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v) params.set(k, v);
    }
  }
  return params.toString();
}

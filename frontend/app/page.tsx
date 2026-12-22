"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  Clock3,
  Download,
  FileDown,
  FileSpreadsheet,
  Goal,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Target,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Log = {
  id?: number;
  date: string;
  activities: Record<string, number>;
  total?: number;
  feeling?: string | null;
  satisfaction?: string | null;
  energy?: string | null;
  classes?: number | null;
  notes?: string | null;
};
type GoalRow = {
  id: number;
  name: string;
  category: string;
  target_minutes: number;
  period: string;
  start_date: string;
  end_date: string | null;
  active: boolean;
  actual_minutes: number;
  completion: number;
};

const colors: Record<string, string> = {
  Coding: "#6f79ef",
  Study: "#dbb85f",
  University: "#d96da3",
  Fitness: "#61bea1",
  Sleep: "#7d82ad",
  Other: "#7c86a8",
};
const nav = [
  ["Overview", "overview", LayoutDashboard],
  ["Daily Tracker", "tracker", CalendarDays],
  ["Activity Analytics", "analytics", Activity],
  ["Productivity", "productivity", TrendingUp],
  ["Historical Analysis", "historical", BarChart3],
  ["Goals", "goals", Goal],
  ["Insights & Reports", "insights", Lightbulb],
  ["Data Management", "data", FileSpreadsheet],
  ["Settings", "settings", Settings],
] as const;
const blank: Log = { date: "", activities: {} };
const hm = (m = 0) => `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`;

export default function Page() {
  const [section, setSection] = useState("overview");
  const [logs, setLogs] = useState<Log[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [indices, setIndices] = useState<any>({});
  const [trends, setTrends] = useState<any[]>([]);
  const [distribution, setDistribution] = useState<any[]>([]);
  const [range, setRange] = useState({ start: "", end: "" });
  const [period, setPeriod] = useState("This year");
  const [dark, setDark] = useState(true);
  const [menu, setMenu] = useState(false);
  const [editor, setEditor] = useState<Log | null>(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [goalEditor, setGoalEditor] = useState(false);
  const [activityAnalytics,setActivityAnalytics]=useState<any>({records:[]});
  const [productivity,setProductivity]=useState<any>({});
  const [historical,setHistorical]=useState<any>({months:[],weekday_pattern:[],data_quality:{}});
  const [activityFilter,setActivityFilter]=useState("Coding");
  const [goal, setGoal] = useState({
    name:"",
    category:"Coding",
    target_minutes:120,
    period:"Daily",
    start_date:new Date().toISOString().slice(0,10),
    end_date:"",
  });

  const load = useCallback(async () => {
    const q = new URLSearchParams(Object.entries(range).filter(([, v]) => v));
    try {
      const [ls, sm, ix, tr, dist, gl, aa, pr, hi] = await Promise.all([
        fetch(`/api/daily-logs?${q}`).then((r) => r.json()),
        fetch(`/api/dashboard/summary?${q}`).then((r) => r.json()),
        fetch(`/api/analytics/indices?${q}`).then((r) => r.json()),
        fetch(`/api/dashboard/trends?${q}`).then((r) => r.json()),
        fetch(`/api/dashboard/distribution?${q}`).then((r) => r.json()),
        fetch(`/api/goals`).then((r) => r.json()),
        fetch(`/api/analytics/activity?activity=${encodeURIComponent(activityFilter)}&${q}`).then((r)=>r.json()),
        fetch(`/api/analytics/productivity?${q}`).then((r)=>r.json()),
        fetch(`/api/analytics/historical?${q}`).then((r)=>r.json()),
      ]);
      setLogs(ls);
      setSummary(sm);
      setIndices(ix);
      setTrends(tr);
      setDistribution(dist);
      setGoals(gl);
      setActivityAnalytics(aa);
      setProductivity(pr);
      setHistorical(hi);
    } catch {
      setMessage("Could not reach the analytics API");
    }
  },[range,activityFilter]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("mdms-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const saved=localStorage.getItem("mdms-theme");
    if(saved) setDark(saved==="dark");
  },[]);

  function choosePeriod(p:string){
    setPeriod(p);
    if(p==="All time"){setRange({start:"",end:""});return;}
    const latest=logs.length?logs[logs.length-1].date:"2026-12-04";
    const end=new Date(latest+"T12:00:00");
    let start=new Date(end);
    if(p==="Last 30 days") start.setDate(start.getDate()-29);
    if(p==="Last 6 months") start.setMonth(start.getMonth()-6);
    if(p==="This year") start=new Date(end.getFullYear(),0,1);
    setRange({start:start.toISOString().slice(0,10),end:latest});
  }

  const filtered = useMemo(() => {
    const needle = query.toLowerCase();
    return [...logs]
      .reverse()
      .filter(
        (l) =>
          !needle ||
          l.date.includes(needle) ||
          l.notes?.toLowerCase().includes(needle) ||
          Object.keys(l.activities).some((k) =>
            k.toLowerCase().includes(needle),
          ),
      );
  }, [logs, query]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editor) return;
    const { id, total, ...body } = editor;
    const r = await fetch(`/api/daily-logs${id ? "/" + id : ""}`, {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const x = await r.json().catch(() => ({ detail: "Could not save" }));
      setMessage(typeof x.detail === "string" ? x.detail : "Could not save");
      return;
    }
    setEditor(null);
    setMessage("Day saved successfully");
    await load();
  }
  async function remove(id: number) {
    if (!confirm("Delete this day?")) return;
    await fetch(`/api/daily-logs/${id}`, { method: "DELETE" });
    await load();
  }
  async function saveGoal(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      ...goal,
      end_date: goal.end_date || null,
    };
    const r = await fetch("/api/goals", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      setMessage("Could not create the goal");
      return;
    }
    setGoalEditor(false);
    setMessage("Goal created");
    await load();
  }
  async function importFile(file?: File) {
    if (!file) return;
    const csv = file.name.toLowerCase().endsWith(".csv");
    const previewUrl = csv ? "/api/data/import-csv" : "/api/data/import";
    const previewBody = new FormData();
    previewBody.append("file", file);
    const preview = await fetch(previewUrl, {
      method: "POST",
      body: previewBody,
    }).then((r) => r.json());
    if (preview.detail) {
      setMessage(preview.detail);
      return;
    }
    if (
      confirm(
        `Import ${preview.valid} valid days?\n${preview.skipped_duplicates} duplicates and ${preview.failed} invalid rows.`,
      )
    ) {
      const confirmBody = new FormData();
      confirmBody.append("file", file);
      const r = await fetch(`${previewUrl}?confirm=true`, {
        method: "POST",
        body: confirmBody,
      });
      const result = await r.json();
      setMessage(
        r.ok ? `Imported ${result.valid} days` : "Could not import workbook",
      );
      await load();
    }
  }
  async function restoreDatabase(file?: File) {
    if (!file || !confirm("Restore this database backup? Current local data will be replaced.")) return;
    const body=new FormData(); body.append("file",file);
    const r=await fetch("/api/data/restore",{method:"POST",body});
    setMessage(r.ok?"Database restored":"Could not restore database");
    await load();
  }

  const totalHours: number = summary.total_hours
    ? Object.values(summary.total_hours as Record<string, number>).reduce(
        (a, b) => a + (typeof b === "number" ? b : 0),
        0,
      )
    : 0;
  const coding: number =
    typeof summary.total_hours?.Coding === "number"
      ? summary.total_hours.Coding
      : 0;
  const study: number =
    typeof summary.total_hours?.Study === "number"
      ? summary.total_hours.Study
      : 0;
  const chartData = trends.map((t) => ({ ...t, date: t.date?.slice(5) }));
  const weekdayData = Object.keys(summary.daily_avg_minutes || {}).map((k) => ({
    name: k,
    value: summary.daily_avg_minutes[k] / 60,
  }));

  return (
    <main className="app-shell">
      <aside className={menu ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <span className="brand-mark">
            <TrendingUp size={20} />
          </span>
          <div>
            <b>My Data</b>
            <small>Personal Analytics</small>
          </div>
        </div>
        <nav>
          {nav.map(([label, key, Icon]) => (
            <button
              key={key}
              className={section === key ? "nav-item active" : "nav-item"}
              onClick={() => {
                setSection(key);
                setMenu(false);
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="profile">
          <CircleUserRound size={34} />
          <div>
            <b>Personal workspace</b>
            <small>Local analytics</small>
          </div>
          <ChevronRight size={16} />
        </div>
      </aside>
      <section className="workspace">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            onClick={() => setMenu(!menu)}
          >
            <Menu size={20} />
          </button>
          <div className="page-heading">
            <span>Analytics workspace</span>
            <h1>{nav.find((n) => n[1] === section)?.[0]}</h1>
          </div>
          <div className="top-actions">
            <button className="icon-button" onClick={() => setDark(!dark)}>
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {section === "tracker" && (
              <button
                className="primary"
                onClick={() =>
                  setEditor({
                    ...blank,
                    date: new Date().toISOString().slice(0, 10),
                  })
                }
              >
                <Plus size={16} /> Add record
              </button>
            )}
          </div>
        </header>
        {message && (
          <div className="toast">
            <span>{message}</span>
            <button onClick={() => setMessage("")}>
              <X size={14} />
            </button>
          </div>
        )}

        {section === "overview" && (
          <div className="content">
            <div className="toolbar">
              <div className="period-tabs">
                {["This year", "Last 6 months", "Last 30 days", "All time"].map(
                  (p) => (
                    <button
                      key={p}
                      className={period === p ? "selected" : ""}
                      onClick={() => choosePeriod(p)}
                    >
                      {p}
                    </button>
                  ),
                )}
              </div>
              <div className="date-filter">
                <CalendarDays size={15} />
                <input
                  type="date"
                  value={range.start}
                  onChange={(e) =>
                    setRange({ ...range, start: e.target.value })
                  }
                />
                <span>—</span>
                <input
                  type="date"
                  value={range.end}
                  onChange={(e) => setRange({ ...range, end: e.target.value })}
                />
              </div>
            </div>
            <section className="editorial-intro">
              <div>
                <p className="eyebrow">Personal observatory · {period}</p>
                <h2>Your time, in perspective.</h2>
                <p className="observation">
                  {summary.tracked_days
                    ? `${summary.tracked_days} days recorded with ${summary.continuity_pct || 0}% date continuity.`
                    : "No records in this period."}
                </p>
              </div>
              <time>{range.end || logs.at(-1)?.date || "All dates"}</time>
            </section>

            <section className="hero-metrics" aria-label="Hero statistics">
              <div className="hero-primary">
                <span>Total tracked</span>
                <strong>{totalHours.toFixed(1)}<small> hours</small></strong>
                <p>Across {summary.tracked_days || 0} recorded days</p>
              </div>
              <div className="hero-secondary">
                <span>Daily average</span>
                <strong>{summary.tracked_days ? (totalHours*60/summary.tracked_days/60).toFixed(1) : "0"}<small> hours</small></strong>
                <p>Tracked time per day</p>
              </div>
              <div className="hero-secondary">
                <span>Coding</span>
                <strong>{coding.toFixed(1)}<small> hours</small></strong>
                <p>{summary.coding_streak?.current_at_last_record || 0}-day current streak</p>
              </div>
              <div className="hero-secondary">
                <span>Studying</span>
                <strong>{study.toFixed(1)}<small> hours</small></strong>
                <p>{summary.study_streak?.longest || 0}-day longest streak</p>
              </div>
            </section>
            {distribution.length > 0 && (
              <section className="composition" aria-label="Activity distribution">
                <header>
                  <div><p className="eyebrow">Where your time went</p><h3>Activity composition</h3></div>
                  <strong>{hm(distribution.reduce((a,d)=>a+d.value,0))}</strong>
                </header>
                <div className="composition-bar" title="Proportional activity distribution">
                  {distribution.map(d=>{
                    const total=distribution.reduce((a,x)=>a+x.value,0);
                    return <i key={d.name} title={`${d.name}: ${hm(d.value)} (${Math.round(d.value/total*100)}%)`} style={{width:`${d.value/total*100}%`,background:colors[d.name]||"#8e98b8"}}/>
                  })}
                </div>
                <div className="composition-list">
                  {distribution.map(d=>{
                    const total=distribution.reduce((a,x)=>a+x.value,0);
                    return <div key={d.name}><i style={{background:colors[d.name]||"#8e98b8"}}/><span>{d.name}</span><strong>{hm(d.value)}</strong><small>{Math.round(d.value/total*100)}%</small></div>
                  })}
                </div>
              </section>
            )}
            <div className="dashboard-grid">
              <ChartCard
                title="Activity trends"
                subtitle="Daily time allocation"
              >
                {trends.length ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <AreaChart data={chartData}>
                      <defs>
                        <linearGradient id="code" x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="5%"
                            stopColor="#6f79ef"
                            stopOpacity={0.35}
                          />
                          <stop
                            offset="95%"
                            stopColor="#6f79ef"
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: "var(--muted)", fontSize: 11 }}
                      />
                      <YAxis
                        tickFormatter={(v) => `${Math.round(v / 60)}h`}
                        tick={{ fill: "var(--muted)", fontSize: 11 }}
                      />
                      <Tooltip content={<ChartTip />} />
                      <Area
                        type="monotone"
                        dataKey="Coding"
                        stroke="#6f79ef"
                        fill="url(#code)"
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="Study"
                        stroke="#dbb85f"
                        fill="transparent"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty
                    icon={BarChart3}
                    text="Add records or import an Excel workbook to see trends"
                  />
                )}
              </ChartCard>
              <ChartCard
                title="Consistency"
                subtitle="Daily tracked time"
              >
                {logs.length ? <Heatmap logs={logs}/> : <Empty icon={Target} text="No consistency data yet"/>}
              </ChartCard>
              <ChartCard
                title="Recent records"
                subtitle="Latest daily activity"
                wide
              >
                {filtered.length ? (
                  <div className="record-list">
                    {filtered.slice(0, 5).map((l) => (
                      <button
                        key={l.id}
                        className="record-row"
                        onClick={() => setEditor(l)}
                      >
                        <span className="record-date">
                          <b>
                            {new Date(l.date + "T12:00:00").toLocaleDateString(
                              "en",
                              { month: "short", day: "numeric" },
                            )}
                          </b>
                          <small>
                            {new Date(l.date + "T12:00:00").toLocaleDateString(
                              "en",
                              { weekday: "long" },
                            )}
                          </small>
                        </span>
                        <span className="activity-bar">
                          {Object.entries(l.activities).map(([k, v]) => (
                            <i
                              key={k}
                              title={k}
                              style={{
                                flex: v,
                                background: colors[k] || "#7c86a8",
                              }}
                            />
                          ))}
                        </span>
                        <b className="record-total">{hm(l.total)}</b>
                        <ChevronRight size={16} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <Empty
                    icon={CalendarDays}
                    text="No daily records in this range"
                  />
                )}
              </ChartCard>
              <ChartCard title="Goal progress" subtitle="Current targets">
                {goals.length ? (
                  <div className="goal-list">
                    {goals.slice(0, 4).map((g) => (
                      <div className="goal-row" key={g.id}>
                        <span>
                          <b>{g.name}</b>
                          <small>
                            {g.category} · {g.period}
                          </small>
                        </span>
                        <span className="goal-value">
                          {g.actual_minutes / 60 >= 1
                            ? `${(g.actual_minutes / 60).toFixed(1)}h`
                            : `${g.actual_minutes}m`}{" "}
                          /{" "}
                          {g.target_minutes / 60 >= 1
                            ? `${g.target_minutes / 60}h`
                            : `${g.target_minutes}m`}
                        </span>
                        <div className="progress">
                          <i
                            style={{ width: `${Math.min(g.completion, 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty
                    icon={Goal}
                    text="Create a goal to start tracking progress"
                  />
                )}
              </ChartCard>
            </div>
          </div>
        )}

        {section === "tracker" && (
          <div className="content">
            <div className="toolbar">
              <div className="search">
                <Search size={16} />
                <input
                  placeholder="Search dates or activities"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="date-filter">
                <input
                  type="date"
                  value={range.start}
                  onChange={(e) =>
                    setRange({ ...range, start: e.target.value })
                  }
                />
                <span>—</span>
                <input
                  type="date"
                  value={range.end}
                  onChange={(e) => setRange({ ...range, end: e.target.value })}
                />
              </div>
            </div>
            <div className="table-card">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Activities</th>
                    <th>Total</th>
                    <th>Feeling</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <b>{l.date}</b>
                      </td>
                      <td>
                        <div className="mini-bars">
                          {Object.entries(l.activities).map(([k, v]) => (
                            <span key={k}>
                              <i
                                style={{ background: colors[k] || "#7c86a8" }}
                              />{" "}
                              {k} {hm(v)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>{hm(l.total)}</td>
                      <td>{l.feeling || "—"}</td>
                      <td>
                        <button
                          className="table-action"
                          onClick={() => setEditor(l)}
                        >
                          Edit
                        </button>
                        <button
                          className="table-action danger"
                          onClick={() => l.id && remove(l.id)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!filtered.length && (
                <Empty icon={CalendarDays} text="No records match this view" />
              )}
            </div>
          </div>
        )}

        {section === "analytics" && (
          <div className="content">
            <div className="toolbar">
              <div className="period-tabs">
                {Object.keys(colors).map((name)=><button key={name} className={activityFilter===name?"selected":""} onClick={()=>setActivityFilter(name)}>{name}</button>)}
              </div>
            </div>
            <section className="hero-metrics">
              <div className="hero-primary"><span>{activityFilter} total</span><strong>{(activityAnalytics.total_minutes/60||0).toFixed(1)}<small> hours</small></strong><p>{activityAnalytics.active_days||0} active days</p></div>
              <div className="hero-secondary"><span>Daily average</span><strong>{(activityAnalytics.average_minutes/60||0).toFixed(1)}<small> hours</small></strong><p>Across selected records</p></div>
              <div className="hero-secondary"><span>Active-day average</span><strong>{(activityAnalytics.active_day_average/60||0).toFixed(1)}<small> hours</small></strong><p>On days when active</p></div>
              <div className="hero-secondary"><span>Consistency</span><strong>{activityAnalytics.consistency_pct||0}<small> %</small></strong><p>{activityAnalytics.maximum_minutes||0} minutes maximum</p></div>
            </section>
            <ChartCard title={`${activityFilter} over time`} subtitle="Daily duration in minutes" wide>
              {activityAnalytics.records?.length?<ResponsiveContainer width="100%" height={340}><AreaChart data={activityAnalytics.records.map((r:any)=>({...r,date:r.date.slice(5)}))}><CartesianGrid stroke="var(--border)" vertical={false}/><XAxis dataKey="date" tick={{fill:"var(--muted)",fontSize:10}}/><YAxis tickFormatter={(v)=>`${Math.round(v/60)}h`} tick={{fill:"var(--muted)",fontSize:10}}/><Tooltip content={<ChartTip/>}/><Area type="monotone" dataKey="minutes" stroke={colors[activityFilter]} fill={colors[activityFilter]} fillOpacity={.09} strokeWidth={2}/></AreaChart></ResponsiveContainer>:<Empty icon={Activity} text="No activity records available"/>}
            </ChartCard>
          </div>
        )}

        {section === "productivity" && (
          <div className="content">
            <section className="hero-metrics">
              <div className="hero-primary"><span>Tracked average</span><strong>{((productivity.average_tracked_minutes||0)/60).toFixed(1)}<small> hours</small></strong><p>Per recorded day</p></div>
              <div className="hero-secondary"><span>Coding consistency</span><strong>{productivity.coding_consistency||0}<small> %</small></strong><p>{productivity.coding_streak?.longest||0}-day longest streak</p></div>
              <div className="hero-secondary"><span>Study consistency</span><strong>{productivity.study_consistency||0}<small> %</small></strong><p>{productivity.study_streak?.longest||0}-day longest streak</p></div>
              <div className="hero-secondary"><span>Active goals</span><strong>{productivity.goals?.filter((g:any)=>g.active).length||0}</strong><p>Persistent targets</p></div>
            </section>
            <ChartCard title="Goal progress" subtitle="Actual versus target" wide>
              {goals.length?<div className="goal-list" style={{padding:"8px 0"}}>{goals.map((g)=><div className="goal-row" key={g.id}><span><b>{g.name}</b><small>{g.category} · {g.period}</small></span><span className="goal-value">{g.completion}%</span><div className="progress"><i style={{width:`${Math.min(g.completion,100)}%`}}/></div></div>)}</div>:<Empty icon={Target} text="No goals created"/>}
            </ChartCard>
          </div>
        )}

        {section === "historical" && (
          <div className="content">
            <section className="hero-metrics">
              <div className="hero-primary"><span>Historical coverage</span><strong>{historical.data_quality?.tracked_days||0}</strong><p>recorded days</p></div>
              <div className="hero-secondary"><span>Continuity</span><strong>{historical.data_quality?.continuity_pct||0}<small> %</small></strong><p>Selected span coverage</p></div>
              <div className="hero-secondary"><span>Missing dates</span><strong>{historical.data_quality?.missing_dates?.length||0}</strong><p>Detected gaps</p></div>
              <div className="hero-secondary"><span>Outliers</span><strong>{historical.data_quality?.outliers?.length||0}</strong><p>Z-score |3|</p></div>
            </section>
            <div className="dashboard-grid">
              <ChartCard title="Month-by-month" subtitle="Tracked time by month" wide>
                {historical.months?.length?<ResponsiveContainer width="100%" height={320}><BarChart data={historical.months.map((m:any)=>({...m,hours:m.tracked_minutes/60}))}><CartesianGrid stroke="var(--border)" vertical={false}/><XAxis dataKey="month" tick={{fill:"var(--muted)",fontSize:10}}/><YAxis tickFormatter={(v)=>`${Math.round(v)}h`} tick={{fill:"var(--muted)",fontSize:10}}/><Tooltip/><Bar dataKey="hours" fill="#6475d8" radius={[3,3,0,0]}/></BarChart></ResponsiveContainer>:<Empty icon={BarChart3} text="No historical months"/>}
              </ChartCard>
              <ChartCard title="Weekday pattern" subtitle="Average total tracked time" wide>
                {historical.weekday_pattern?.length?<ResponsiveContainer width="100%" height={260}><BarChart data={historical.weekday_pattern.map((d:any)=>({...d,hours:d.average_minutes/60}))}><CartesianGrid stroke="var(--border)" vertical={false}/><XAxis dataKey="day" tick={{fill:"var(--muted)",fontSize:10}}/><YAxis tickFormatter={(v)=>`${Math.round(v)}h`} tick={{fill:"var(--muted)",fontSize:10}}/><Tooltip/><Bar dataKey="hours" fill="#66a77d" radius={[3,3,0,0]}/></BarChart></ResponsiveContainer>:<Empty icon={CalendarDays} text="No weekday records"/>}
              </ChartCard>
            </div>
          </div>
        )}

        {section === "goals" && (
          <div className="content">
            <div className="section-actions">
              <h2>Active goals</h2>
              <button
                className="primary"
                onClick={() => setGoalEditor(true)}
              >
                <Plus size={16} /> New goal
              </button>
            </div>
            <div className="goals-grid">
              {goals.map((g) => (
                <div className="goal-card" key={g.id}>
                  <div>
                    <span className="goal-icon">
                      <Target size={18} />
                    </span>
                    <b>{g.name}</b>
                  </div>
                  <h3>
                    {g.actual_minutes / 60 >= 1
                      ? `${(g.actual_minutes / 60).toFixed(1)}h`
                      : `${g.actual_minutes}m`}{" "}
                    <small>
                      of{" "}
                      {g.target_minutes / 60 >= 1
                        ? `${g.target_minutes / 60}h`
                        : `${g.target_minutes}m`}
                    </small>
                  </h3>
                  <div className="progress large">
                    <i style={{ width: `${Math.min(g.completion, 100)}%` }} />
                  </div>
                  <small>
                    {g.completion}% complete · {g.period}
                  </small>
                  <button
                    className="table-action danger"
                    onClick={async()=>{
                      if(confirm(`Delete "${g.name}"?`)){
                        await fetch(`/api/goals/${g.id}`,{method:"DELETE"});
                        await load();
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
            {!goals.length && (
              <Empty icon={Goal} text="No goals have been created" />
            )}
          </div>
        )}

        {section === "insights" && (
          <div className="content">
            <div className="insight-grid">
              <Insight
                title="Tracking consistency"
                text={
                  summary.continuity_pct != null
                    ? `Records cover ${summary.continuity_pct}% of the selected date span.`
                    : "No sufficient observations for a consistency insight."
                }
              />
              <Insight
                title="Most tracked activity"
                text={
                  distribution[0]
                    ? `${distribution[0].name} accounts for ${hm(distribution[0].value)} of tracked time.`
                    : "No activity distribution available."
                }
              />
              <Insight
                title="Data coverage"
                text={`${summary.tracked_days || 0} valid days have been recorded${summary.missing_days != null ? `, with ${summary.missing_days} missing dates in the detected span` : "."}`}
              />
            </div>
            <div className="report-row">
              <h2>Reports</h2>
              <div>
                <button
                  className="secondary"
                  onClick={() =>
                    window.open("/api/data/export?format=csv", "_blank")
                  }
                >
                  <Download size={16} /> Export CSV
                </button>
                <button
                  className="secondary"
                  onClick={() =>
                    window.open("/api/data/export?format=xlsx", "_blank")
                  }
                >
                  <FileDown size={16} /> Export Excel
                </button>
                <button
                  className="secondary"
                  onClick={() =>
                    window.open("/api/reports/summary?format=pdf", "_blank")
                  }
                >
                  <Download size={16} /> Download PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {section === "data" && (
          <div className="content">
            <div className="data-grid">
              <ChartCard title="Import workbook" subtitle="Excel or CSV">
                <label className="upload-box">
                  <Upload size={28} />
                  <b>Drop or choose a file</b>
                  <span>Supports .xlsx and .csv</span>
                  <input
                    type="file"
                    accept=".xlsx,.csv"
                    onChange={(e) => importFile(e.target.files?.[0])}
                  />
                </label>
              </ChartCard>
              <ChartCard
                title="Database status"
                subtitle="Local persistent records"
              >
                <div className="data-status">
                  <b>{summary.tracked_days || 0}</b>
                  <span>daily records</span>
                  <hr />
                  <span>
                    <i /> Database connected
                  </span>
                  <div style={{display:"flex",gap:"8px",marginTop:"14px"}}>
                    <button className="secondary" onClick={()=>window.open("/api/data/backup","_blank")}><Download size={15}/> Backup</button>
                    <label className="secondary" style={{cursor:"pointer"}}>
                      Restore
                      <input type="file" accept=".db" style={{display:"none"}} onChange={e=>restoreDatabase(e.target.files?.[0])}/>
                    </label>
                  </div>
                </div>
              </ChartCard>
            </div>
          </div>
        )}

        {section === "settings" && (
          <div className="content">
            <ChartCard
              title="Preferences"
              subtitle="Personal workspace settings"
              wide
            >
              <div className="settings-grid">
                <label>
                  Theme
                  <select
                    value={dark ? "dark" : "light"}
                    onChange={(e) => setDark(e.target.value === "dark")}
                  >
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                  </select>
                </label>
                <label>
                  Timezone
                  <select>
                    <option>Asia/Kolkata</option>
                    <option>UTC</option>
                  </select>
                </label>
                <label>
                  Date format
                  <select>
                    <option>DD MMM YYYY</option>
                    <option>MM/DD/YYYY</option>
                  </select>
                </label>
              </div>
            </ChartCard>
          </div>
        )}
      </section>

      {goalEditor && (
        <div className="modal-backdrop" onMouseDown={(e)=>{if(e.target===e.currentTarget)setGoalEditor(false)}}>
          <form className="modal" onSubmit={saveGoal}>
            <div className="modal-head">
              <div><small>New target</small><h2>Create goal</h2></div>
              <button type="button" className="icon-button" onClick={()=>setGoalEditor(false)}><X size={18}/></button>
            </div>
            <div className="form-grid">
              <label>Goal name<input required value={goal.name} onChange={e=>setGoal({...goal,name:e.target.value})}/></label>
              <label>Activity<select value={goal.category} onChange={e=>setGoal({...goal,category:e.target.value})}>{Object.keys(colors).map(k=><option key={k}>{k}</option>)}</select></label>
              <label>Target (minutes)<input type="number" min="1" required value={goal.target_minutes} onChange={e=>setGoal({...goal,target_minutes:+e.target.value})}/></label>
              <label>Period<select value={goal.period} onChange={e=>setGoal({...goal,period:e.target.value})}><option>Daily</option><option>Weekly</option><option>Monthly</option></select></label>
              <label>Start date<input type="date" required value={goal.start_date} onChange={e=>setGoal({...goal,start_date:e.target.value})}/></label>
              <label>End date<input type="date" value={goal.end_date} onChange={e=>setGoal({...goal,end_date:e.target.value})}/></label>
            </div>
            <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setGoalEditor(false)}>Cancel</button><button className="primary">Create goal</button></div>
          </form>
        </div>
      )}

      {editor && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditor(null);
          }}
        >
          <form className="modal" onSubmit={save}>
            <div className="modal-head">
              <div>
                <small>{editor.id ? "Update record" : "New record"}</small>
                <h2>{editor.id ? "Edit day" : "Daily activity"}</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setEditor(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="form-grid">
              <label>
                Date
                <input
                  type="date"
                  required
                  value={editor.date}
                  onChange={(e) =>
                    setEditor({ ...editor, date: e.target.value })
                  }
                />
              </label>
              {Object.keys(colors).map((k) => (
                <label key={k}>
                  {k}
                  <div className="input-unit">
                    <input
                      type="number"
                      min="0"
                      max="1440"
                      value={editor.activities[k] ?? ""}
                      onChange={(e) => {
                        const a = { ...editor.activities };
                        if (e.target.value === "") delete a[k];
                        else a[k] = +e.target.value;
                        setEditor({ ...editor, activities: a });
                      }}
                    />
                    <span>min</span>
                  </div>
                </label>
              ))}
            </div>
            <div className="form-grid three">
              <label>
                Feeling
                <select
                  value={editor.feeling || ""}
                  onChange={(e) =>
                    setEditor({ ...editor, feeling: e.target.value || null })
                  }
                >
                  <option value="">Not recorded</option>
                  {["Excellent", "Good", "Neutral", "Low", "Stressed"].map(
                    (x) => (
                      <option key={x}>{x}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Energy
                <select
                  value={editor.energy || ""}
                  onChange={(e) =>
                    setEditor({ ...editor, energy: e.target.value || null })
                  }
                >
                  <option value="">Not recorded</option>
                  {["High", "Medium", "Low"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Satisfaction
                <select
                  value={editor.satisfaction || ""}
                  onChange={(e) =>
                    setEditor({
                      ...editor,
                      satisfaction: e.target.value || null,
                    })
                  }
                >
                  <option value="">Not recorded</option>
                  {[
                    "Very Satisfied",
                    "Satisfied",
                    "Neutral",
                    "Unsatisfied",
                    "Very Unsatisfied",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Notes
              <textarea
                value={editor.notes || ""}
                onChange={(e) =>
                  setEditor({ ...editor, notes: e.target.value })
                }
              />
            </label>
            <div className="duration-summary">
              <span>
                <small>Tracked</small>
                <b>
                  {hm(
                    Object.values(editor.activities).reduce((a, v) => a + v, 0),
                  )}
                </b>
              </span>
              <span>
                <small>Untracked</small>
                <b>
                  {hm(
                    1440 -
                      Object.values(editor.activities).reduce(
                        (a, v) => a + v,
                        0,
                      ),
                  )}
                </b>
              </span>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setEditor(null)}
              >
                Cancel
              </button>
              <button className="primary">Save day</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

function Kpi({
  label,
  value,
  detail,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: any;
  tone: string;
}) {
  return (
    <div className="kpi-card">
      <div className={`kpi-icon ${tone}`}>
        <Icon size={19} />
      </div>
      <div>
        <small>{label}</small>
        <h3>{value}</h3>
        <span>{detail}</span>
      </div>
    </div>
  );
}
function ChartCard({
  title,
  subtitle,
  wide = false,
  children,
}: {
  title: string;
  subtitle: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <article className={wide ? "chart-card wide" : "chart-card"}>
      <header>
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <button className="icon-button">
          <ChevronDown size={15} />
        </button>
      </header>
      {children}
    </article>
  );
}
function Empty({ icon: Icon, text }: { icon: any; text: string }) {
  return (
    <div className="empty">
      <Icon size={24} />
      <p>{text}</p>
    </div>
  );
}
function Insight({ title, text }: { title: string; text: string }) {
  return (
    <article className="insight-card">
      <span>
        <Lightbulb size={18} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </article>
  );
}
function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <small>{label}</small>
      {payload.map((p: any) => (
        <b key={p.dataKey} style={{ color: p.color }}>
          {p.dataKey}: {hm(p.value)}
        </b>
      ))}
    </div>
  );
}

function Heatmap({ logs }: { logs: Log[] }) {
  const map = new Map(logs.map((l) => [l.date, l.total || 0]));
  const dates = [...map.keys()].sort();
  if (!dates.length) return null;
  const end = new Date(dates.at(-1) + "T12:00:00");
  const start = new Date(end);
  start.setDate(end.getDate() - 83);
  const cells: React.ReactNode[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    const total = map.get(key) || 0;
    const level = total === 0 ? 0 : total < 600 ? 1 : total < 1200 ? 2 : 3;
    cells.push(
      <button
        key={key}
        className={`heat-cell level-${level}`}
        title={`${key}: ${hm(total)} tracked`}
        aria-label={`${key}: ${hm(total)} tracked`}
      />,
    );
  }
  return (
    <div className="heatmap-wrap">
      <div className="heatmap">{cells}</div>
      <div className="heatmap-legend">
        <span>Less</span>
        {[0, 1, 2, 3].map((n) => <i key={n} className={`level-${n}`} />)}
        <span>More</span>
      </div>
    </div>
  );
}

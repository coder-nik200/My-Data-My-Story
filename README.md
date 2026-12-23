# My Data, My Story — Personal Analytics Observatory

*A closer look at how I spend my time.*

An editorial, database-driven full-stack personal analytics platform that transforms historical daily activity logs (`12617175.xlsx`) and ongoing daily tracking into an interactive observatory — extending **My Data, My Story — Season 2**.

---

## Visual & Design Direction

- **Editorial Swiss typography**: **Instrument Serif** display headlines, **Inter** UI text, and **IBM Plex Mono** with `tabular-nums` for every metric and timestamp.
- **Restrained dual themes**: Almost-black charcoal dark mode (`#101114`) by default and warm newsprint light mode (`#F7F7F3`).
- **Consistent activity palette**: Coding (`#4F7CF5`), Study (`#9E82D9`), University (`#C99D55`), Fitness (`#5CA678`), Sleep (`#6F8CA6`), Other (`#828791`).
- **Hairline rules & asymmetrical grids** inspired by data journalism (*The New York Times*, *Financial Times*, *The Pudding*, *Linear*) instead of repetitive generic card boxes.

---

## Features & Pages

1. **Overview Dashboard** — Editorial intro, asymmetrical hero statistics, interactive proportional activity composition bar, multi-series daily timeline (with clickable drill-down), GitHub-inspired consistency calendar heatmap, monthly & weekday/weekend comparisons, data-backed annotations, recent logs feed, and live goal progress.
2. **Daily Tracker** — Searchable, filterable, sortable, paginated daily ledger with intuitive hours+minutes entry, inline custom activities, live 24-hour allocation bar, mood/energy/satisfaction/classes/notes, and delete confirmation.
3. **Activity Analytics** — Dynamic per-activity deep dive with instant switcher, descriptive stats (mean, active-day mean, median, std, p25/p90, weekly/monthly averages, period-over-period delta), daily trend with 7-day rolling average, monthly/weekday charts, and activity-specific heatmap.
4. **Productivity** — Transparent scoring model strictly separating **time spent**, **consistency**, **goal attainment**, and **subjective satisfaction/feeling/energy** (never equating longer hours with better productivity).
5. **Historical Analysis** — Narrative 7-chapter data-journalism report covering month-by-month trajectory, first-half vs. second-half shift, weekday rhythm, preserved **Season 2 indices** (`TPI`, `AAI`, `PhAI`, `SRI`, `ABI`, `TUI`, `EI`, `DCI`, `PAI`) with formulas & limitations, Pearson correlation matrix (with `n` and non-causation note), and data-quality audit.
6. **Goals** — Daily, Weekly, and Monthly targets with period-aware progress calculation, create/edit/delete, and automatic recalculation on every log change.
7. **Insights & Reports** — Filterable evidence-backed observations plus Daily, Weekly, Monthly, Six-Month, Activity, and Custom report previews with **typeset ReportLab PDF**, styled **Excel (`.xlsx`)**, and **CSV** exports.
8. **Data Management** — Two-step transactional Excel/CSV importer (Inspect sheet/columns/metadata → Preview counts, duplicates & warnings → Atomic Commit), import history audit log, data-quality checks, filtered exports, and SQLite backup/restore.
9. **Settings** — Profile metadata, persisted theme/date format/timezone/daily limit, Activity Category Manager, and local account authentication (`scrypt` password hashing + signed `HttpOnly` session cookies).

---

## Real Dataset Audit (`12617175.xlsx`)

| Property | Finding |
| --- | --- |
| Owner | Nitish Kumar Bharti (`12617175`, MCA) |
| Source sheet | `Daily Log` (header row 5; 14 columns) |
| Records imported | **112 valid days** (`2026-08-13` to `2026-12-04`, 114-day span) |
| Data Continuity Index (DCI) | **98.2%** (only 2 missing dates: `2026-08-15`, `2026-09-04`) |
| Preserved anomaly #1 | Row 50: corrupted Excel date serial (`6686401`) safely inferred as `2026-09-28` from adjacent records with explicit warning |
| Preserved anomaly #2 | Row 106 (`2026-11-23`): `200` classes attended & `4 min` class duration (likely swapped; preserved verbatim and flagged in Data Quality) |
| Preserved anomaly #3 | Row 21 (`2026-08-29`): `0 min` Sleep & `1105 min` Coding (*"Hackathon night… fully enjoyable…"*) |

Original workbook values are **never silently modified** and the `.xlsx` file remains untouched.

---

## Technology Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Recharts, Lucide React, custom CSS design tokens
- **Backend**: FastAPI, SQLAlchemy 2, Pydantic 2, Pandas, NumPy, OpenPyXL, ReportLab
- **Database**: SQLite (local default, pre-seeded from `12617175.xlsx`) or PostgreSQL via `DATABASE_URL`
- **Testing**: `pytest` + `httpx` TestClient (backend), `next build` TypeScript/production check (frontend)

---

## API Overview

| Group | Endpoints |
| --- | --- |
| Health & Settings | `GET /api/health`, `GET/PUT /api/settings` |
| Auth | `POST /api/auth/{register,login,logout}`, `GET /api/auth/me` |
| Daily Logs | `GET/POST /api/daily-logs`, `GET/PUT/DELETE /api/daily-logs/{id}` |
| Categories | `GET/POST /api/activities`, `PUT/DELETE /api/activities/{id}` |
| Dashboard | `GET /api/dashboard/{summary,trends,distribution,insights}` |
| Analytics | `GET /api/analytics/{indices,activity,productivity,historical,consistency,correlations}` |
| Goals | `GET/POST /api/goals`, `PUT/DELETE /api/goals/{id}` |
| Reports & Exports | `GET /api/reports/{summary,weekly,monthly,export}` (JSON / PDF / XLSX / CSV) |
| Data Management | `POST /api/data/{inspect,import,import-csv,restore}`, `GET /api/data/{import-history,quality,export,backup}` |

---

## Local Development

```bash
# 1. Backend (port 8000)
cd backend
./.venv/bin/python -m uvicorn app:app --reload --port 8000

# 2. Frontend (port 3000)
cd frontend
npm run dev
```

Open **http://localhost:3000**. Next.js proxies `/api/*` to `API_URL` (default `http://localhost:8000`).

---

## Testing

```bash
# Backend integration & formula tests
cd backend && ./.venv/bin/pytest -v

# Frontend production & type build
cd frontend && npm run build
```

---

## Deployment

- **Docker Compose (PostgreSQL + FastAPI + Next.js)**:
  ```bash
  docker compose up --build
  ```
- **Vercel + Render/Railway**:
  - Deploy `frontend/` to Vercel with `API_URL` set to your backend URL.
  - Deploy `backend/` with `DATABASE_URL` (PostgreSQL), `FRONTEND_URL` (CORS origin), and a strong `SECRET_KEY`.

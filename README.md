# My Data, My Story

A full-stack personal activity analytics platform for importing historical Excel data,
tracking daily habits, analyzing productivity, managing goals, and exporting reports.

## Features

- Daily activity CRUD with date, duration, mood, energy, satisfaction, and notes
- Excel and CSV import with duplicate and invalid-row handling
- CSV and Excel export plus PDF report generation
- Dashboard KPIs, trends, distributions, streaks, and continuity metrics
- Activity analytics, historical views, goal management, and insights
- SQLite local database or PostgreSQL through `DATABASE_URL`
- Responsive dark/light interface
- SQLite backup and restore for local deployments

## Stack

- Next.js 15, React 19, TypeScript, Recharts
- FastAPI, SQLAlchemy, Pydantic
- Pandas, NumPy, OpenPyXL, ReportLab
- SQLite locally; PostgreSQL supported as a SQLAlchemy URL

## Local Development

```bash
# Backend
cd backend
python3 -m pip install -r requirements.txt
python3 -m uvicorn app:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. The Next.js server proxies `/api` to
`http://localhost:8000` unless `API_URL` is set.

## Importing the Workbook

Use Data Management in the application or call the API:

```bash
curl -F "file=@/path/to/workbook.xlsx" \
  http://localhost:8000/api/data/import

curl -F "file=@/path/to/workbook.xlsx" \
  "http://localhost:8000/api/data/import?confirm=true"
```

The importer expects a `Daily Log` sheet with headers on row 5. It infers one
missing date only when its neighboring dates allow a safe next-day inference.
Warnings are returned and valid historical values are preserved.

## Environment

Copy `.env.example` and configure:

- `DATABASE_URL`: SQLAlchemy SQLite/PostgreSQL URL
- `API_URL`: backend URL used by Next.js
- `FRONTEND_URL`: permitted frontend origin

## Testing

```bash
cd backend
pytest -q
cd ../frontend
npm run build
```

## Docker

```bash
docker compose up --build
```

The frontend is exposed on port 3000 and the backend on port 8000.

## API Health

```bash
curl http://localhost:8000/api/health
```

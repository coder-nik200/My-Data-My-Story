# My Data, My Story: backend (module 1)
    pip install -r requirements.txt
    uvicorn app:app --reload      # open http://localhost:8000/docs
In /docs, run POST /api/data/import (preview), then again with confirm=true.
Set DATABASE_URL=postgresql://... for PostgreSQL (tested on SQLite only).
Test: XLSX=/path/to/12617175.xlsx pytest -s
No login yet: run locally only.
Next: Next.js frontend, goals, analytics, reports/exports, auth, Alembic.

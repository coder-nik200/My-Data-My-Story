import datetime as dt
import os
import tempfile

import pandas as pd

os.environ["DATABASE_URL"] = "sqlite:///test.db"
if os.path.exists("test.db"):
    os.remove("test.db")

from fastapi.testclient import TestClient  # noqa: E402
from app import app  # noqa: E402

c = TestClient(app)


def _make_workbook(days: int = 20):
    fixture = tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False)
    fixture.close()
    cols = [
        "Date",
        "Sleep (min)",
        "Fitness (min)",
        "Study (min)",
        "Coding (min)",
        "Class (min)",
        "Classes Attended",
        "Other Activities (min)",
        "Day's Feeling",
        "Satisfaction Level",
        "Energy Level",
        "Notes",
    ]
    rows = []
    for i in range(days):
        rows.append(
            [
                dt.date(2026, 8, 1) + dt.timedelta(days=i),
                420,
                30,
                120,
                90 + (i % 3) * 30,
                90,
                2,
                300,
                "Good" if i % 2 == 0 else "Excellent",
                "Satisfied",
                "High",
                f"fixture day {i}",
            ]
        )
    df = pd.DataFrame(rows, columns=cols)
    with pd.ExcelWriter(fixture.name, engine="openpyxl") as writer:
        pd.DataFrame([[None] * 8 for _ in range(4)]).to_excel(
            writer, sheet_name="Daily Log", header=False, index=False
        )
        df.to_excel(writer, sheet_name="Daily Log", startrow=4, index=False)
    with open(fixture.name, "rb") as f:
        data = f.read()
    os.remove(fixture.name)
    return data


def test_import_inspect_and_crud():
    raw = _make_workbook(30)

    # Health
    assert c.get("/api/health").json()["status"] == "ok"

    # Inspect workbook
    ins = c.post("/api/data/inspect", files={"file": ("a.xlsx", raw)})
    assert ins.status_code == 200
    assert ins.json()["selected_sheet"] == "Daily Log"
    assert ins.json()["row_count"] == 30

    # Preview does not commit
    p = c.post("/api/data/import", files={"file": ("a.xlsx", raw)}).json()
    assert p["committed"] is False and p["valid"] == 30
    assert c.get("/api/daily-logs").json() == []

    # Commit + duplicate skipping
    cm = c.post("/api/data/import?confirm=true", files={"file": ("a.xlsx", raw)}).json()
    assert cm["committed"] is True and cm["valid"] == 30
    dup = c.post("/api/data/import?confirm=true", files={"file": ("a.xlsx", raw)}).json()
    assert dup["skipped_duplicates"] == 30 and dup["valid"] == 0

    # Import history logged
    ih = c.get("/api/data/import-history").json()
    assert len(ih) == 2

    # CRUD
    d = {"date": "2027-01-01", "activities": {"Coding": 60, "Study": 30}, "feeling": "Good"}
    created = c.post("/api/daily-logs", json=d)
    assert created.status_code == 201
    log_id = created.json()["id"]
    assert c.post("/api/daily-logs", json=d).status_code == 409
    d["activities"]["Coding"] = 90
    assert c.put(f"/api/daily-logs/{log_id}", json=d).json()["total"] == 120
    assert c.delete(f"/api/daily-logs/{log_id}").status_code == 204


def test_analytics_goals_reports_exports_settings_auth():
    # Dashboard & Analytics endpoints
    sm = c.get("/api/dashboard/summary").json()
    assert sm["tracked_days"] == 30 and sm["continuity_pct"] == 100.0
    assert c.get("/api/dashboard/insights").status_code == 200
    assert c.get("/api/analytics/activity?activity=Coding").json()["active_days"] == 30
    assert c.get("/api/analytics/productivity").json()["composite"]["score"] is not None
    hist = c.get("/api/analytics/historical").json()
    assert hist["first_half_vs_second_half"] is not None
    assert c.get("/api/analytics/correlations").json()["sample_size"] == 30
    assert c.get("/api/data/quality").status_code == 200

    # Goals CRUD (verifying edit returns recalculated fields)
    g_in = {
        "name": "Daily Coding Goal",
        "category": "Coding",
        "target_minutes": 90,
        "period": "Daily",
        "start_date": "2026-08-01",
        "end_date": "2026-08-30",
        "active": True,
    }
    g = c.post("/api/goals", json=g_in)
    assert g.status_code == 201
    gid = g.json()["id"]
    assert g.json()["completion"] >= 100.0
    g_in["target_minutes"] = 240
    g_up = c.put(f"/api/goals/{gid}", json=g_in)
    assert g_up.status_code == 200 and g_up.json()["id"] == gid and g_up.json()["completion"] < 100.0
    assert c.delete(f"/api/goals/{gid}").status_code == 204

    # Exports & PDF generation
    assert c.get("/api/data/export?format=csv").headers["content-type"].startswith("text/csv")
    assert c.get("/api/data/export?format=xlsx").status_code == 200
    pdf = c.get("/api/reports/summary?format=pdf&report_type=monthly")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")

    # Settings
    st = c.get("/api/settings").json()
    st["display_name"] = "Test User"
    assert c.put("/api/settings", json=st).json()["display_name"] == "Test User"

    # Auth flow
    reg = c.post(
        "/api/auth/register",
        json={"name": "Tester", "email": "tester@example.com", "password": "strongpassword123"},
    )
    assert reg.status_code == 201
    assert c.get("/api/auth/me").json()["authenticated"] is True
    assert c.post("/api/auth/logout").status_code == 200
    assert c.get("/api/auth/me").json()["authenticated"] is False
    bad = c.post("/api/auth/login", json={"email": "tester@example.com", "password": "wrong"})
    assert bad.status_code == 401
    good = c.post("/api/auth/login", json={"email": "tester@example.com", "password": "strongpassword123"})
    assert good.status_code == 200
    assert c.get("/api/auth/me").json()["user"]["email"] == "tester@example.com"


def test_real_workbook_compatibility():
    path = "../12617175.xlsx"
    if not os.path.exists(path):
        return
    with open(path, "rb") as f:
        raw = f.read()
    # Preview against a clean check (duplicates will be checked via warnings)
    res = c.post("/api/data/import", files={"file": ("12617175.xlsx", raw)}).json()
    assert res["failed"] == 0
    assert any("2026-09-28" in w for w in res["warnings"])
    assert any("200 classes" in w for w in res["warnings"])

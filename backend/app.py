"""My Data, My Story — FastAPI Backend Application.

Provides persistent storage (SQLite locally or PostgreSQL via DATABASE_URL),
transactional Excel/CSV import and styled export, Season 2 analytical indices,
activity/productivity/historical/correlation analytics, editorial PDF reports,
user settings, and secure password hashing + signed session auth.
"""

from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import io
import json
import os
import secrets
from typing import Any

import openpyxl
import pandas as pd
from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, create_engine, inspect, select, text
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column as col, relationship

from analytics import (
    ACTIVITY_COLORS,
    ACTIVITY_META,
    CORE,
    METRIC_DEFINITIONS,
    compute_activity_analytics,
    compute_correlations,
    compute_historical,
    compute_productivity,
    compute_summary,
    generate_insights,
    indices,
)
from pdf_report import generate_pdf_report

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_SQLITE_URL = f"sqlite:///{os.path.join(BASE_DIR, 'mdms.db')}"
DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_SQLITE_URL)
SECRET_KEY = os.getenv("SECRET_KEY", "mdms-local-dev-secret-change-in-production")
SESSION_COOKIE = "mdms_session"

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = col(Integer, primary_key=True)
    name: Mapped[str] = col(String(120))
    email: Mapped[str] = col(String(180), unique=True, index=True)
    password_hash: Mapped[str] = col(String(256))
    created_at: Mapped[dt.datetime] = col(DateTime, default=lambda: dt.datetime.now(dt.timezone.utc))
    updated_at: Mapped[dt.datetime] = col(DateTime, default=lambda: dt.datetime.now(dt.timezone.utc), onupdate=lambda: dt.datetime.now(dt.timezone.utc))


class UserSettings(Base):
    __tablename__ = "user_settings"
    id: Mapped[int] = col(Integer, primary_key=True)
    user_id: Mapped[int | None] = col(ForeignKey("users.id"), nullable=True, unique=True)
    theme: Mapped[str] = col(String(20), default="dark")
    date_format: Mapped[str] = col(String(30), default="DD MMM YYYY")
    timezone: Mapped[str] = col(String(60), default="Asia/Kolkata")
    display_name: Mapped[str] = col(String(120), default="Nitish Kumar Bharti")
    registration_no: Mapped[str] = col(String(60), default="12617175")
    course: Mapped[str] = col(String(80), default="MCA")
    daily_limit_minutes: Mapped[int] = col(Integer, default=1440)
    preferences_json: Mapped[str | None] = col(Text, nullable=True)


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = col(Integer, primary_key=True)
    name: Mapped[str] = col(String(80), unique=True)
    description: Mapped[str | None] = col(Text, nullable=True)
    color: Mapped[str | None] = col(String(20), nullable=True)
    icon: Mapped[str | None] = col(String(40), nullable=True)
    counts_toward_total: Mapped[bool] = col(Boolean, default=True)
    is_active: Mapped[bool] = col(Boolean, default=True)
    created_at: Mapped[dt.datetime | None] = col(DateTime, nullable=True, default=lambda: dt.datetime.now(dt.timezone.utc))


class Log(Base):
    __tablename__ = "daily_logs"
    id: Mapped[int] = col(Integer, primary_key=True)
    date: Mapped[dt.date] = col(Date, unique=True, index=True)
    feeling: Mapped[str | None] = col(String(40), nullable=True)
    satisfaction: Mapped[str | None] = col(String(40), nullable=True)
    energy: Mapped[str | None] = col(String(40), nullable=True)
    classes: Mapped[int | None] = col(Integer, nullable=True)
    notes: Mapped[str | None] = col(Text, nullable=True)
    created_at: Mapped[dt.datetime | None] = col(DateTime, nullable=True, default=lambda: dt.datetime.now(dt.timezone.utc))
    updated_at: Mapped[dt.datetime | None] = col(DateTime, nullable=True, default=lambda: dt.datetime.now(dt.timezone.utc), onupdate=lambda: dt.datetime.now(dt.timezone.utc))
    entries: Mapped[list["Entry"]] = relationship(cascade="all, delete-orphan")


class Entry(Base):
    __tablename__ = "entries"
    id: Mapped[int] = col(Integer, primary_key=True)
    log_id: Mapped[int] = col(ForeignKey("daily_logs.id"), index=True)
    category_id: Mapped[int] = col(ForeignKey("categories.id"), index=True)
    minutes: Mapped[int] = col(Integer)
    category: Mapped[Category] = relationship()


class Goal(Base):
    __tablename__ = "goals"
    id: Mapped[int] = col(Integer, primary_key=True)
    name: Mapped[str] = col(String(120))
    category: Mapped[str] = col(String(80))
    target_minutes: Mapped[int] = col(Integer)
    period: Mapped[str] = col(String(20))
    start_date: Mapped[dt.date] = col(Date)
    end_date: Mapped[dt.date | None] = col(Date, nullable=True)
    active: Mapped[bool] = col(Boolean, default=True)


class ImportHistory(Base):
    __tablename__ = "import_history"
    id: Mapped[int] = col(Integer, primary_key=True)
    filename: Mapped[str] = col(String(255))
    file_type: Mapped[str] = col(String(20))
    total_rows: Mapped[int] = col(Integer)
    imported_rows: Mapped[int] = col(Integer)
    skipped_rows: Mapped[int] = col(Integer)
    failed_rows: Mapped[int] = col(Integer)
    status: Mapped[str] = col(String(40))
    warnings_json: Mapped[str | None] = col(Text, nullable=True)
    created_at: Mapped[dt.datetime] = col(DateTime, default=lambda: dt.datetime.now(dt.timezone.utc))


def ensure_schema() -> None:
    """Create missing tables and safely add new columns to existing SQLite/PG tables."""
    Base.metadata.create_all(engine)
    insp = inspect(engine)
    additions: dict[str, list[tuple[str, str]]] = {
        "categories": [
            ("description", "TEXT"),
            ("color", "VARCHAR(20)"),
            ("icon", "VARCHAR(40)"),
            ("counts_toward_total", "BOOLEAN DEFAULT 1"),
            ("is_active", "BOOLEAN DEFAULT 1"),
            ("created_at", "DATETIME"),
        ],
        "daily_logs": [
            ("created_at", "DATETIME"),
            ("updated_at", "DATETIME"),
        ],
        "import_history": [
            ("warnings_json", "TEXT"),
        ],
    }
    with engine.begin() as conn:
        for table, cols in additions.items():
            if not insp.has_table(table):
                continue
            existing = {c["name"] for c in insp.get_columns(table)}
            for name, coltype in cols:
                if name not in existing:
                    if not DATABASE_URL.startswith("sqlite") and coltype == "DATETIME":
                        coltype = "TIMESTAMP"
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {coltype}"))


def seed_defaults() -> None:
    with Session(engine) as s:
        for name, meta in ACTIVITY_META.items():
            existing = s.scalar(select(Category).where(Category.name == name))
            if not existing:
                s.add(
                    Category(
                        name=name,
                        description=meta["description"],
                        color=meta["color"],
                        icon=meta["icon"],
                        counts_toward_total=True,
                        is_active=True,
                    )
                )
            else:
                if not existing.color:
                    existing.color = meta["color"]
                if not existing.description:
                    existing.description = meta["description"]
                if not existing.icon:
                    existing.icon = meta["icon"]
        if not s.scalar(select(UserSettings).where(UserSettings.user_id.is_(None))):
            s.add(UserSettings(user_id=None))
        s.commit()


ensure_schema()
seed_defaults()

# ---------------------------------------------------------------------------
# Security helpers (stdlib scrypt + HMAC signed session tokens)
# ---------------------------------------------------------------------------


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return base64.b64encode(salt + dk).decode("ascii")


def verify_password(password: str, stored: str) -> bool:
    try:
        raw = base64.b64decode(stored.encode("ascii"))
        salt, expected = raw[:16], raw[16:]
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_session_token(user_id: int) -> str:
    payload = json.dumps({"uid": user_id, "exp": int(dt.datetime.now(dt.timezone.utc).timestamp()) + 86400 * 7})
    b64 = base64.urlsafe_b64encode(payload.encode("utf-8")).decode("ascii")
    sig = hmac.new(SECRET_KEY.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def parse_session_token(token: str | None) -> int | None:
    if not token or "." not in token:
        return None
    b64, sig = token.rsplit(".", 1)
    expected = hmac.new(SECRET_KEY.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        data = json.loads(base64.urlsafe_b64decode(b64.encode("ascii")).decode("utf-8"))
        if data.get("exp", 0) < dt.datetime.now(dt.timezone.utc).timestamp():
            return None
        return int(data["uid"])
    except Exception:
        return None


# ---------------------------------------------------------------------------
# FastAPI app & CORS
# ---------------------------------------------------------------------------

ACTS = {
    "Sleep (min)": "Sleep",
    "Fitness (min)": "Fitness",
    "Study (min)": "Study",
    "Coding (min)": "Coding",
    "Class (min)": "University",
    "Other Activities (min)": "Other",
}
TEXT = {
    "Day's Feeling": "feeling",
    "Satisfaction Level": "satisfaction",
    "Energy Level": "energy",
    "Notes": "notes",
}

app = FastAPI(title="My Data, My Story", version="2.0.0")
allowed_origins = [
    o.strip()
    for o in os.getenv("FRONTEND_URL", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def db():
    with Session(engine) as s:
        yield s


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=4, max_length=180)
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: str
    password: str


class SettingsIn(BaseModel):
    theme: str = "dark"
    date_format: str = "DD MMM YYYY"
    timezone: str = "Asia/Kolkata"
    display_name: str = "Nitish Kumar Bharti"
    registration_no: str = "12617175"
    course: str = "MCA"
    daily_limit_minutes: int = Field(default=1440, ge=60, le=2880)
    preferences: dict[str, Any] = Field(default_factory=dict)


class LogIn(BaseModel):
    date: dt.date
    activities: dict[str, int]
    feeling: str | None = None
    satisfaction: str | None = None
    energy: str | None = None
    classes: int | None = Field(None, ge=0)
    notes: str | None = None


class GoalIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(min_length=1, max_length=80)
    target_minutes: int = Field(gt=0)
    period: str
    start_date: dt.date
    end_date: dt.date | None = None
    active: bool = True


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str | None = None
    color: str | None = None
    icon: str | None = None
    counts_toward_total: bool = True


# ---------------------------------------------------------------------------
# DB helpers
# ---------------------------------------------------------------------------


def fill(s: Session, log: Log, d: LogIn, allow_over_day: bool = False) -> None:
    if any(m < 0 or m > 1440 for m in d.activities.values()):
        raise HTTPException(422, "Activity durations must be between 0 and 1440 minutes")
    if not allow_over_day and sum(d.activities.values()) > 1440:
        raise HTTPException(422, "Durations must be 0-1440 minutes per day")
    for k, v in d.model_dump(exclude={"activities"}).items():
        setattr(log, k, v)
    log.entries = []
    for name, mins in d.activities.items():
        clean_name = name.strip()
        if not clean_name:
            continue
        c = s.scalar(select(Category).where(Category.name == clean_name))
        if not c:
            meta = ACTIVITY_META.get(clean_name, {})
            c = Category(
                name=clean_name,
                color=meta.get("color", ACTIVITY_COLORS.get(clean_name, "#828791")),
                icon=meta.get("icon", "Layers"),
                description=meta.get("description"),
                counts_toward_total=True,
                is_active=True,
            )
            s.add(c)
            s.flush()
        log.entries.append(Entry(category=c, minutes=int(mins)))


def out(l: Log) -> dict[str, Any]:
    acts: dict[str, int] = {}
    for e in l.entries:
        acts[e.category.name] = acts.get(e.category.name, 0) + e.minutes
    return {
        "id": l.id,
        "date": l.date,
        "activities": acts,
        "total": sum(acts.values()),
        "feeling": l.feeling,
        "satisfaction": l.satisfaction,
        "energy": l.energy,
        "classes": l.classes,
        "notes": l.notes,
    }


def find(s: Session, i: int) -> Log:
    l = s.get(Log, i)
    if not l:
        raise HTTPException(404, "Record not found")
    return l


def query_logs(s: Session, start: dt.date | None = None, end: dt.date | None = None) -> list[dict[str, Any]]:
    q = select(Log).order_by(Log.date)
    if start:
        q = q.where(Log.date >= start)
    if end:
        q = q.where(Log.date <= end)
    return [out(l) for l in s.scalars(q)]


def serialize_goal(s: Session, g: Goal) -> dict[str, Any]:
    logs = query_logs(s, g.start_date, g.end_date)
    actual = sum(l["activities"].get(g.category, 0) for l in logs)
    completion = round(100 * actual / g.target_minutes, 1) if g.target_minutes else 0.0
    # Period-aware pacing / status
    today = logs[-1]["date"] if logs else dt.date.today()
    status = "completed" if completion >= 100 else ("ended" if g.end_date and g.end_date < today else "in_progress")
    if g.period == "Daily" and logs:
        days_hit = sum(1 for l in logs if l["activities"].get(g.category, 0) >= g.target_minutes)
        period_note = f"{days_hit}/{len(logs)} days met daily target"
        actual_display = round(sum(l["activities"].get(g.category, 0) for l in logs) / len(logs), 1)
        completion = round(100 * actual_display / g.target_minutes, 1) if g.target_minutes else 0.0
        status = "completed" if completion >= 100 else "in_progress"
    elif g.period == "Weekly" and logs:
        weeks: dict[str, int] = {}
        for l in logs:
            iso_y, iso_w, _ = l["date"].isocalendar()
            wk = f"{iso_y}-W{iso_w:02d}"
            weeks[wk] = weeks.get(wk, 0) + l["activities"].get(g.category, 0)
        weeks_hit = sum(1 for v in weeks.values() if v >= g.target_minutes)
        latest_wk = sorted(weeks.keys())[-1]
        actual_display = weeks[latest_wk]
        period_note = f"{weeks_hit}/{len(weeks)} weeks met target · Latest week: {actual_display}m"
        completion = round(100 * actual_display / g.target_minutes, 1) if g.target_minutes else 0.0
        status = "completed" if completion >= 100 else "in_progress"
    elif g.period == "Monthly" and logs:
        months: dict[str, int] = {}
        for l in logs:
            mk = l["date"].strftime("%Y-%m")
            months[mk] = months.get(mk, 0) + l["activities"].get(g.category, 0)
        months_hit = sum(1 for v in months.values() if v >= g.target_minutes)
        latest_m = sorted(months.keys())[-1]
        actual_display = months[latest_m]
        period_note = f"{months_hit}/{len(months)} months met target · Latest month: {actual_display}m"
        completion = round(100 * actual_display / g.target_minutes, 1) if g.target_minutes else 0.0
        status = "completed" if completion >= 100 else "in_progress"
    else:
        actual_display = actual
        period_note = f"{len(logs)} logged days in goal window"

    return {
        "id": g.id,
        "name": g.name,
        "category": g.category,
        "target_minutes": g.target_minutes,
        "period": g.period,
        "start_date": g.start_date,
        "end_date": g.end_date,
        "active": g.active,
        "actual_minutes": actual_display,
        "total_actual_minutes": actual,
        "completion": completion,
        "status": status,
        "period_note": period_note,
    }


def _distribution_from_logs(logs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    totals: dict[str, int] = {}
    for l in logs:
        for k, v in l["activities"].items():
            totals[k] = totals.get(k, 0) + v
    grand = sum(totals.values()) or 1
    return [
        {
            "name": k,
            "value": v,
            "hours": round(v / 60, 1),
            "pct": round(100 * v / grand, 1),
            "color": ACTIVITY_COLORS.get(k, "#828791"),
        }
        for k, v in sorted(totals.items(), key=lambda x: x[1], reverse=True)
    ]


def _get_settings(s: Session) -> UserSettings:
    st = s.scalar(select(UserSettings).where(UserSettings.user_id.is_(None)))
    if not st:
        st = UserSettings(user_id=None)
        s.add(st)
        s.commit()
        s.refresh(st)
    return st


# ---------------------------------------------------------------------------
# Health & Settings & Auth
# ---------------------------------------------------------------------------


@app.get("/api/health")
def health(s: Session = Depends(db)):
    count = len(s.scalars(select(Log.id)).all())
    return {
        "status": "ok",
        "database": "connected",
        "engine": "sqlite" if DATABASE_URL.startswith("sqlite") else "postgresql",
        "records": count,
    }


@app.get("/api/settings")
def get_settings(s: Session = Depends(db)):
    st = _get_settings(s)
    return {
        "theme": st.theme,
        "date_format": st.date_format,
        "timezone": st.timezone,
        "display_name": st.display_name,
        "registration_no": st.registration_no,
        "course": st.course,
        "daily_limit_minutes": st.daily_limit_minutes,
        "preferences": json.loads(st.preferences_json) if st.preferences_json else {},
    }


@app.put("/api/settings")
def update_settings(d: SettingsIn, s: Session = Depends(db)):
    st = _get_settings(s)
    st.theme = d.theme
    st.date_format = d.date_format
    st.timezone = d.timezone
    st.display_name = d.display_name
    st.registration_no = d.registration_no
    st.course = d.course
    st.daily_limit_minutes = d.daily_limit_minutes
    st.preferences_json = json.dumps(d.preferences)
    s.commit()
    return get_settings(s)


@app.post("/api/auth/register", status_code=201)
def register(d: RegisterIn, response: Response, s: Session = Depends(db)):
    email = d.email.strip().lower()
    if s.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    u = User(name=d.name.strip(), email=email, password_hash=hash_password(d.password))
    s.add(u)
    s.commit()
    s.refresh(u)
    token = create_session_token(u.id)
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax", max_age=86400 * 7)
    return {"id": u.id, "name": u.name, "email": u.email}


@app.post("/api/auth/login")
def login(d: LoginIn, response: Response, s: Session = Depends(db)):
    u = s.scalar(select(User).where(User.email == d.email.strip().lower()))
    if not u or not verify_password(d.password, u.password_hash):
        raise HTTPException(401, "Invalid email or password")
    token = create_session_token(u.id)
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax", max_age=86400 * 7)
    return {"id": u.id, "name": u.name, "email": u.email}


@app.post("/api/auth/logout")
def logout(response: Response):
    response.delete_cookie(SESSION_COOKIE)
    return {"logged_out": True}


@app.get("/api/auth/me")
def me(request: Request, s: Session = Depends(db)):
    uid = parse_session_token(request.cookies.get(SESSION_COOKIE))
    if not uid:
        return {"authenticated": False, "user": None}
    u = s.get(User, uid)
    if not u:
        return {"authenticated": False, "user": None}
    return {"authenticated": True, "user": {"id": u.id, "name": u.name, "email": u.email}}


# ---------------------------------------------------------------------------
# Daily Logs CRUD
# ---------------------------------------------------------------------------


@app.get("/api/daily-logs")
def list_logs(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    return query_logs(s, start, end)


@app.get("/api/daily-logs/{i}")
def get_log(i: int, s: Session = Depends(db)):
    return out(find(s, i))


@app.post("/api/daily-logs", status_code=201)
def add(d: LogIn, s: Session = Depends(db)):
    if s.scalar(select(Log).where(Log.date == d.date)):
        raise HTTPException(409, "Date already logged")
    l = Log()
    fill(s, l, d)
    s.add(l)
    s.commit()
    s.refresh(l)
    return out(l)


@app.put("/api/daily-logs/{i}")
def edit(i: int, d: LogIn, s: Session = Depends(db)):
    l = find(s, i)
    if s.scalar(select(Log).where(Log.date == d.date, Log.id != i)):
        raise HTTPException(409, "Date already logged")
    fill(s, l, d)
    s.commit()
    s.refresh(l)
    return out(l)


@app.delete("/api/daily-logs/{i}", status_code=204)
def remove(i: int, s: Session = Depends(db)):
    s.delete(find(s, i))
    s.commit()


# ---------------------------------------------------------------------------
# Activity Categories CRUD
# ---------------------------------------------------------------------------


@app.get("/api/activities")
def activities(s: Session = Depends(db)):
    rows = s.scalars(select(Category).order_by(Category.name)).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "description": c.description or ACTIVITY_META.get(c.name, {}).get("description", ""),
            "color": c.color or ACTIVITY_COLORS.get(c.name, "#828791"),
            "icon": c.icon or ACTIVITY_META.get(c.name, {}).get("icon", "Layers"),
            "counts_toward_total": True if c.counts_toward_total is None else bool(c.counts_toward_total),
            "active": True if c.is_active is None else bool(c.is_active),
        }
        for c in rows
    ]


@app.post("/api/activities", status_code=201)
def add_activity(d: CategoryIn, s: Session = Depends(db)):
    name = d.name.strip()
    if s.scalar(select(Category).where(Category.name == name)):
        raise HTTPException(409, "Activity already exists")
    category = Category(
        name=name,
        description=d.description,
        color=d.color or ACTIVITY_COLORS.get(name, "#828791"),
        icon=d.icon or "Layers",
        counts_toward_total=d.counts_toward_total,
        is_active=True,
    )
    s.add(category)
    s.commit()
    s.refresh(category)
    return {
        "id": category.id,
        "name": category.name,
        "description": category.description,
        "color": category.color,
        "icon": category.icon,
        "counts_toward_total": category.counts_toward_total,
        "active": category.is_active,
    }


@app.put("/api/activities/{i}")
def edit_activity(i: int, d: CategoryIn, s: Session = Depends(db)):
    category = s.get(Category, i)
    if not category:
        raise HTTPException(404, "Activity not found")
    name = d.name.strip()
    duplicate = s.scalar(select(Category).where(Category.name == name, Category.id != i))
    if duplicate:
        raise HTTPException(409, "Activity already exists")
    category.name = name
    if d.description is not None:
        category.description = d.description
    if d.color is not None:
        category.color = d.color
    if d.icon is not None:
        category.icon = d.icon
    category.counts_toward_total = d.counts_toward_total
    s.commit()
    s.refresh(category)
    return {
        "id": category.id,
        "name": category.name,
        "description": category.description,
        "color": category.color,
        "icon": category.icon,
        "counts_toward_total": category.counts_toward_total,
        "active": category.is_active,
    }


@app.delete("/api/activities/{i}", status_code=204)
def remove_activity(i: int, s: Session = Depends(db)):
    category = s.get(Category, i)
    if not category:
        raise HTTPException(404, "Activity not found")
    if s.scalar(select(Entry).where(Entry.category_id == i)):
        raise HTTPException(409, "Activity has recorded entries and cannot be deleted")
    s.delete(category)
    s.commit()


# ---------------------------------------------------------------------------
# Dashboard & Analytics
# ---------------------------------------------------------------------------


@app.get("/api/dashboard/summary")
def summary(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    return compute_summary(query_logs(s, start, end), start, end)


@app.get("/api/dashboard/trends")
def trends(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    logs = query_logs(s, start, end)
    return [{"date": l["date"], "total": l["total"], **l["activities"]} for l in logs]


@app.get("/api/dashboard/distribution")
def distribution(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    return _distribution_from_logs(query_logs(s, start, end))


@app.get("/api/dashboard/insights")
def dashboard_insights(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    logs = query_logs(s, start, end)
    sm = compute_summary(logs, start, end)
    dist = _distribution_from_logs(logs)
    hist = compute_historical(logs, start, end)
    gls = [serialize_goal(s, g) for g in s.scalars(select(Goal).order_by(Goal.start_date))]
    return {"insights": generate_insights(logs, sm, dist, hist, gls)}


@app.get("/api/analytics/indices")
def get_indices(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    return indices(query_logs(s, start, end), start, end)


@app.get("/api/analytics/activity")
def activity_analytics(activity: str = "Coding", start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    logs = query_logs(s, start, end)
    prev_logs = None
    if start and end:
        span = (end - start).days + 1
        prev_end = start - dt.timedelta(days=1)
        prev_start = prev_end - dt.timedelta(days=span - 1)
        prev_logs = query_logs(s, prev_start, prev_end)
    return compute_activity_analytics(logs, activity, prev_logs, start, end)


@app.get("/api/analytics/productivity")
def productivity(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    logs = query_logs(s, start, end)
    sm = compute_summary(logs, start, end)
    gls = [serialize_goal(s, g) for g in s.scalars(select(Goal).order_by(Goal.start_date))]
    return compute_productivity(logs, gls, sm, start, end)


@app.get("/api/analytics/historical")
def historical(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    return compute_historical(query_logs(s, start, end), start, end)


@app.get("/api/analytics/consistency")
def consistency(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    logs = query_logs(s, start, end)
    sm = compute_summary(logs, start, end)
    return {
        "continuity_pct": sm.get("continuity_pct", 0),
        "tracked_days": sm.get("tracked_days", 0),
        "missing_days": sm.get("missing_days", 0),
        "tracking_streak": sm.get("tracking_streak", {}),
        "streaks": sm.get("streaks", {}),
    }


@app.get("/api/analytics/correlations")
def correlations(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    return compute_correlations(query_logs(s, start, end))


# ---------------------------------------------------------------------------
# Goals CRUD
# ---------------------------------------------------------------------------


@app.get("/api/goals")
def list_goals(s: Session = Depends(db)):
    return [serialize_goal(s, g) for g in s.scalars(select(Goal).order_by(Goal.start_date))]


@app.post("/api/goals", status_code=201)
def add_goal(d: GoalIn, s: Session = Depends(db)):
    g = Goal(**d.model_dump())
    s.add(g)
    s.commit()
    s.refresh(g)
    return serialize_goal(s, g)


@app.put("/api/goals/{i}")
def edit_goal(i: int, d: GoalIn, s: Session = Depends(db)):
    g = s.get(Goal, i)
    if not g:
        raise HTTPException(404, "Goal not found")
    for k, v in d.model_dump().items():
        setattr(g, k, v)
    s.commit()
    s.refresh(g)
    return serialize_goal(s, g)


@app.delete("/api/goals/{i}", status_code=204)
def remove_goal(i: int, s: Session = Depends(db)):
    g = s.get(Goal, i)
    if not g:
        raise HTTPException(404, "Goal not found")
    s.delete(g)
    s.commit()


# ---------------------------------------------------------------------------
# Excel / CSV Inspection, Import, Quality, Export, Backup/Restore
# ---------------------------------------------------------------------------


@app.post("/api/data/inspect")
def inspect_workbook(file: UploadFile = File(...)):
    raw = file.file.read(10_000_001)
    if len(raw) > 10_000_000:
        raise HTTPException(413, "File too large (max 10 MB)")
    if (file.filename or "").lower().endswith(".csv"):
        try:
            df = pd.read_csv(io.BytesIO(raw))
        except Exception as e:
            raise HTTPException(422, f"Cannot read CSV: {e}")
        return {
            "filename": file.filename,
            "file_type": "csv",
            "sheets": ["CSV"],
            "selected_sheet": "CSV",
            "header_row": 0,
            "columns": list(df.columns),
            "row_count": len(df),
            "sample_rows": df.head(5).fillna("").astype(str).to_dict(orient="records"),
            "metadata": {},
        }
    try:
        wb = openpyxl.load_workbook(io.BytesIO(raw), data_only=True, read_only=True)
        sheets = list(wb.sheetnames)
        selected = "Daily Log" if "Daily Log" in sheets else sheets[0]
        ws = wb[selected]
        meta = {}
        rows_preview = []
        for idx, row in enumerate(ws.iter_rows(values_only=True), start=1):
            if idx == 2 and row and len(row) >= 6:
                if str(row[0] or "").startswith("Name"):
                    meta["name"] = row[1]
                    meta["registration_no"] = row[5]
            if idx == 3 and row and len(row) >= 6:
                if str(row[0] or "").startswith("Course"):
                    meta["course"] = row[1]
            if idx <= 10:
                rows_preview.append(["" if v is None else str(v) for v in row])
        wb.close()
        header_row = 4 if selected == "Daily Log" else 0
        df = pd.read_excel(io.BytesIO(raw), sheet_name=selected, header=header_row)
        non_empty = df.dropna(how="all")
        return {
            "filename": file.filename,
            "file_type": "xlsx",
            "sheets": sheets,
            "selected_sheet": selected,
            "header_row": header_row,
            "columns": [str(c) for c in df.columns],
            "row_count": int(len(non_empty)),
            "sample_rows": non_empty.head(5).fillna("").astype(str).to_dict(orient="records"),
            "metadata": meta,
            "suggested_mapping": {**ACTS, **TEXT, "Classes Attended": "classes", "Date": "date"},
        }
    except Exception as e:
        raise HTTPException(422, f"Cannot inspect workbook: {e}")


@app.post("/api/data/import")
def import_xlsx(
    file: UploadFile = File(...),
    confirm: bool = False,
    sheet_name: str = "Daily Log",
    header_row: int = 4,
    overwrite: bool = False,
    s: Session = Depends(db),
):
    raw = file.file.read(10_000_001)
    if len(raw) > 10_000_000:
        raise HTTPException(413, "File too large (max 10 MB)")
    try:
        df = pd.read_excel(io.BytesIO(raw), sheet_name=sheet_name, header=header_row)
        act_cols = [k for k in ACTS if k in df.columns]
        if not act_cols:
            raise ValueError(f"Expected activity columns in sheet '{sheet_name}' (header row {header_row + 1})")
        df = df.dropna(subset=act_cols, how="all")
    except Exception as e:
        raise HTTPException(422, f"Cannot read {sheet_name}: {e}")

    rows: list[dt.date] = []
    warn: list[str] = []
    preview: list[dict[str, Any]] = []
    failed = 0
    skipped = 0
    updated = 0
    existing_logs = {l.date: l for l in s.scalars(select(Log)).all()}
    seen = set(existing_logs.keys())
    previous_date: dt.date | None = None

    for i, r in df.iterrows():
        n = int(i) + header_row + 2
        raw_date = r.get("Date")
        date = pd.to_datetime(raw_date, errors="coerce")
        try:
            if pd.isna(date):
                if previous_date is not None:
                    date = pd.Timestamp(previous_date + dt.timedelta(days=1))
                    warn.append(f"Row {n}: missing/corrupted date inferred as {date.date()} from adjacent records")
                else:
                    raise ValueError("missing or invalid date")
            else:
                date = pd.Timestamp(date)
            previous_date = date.date()
            acts = {}
            for k, v in ACTS.items():
                if k in r and pd.notna(r[k]):
                    fv = float(r[k])
                    if fv != int(fv):
                        raise ValueError(f"fractional minutes in {k}")
                    acts[v] = int(fv)
            cl = r.get("Classes Attended") if "Classes Attended" in r else None
            text_vals = {
                v: None if (k not in r or pd.isna(r[k])) else str(r[k]).strip()
                for k, v in TEXT.items()
            }
            d = LogIn(
                date=date.date(),
                activities=acts,
                classes=None if (cl is None or pd.isna(cl)) else int(cl),
                **text_vals,
            )
            if (d.classes or 0) > 10:
                warn.append(
                    f"Row {n} ({d.date}): {d.classes} classes attended with {acts.get('University', 0)} min class duration looks swapped (original values preserved)"
                )
            if acts.get("Sleep", 1) == 0:
                warn.append(f"Row {n} ({d.date}): 0 min Sleep logged (preserved). Note: {d.notes or '—'}")
            if d.date in seen:
                if overwrite and d.date in existing_logs:
                    fill(s, existing_logs[d.date], d)
                    s.flush()
                    updated += 1
                else:
                    skipped += 1
                continue
            l = Log()
            fill(s, l, d)
            s.add(l)
            s.flush()
            seen.add(d.date)
            rows.append(d.date)
            if len(preview) < 8:
                preview.append({"date": str(d.date), "activities": acts, "total": sum(acts.values()), "feeling": d.feeling, "classes": d.classes})
        except (ValueError, HTTPException) as e:
            failed += 1
            warn.append(f"Row {n}: {getattr(e, 'detail', e)}")

    if confirm:
        s.add(
            ImportHistory(
                filename=file.filename or "workbook.xlsx",
                file_type="xlsx",
                total_rows=int(len(df)),
                imported_rows=len(rows) + updated,
                skipped_rows=skipped,
                failed_rows=failed,
                status="completed_with_warnings" if warn else "completed",
                warnings_json=json.dumps(warn),
            )
        )
        s.commit()
    else:
        s.rollback()

    return {
        "committed": confirm,
        "sheet_name": sheet_name,
        "total_rows": int(len(df)),
        "valid": len(rows),
        "updated": updated,
        "skipped_duplicates": skipped,
        "failed": failed,
        "warnings": warn,
        "preview": preview,
    }


@app.post("/api/data/import-csv")
def import_csv(file: UploadFile = File(...), confirm: bool = False, s: Session = Depends(db)):
    raw = file.file.read(10_000_001)
    if len(raw) > 10_000_000:
        raise HTTPException(413, "File too large (max 10 MB)")
    try:
        df = pd.read_csv(io.BytesIO(raw))
    except Exception as e:
        raise HTTPException(422, f"Cannot read CSV: {e}")
    date_col = next((c for c in df.columns if c.lower().strip() == "date"), None)
    if not date_col:
        raise HTTPException(422, "CSV must contain a Date column")
    valid = 0
    failed = 0
    skipped = 0
    seen = set(s.scalars(select(Log.date)).all())
    warnings: list[str] = []
    for i, r in df.iterrows():
        try:
            date = pd.to_datetime(r[date_col], errors="coerce")
            if pd.isna(date):
                raise ValueError("missing or invalid date")
            acts: dict[str, int] = {}
            for category in CORE:
                matches = [c for c in df.columns if c.lower().startswith(category.lower())]
                if matches and pd.notna(r[matches[0]]):
                    acts[category] = int(r[matches[0]])
            d = LogIn(
                date=date.date(),
                activities=acts,
                feeling=None if ("Feeling" not in r or pd.isna(r.get("Feeling"))) else str(r["Feeling"]),
                satisfaction=None if ("Satisfaction" not in r or pd.isna(r.get("Satisfaction"))) else str(r["Satisfaction"]),
                energy=None if ("Energy" not in r or pd.isna(r.get("Energy"))) else str(r["Energy"]),
                classes=None if ("Classes" not in r or pd.isna(r.get("Classes"))) else int(r["Classes"]),
                notes=None if ("Notes" not in r or pd.isna(r.get("Notes"))) else str(r["Notes"]),
            )
            if d.date in seen:
                skipped += 1
                continue
            l = Log()
            fill(s, l, d)
            s.add(l)
            s.flush()
            seen.add(d.date)
            valid += 1
        except (ValueError, HTTPException) as e:
            failed += 1
            warnings.append(f"Row {int(i) + 2}: {getattr(e, 'detail', e)}")

    if confirm:
        s.add(
            ImportHistory(
                filename=file.filename or "data.csv",
                file_type="csv",
                total_rows=int(len(df)),
                imported_rows=valid,
                skipped_rows=skipped,
                failed_rows=failed,
                status="completed_with_warnings" if warnings else "completed",
                warnings_json=json.dumps(warnings),
            )
        )
        s.commit()
    else:
        s.rollback()
    return {"committed": confirm, "valid": valid, "skipped_duplicates": skipped, "failed": failed, "warnings": warnings}


@app.get("/api/data/import-history")
def import_history(s: Session = Depends(db)):
    rows = s.scalars(select(ImportHistory).order_by(ImportHistory.created_at.desc())).all()
    return [
        {
            "id": h.id,
            "filename": h.filename,
            "file_type": h.file_type,
            "total_rows": h.total_rows,
            "imported_rows": h.imported_rows,
            "skipped_rows": h.skipped_rows,
            "failed_rows": h.failed_rows,
            "status": h.status,
            "warnings": json.loads(h.warnings_json) if h.warnings_json else [],
            "created_at": h.created_at,
        }
        for h in rows
    ]


@app.get("/api/data/quality")
def data_quality(start: dt.date | None = None, end: dt.date | None = None, s: Session = Depends(db)):
    hist = compute_historical(query_logs(s, start, end), start, end)
    return {
        "range": hist.get("range"),
        "indices": hist.get("indices", {}),
        "data_quality": hist.get("data_quality", {}),
        "definitions": METRIC_DEFINITIONS,
    }


@app.get("/api/data/export")
def export_data(
    format: str = "csv",
    start: dt.date | None = None,
    end: dt.date | None = None,
    activity: str | None = None,
    s: Session = Depends(db),
):
    logs = query_logs(s, start, end)
    categories = [activity] if activity else sorted({k for l in logs for k in l["activities"]})
    rows = []
    for l in logs:
        row: dict[str, Any] = {
            "Date": str(l["date"]),
            "Total (min)": l["total"],
            "Feeling": l["feeling"] or "",
            "Satisfaction": l["satisfaction"] or "",
            "Energy": l["energy"] or "",
            "Classes": l["classes"] if l["classes"] is not None else "",
        }
        for k in categories:
            row[f"{k} (min)"] = l["activities"].get(k, 0)
        row["Notes"] = l["notes"] or ""
        rows.append(row)

    df = pd.DataFrame(rows)
    if format == "xlsx":
        buf = io.BytesIO()
        sm = compute_summary(logs, start, end)
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            df.to_excel(writer, sheet_name="Daily Log", index=False)
            summary_rows = [
                {"Metric": "Tracked Days", "Value": sm.get("tracked_days", 0)},
                {"Metric": "Continuity (%)", "Value": sm.get("continuity_pct", 0)},
                {"Metric": "Total Tracked Hours", "Value": sm.get("total_tracked_hours", 0)},
                {"Metric": "Daily Average (min)", "Value": sm.get("daily_avg_total_minutes", 0)},
            ]
            for cat, hrs in (sm.get("total_hours") or {}).items():
                summary_rows.append({f"Metric": f"{cat} Total (hours)", "Value": hrs})
            pd.DataFrame(summary_rows).to_excel(writer, sheet_name="Summary", index=False)
        buf.seek(0)
        return Response(
            content=buf.read(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=my-data-my-story-export.xlsx"},
        )
    return Response(
        content=df.to_csv(index=False),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=my-data-my-story-export.csv"},
    )


@app.get("/api/data/backup")
def backup_database():
    if not DATABASE_URL.startswith("sqlite"):
        raise HTTPException(501, "Database backup is implemented for local SQLite deployments")
    path = DATABASE_URL.replace("sqlite:///", "", 1)
    if not os.path.exists(path):
        raise HTTPException(404, "Database file not found")
    data = open(path, "rb").read()
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d-%H%M%S")
    return Response(
        content=data,
        media_type="application/x-sqlite3",
        headers={"Content-Disposition": f"attachment; filename=mdms-backup-{stamp}.db"},
    )


@app.post("/api/data/restore")
def restore_database(file: UploadFile = File(...)):
    if not DATABASE_URL.startswith("sqlite"):
        raise HTTPException(501, "Database restore is implemented for local SQLite deployments")
    raw = file.file.read(50_000_001)
    if len(raw) > 50_000_000:
        raise HTTPException(413, "Backup file too large")
    if not raw.startswith(b"SQLite format 3"):
        raise HTTPException(422, "Uploaded file is not a valid SQLite database backup")
    path = DATABASE_URL.replace("sqlite:///", "", 1)
    engine.dispose()
    with open(path, "wb") as target:
        target.write(raw)
    ensure_schema()
    return {"restored": True, "bytes": len(raw)}


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------


def _build_report_payload(
    s: Session,
    report_type: str = "custom",
    start: dt.date | None = None,
    end: dt.date | None = None,
    activity: str | None = None,
) -> dict[str, Any]:
    all_logs = query_logs(s)
    latest = all_logs[-1]["date"] if all_logs else dt.date.today()
    if not start and not end:
        if report_type == "daily":
            start = end = latest
        elif report_type == "weekly":
            end = latest
            start = latest - dt.timedelta(days=6)
        elif report_type == "monthly":
            end = latest
            start = latest - dt.timedelta(days=29)
        elif report_type == "six_month":
            end = latest
            start = latest - dt.timedelta(days=182)

    logs = query_logs(s, start, end)
    sm = compute_summary(logs, start, end)
    dist = _distribution_from_logs(logs)
    hist = compute_historical(logs, start, end)
    gls = [serialize_goal(s, g) for g in s.scalars(select(Goal).order_by(Goal.start_date))]
    ins = generate_insights(logs, sm, dist, hist, gls)
    st = _get_settings(s)

    titles = {
        "daily": "Daily Activity Summary",
        "weekly": "Weekly Analytics Report",
        "monthly": "Monthly Analytics Report",
        "six_month": "Six-Month Observatory Report",
        "activity": f"{activity or 'Activity'} Deep-Dive Report",
        "custom": "Personal Analytics Report",
    }

    return {
        "title": titles.get(report_type, "Personal Analytics Report"),
        "report_type": report_type,
        "owner_name": st.display_name,
        "range": {
            "start": str(start) if start else (str(logs[0]["date"]) if logs else None),
            "end": str(end) if end else (str(logs[-1]["date"]) if logs else None),
        },
        "tracked_days": len(logs),
        "summary": sm,
        "activity_distribution": dist,
        "historical": {
            "months": hist.get("months", []),
            "data_quality": hist.get("data_quality", {}),
            "first_half_vs_second_half": hist.get("first_half_vs_second_half"),
        },
        "insights": ins,
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
    }


@app.get("/api/reports/summary")
def report_summary(
    format: str = "json",
    report_type: str = "custom",
    start: dt.date | None = None,
    end: dt.date | None = None,
    activity: str | None = None,
    s: Session = Depends(db),
):
    payload = _build_report_payload(s, report_type, start, end, activity)
    if format != "pdf":
        return payload
    pdf_bytes = generate_pdf_report(
        title=payload["title"],
        subtitle=f"{report_type.replace('_', ' ').title()} snapshot",
        report_range=payload["range"],
        summary=payload["summary"],
        distribution=payload["activity_distribution"],
        historical=payload["historical"],
        insights=payload["insights"],
        owner_name=payload["owner_name"],
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=mdms-{report_type}-report.pdf"},
    )


@app.get("/api/reports/weekly")
def report_weekly(s: Session = Depends(db)):
    return _build_report_payload(s, "weekly")


@app.get("/api/reports/monthly")
def report_monthly(s: Session = Depends(db)):
    return _build_report_payload(s, "monthly")


@app.get("/api/reports/export")
def report_export(
    format: str = "pdf",
    report_type: str = "custom",
    start: dt.date | None = None,
    end: dt.date | None = None,
    activity: str | None = None,
    s: Session = Depends(db),
):
    if format in ("csv", "xlsx"):
        return export_data(format=format, start=start, end=end, activity=activity, s=s)
    return report_summary(format="pdf", report_type=report_type, start=start, end=end, activity=activity, s=s)

"""Analytical engine for My Data, My Story.

Preserves Season 2 metric definitions (TPI, AAI, PhAI, SRI, ABI, TUI, EI, DCI, PAI)
and extends them with descriptive statistics, period comparisons, correlations,
consistency/streaks, transparent productivity scoring, data-quality auditing,
and evidence-backed editorial insights.
"""

from __future__ import annotations

import datetime as dt
import math
from typing import Any

import numpy as np
import pandas as pd

CORE = ["Sleep", "Fitness", "Study", "Coding", "University", "Other"]

ACTIVITY_COLORS: dict[str, str] = {
    "Coding": "#4F7CF5",
    "Study": "#9E82D9",
    "University": "#C99D55",
    "Fitness": "#5CA678",
    "Sleep": "#6F8CA6",
    "Other": "#828791",
}

ACTIVITY_META: dict[str, dict[str, str]] = {
    "Coding": {
        "color": "#4F7CF5",
        "icon": "Code2",
        "description": "Programming, software projects, DSA practice, and technical builds",
    },
    "Study": {
        "color": "#9E82D9",
        "icon": "BookOpen",
        "description": "Self-directed learning, coursework reading, and exam preparation",
    },
    "University": {
        "color": "#C99D55",
        "icon": "GraduationCap",
        "description": "Scheduled lectures, labs, and campus classes",
    },
    "Fitness": {
        "color": "#5CA678",
        "icon": "Activity",
        "description": "Exercise, sports, walking, and physical training",
    },
    "Sleep": {
        "color": "#6F8CA6",
        "icon": "Moon",
        "description": "Nightly rest and recovery sleep duration",
    },
    "Other": {
        "color": "#828791",
        "icon": "Layers",
        "description": "Personal errands, meals, leisure, socializing, and daily routines",
    },
}

SCORES: dict[str, dict[str, int]] = {
    "feeling": {"Excellent": 5, "Good": 4, "Neutral": 3, "Low": 2, "Stressed": 1},
    "satisfaction": {
        "Very Satisfied": 5,
        "Satisfied": 4,
        "Neutral": 3,
        "Unsatisfied": 2,
        "Very Unsatisfied": 1,
    },
    "energy": {"High": 3, "Medium": 2, "Low": 1},
}

WEIGHTS: dict[str, float] = {
    "TPI": 0.15,
    "AAI": 0.20,
    "PhAI": 0.15,
    "SRI": 0.20,
    "TUI": 0.15,
    "EI": 0.10,
    "DCI": 0.05,
}

METRIC_DEFINITIONS: list[dict[str, Any]] = [
    {
        "code": "TPI",
        "name": "Technical Practice Index",
        "unit": "min/day",
        "formula": "mean(Coding minutes)",
        "inputs": ["Coding"],
        "interpretation": "Average daily time dedicated to hands-on coding and software practice.",
        "limitation": "Measures duration, not code complexity or output quality.",
    },
    {
        "code": "AAI",
        "name": "Academic Activity Index",
        "unit": "min/day",
        "formula": "mean(Study minutes + University minutes)",
        "inputs": ["Study", "University"],
        "interpretation": "Combined daily investment in formal lectures and self-study.",
        "limitation": "Treats lecture attendance and active study equally by minute.",
    },
    {
        "code": "PhAI",
        "name": "Physical Activity Index",
        "unit": "min/day",
        "formula": "mean(Fitness minutes)",
        "inputs": ["Fitness"],
        "interpretation": "Average daily duration spent on physical exercise or training.",
        "limitation": "Does not account for workout intensity or rest-day scheduling.",
    },
    {
        "code": "SRI",
        "name": "Sleep & Recovery Index",
        "unit": "min/day",
        "formula": "mean(Sleep minutes)",
        "inputs": ["Sleep"],
        "interpretation": "Average nightly sleep duration across valid logged days.",
        "limitation": "Duration only; excludes sleep quality, consistency, or timing.",
    },
    {
        "code": "ABI",
        "name": "Available Balance Index",
        "unit": "min/day",
        "formula": "mean(1440 − total core tracked minutes)",
        "inputs": ["All 6 core activities"],
        "interpretation": "Average daily untracked or buffer time remaining in a 24-hour day.",
        "limitation": "Combines intentional rest with unlogged minutes.",
    },
    {
        "code": "TUI",
        "name": "Time Utilization Index",
        "unit": "min/day",
        "formula": "mean(sum of 6 core activities)",
        "inputs": ["All 6 core activities"],
        "interpretation": "Average portion of the 24-hour day captured in the activity log.",
        "limitation": "Higher logging coverage reflects tracking thoroughness, not productivity.",
    },
    {
        "code": "EI",
        "name": "Emotional Index",
        "unit": "score",
        "formula": "mean([mean(Feeling 1–5), mean(Satisfaction 1–5), mean(Energy 1–3)])",
        "inputs": ["Feeling", "Satisfaction", "Energy"],
        "interpretation": "Composite mean of self-reported mood, satisfaction, and energy ratings.",
        "limitation": "Uses native ordinal scales (Energy is 1–3 while others are 1–5) per Season 2 definition.",
    },
    {
        "code": "DCI",
        "name": "Data Continuity Index",
        "unit": "%",
        "formula": "100 × (valid logged days / calendar days in span)",
        "inputs": ["Log dates"],
        "interpretation": "Percentage of calendar days within the analysis window containing valid complete entries.",
        "limitation": "Does not distinguish intentional tracking breaks from forgotten logs.",
    },
    {
        "code": "PAI",
        "name": "Personal Activity Index",
        "unit": "composite",
        "formula": "0.15·TPI + 0.20·AAI + 0.15·PhAI + 0.20·SRI + 0.15·TUI + 0.10·EI + 0.05·DCI",
        "inputs": ["TPI", "AAI", "PhAI", "SRI", "TUI", "EI", "DCI"],
        "interpretation": "Weighted composite preserved from Season 2 summarizing overall logged day balance.",
        "limitation": "Components have different units (minutes vs. scores vs. %); best used for tracking shifts over time rather than as an absolute grade.",
    },
]


def _safe_round(v: Any, digits: int = 2) -> float | None:
    if v is None:
        return None
    try:
        fv = float(v)
        if math.isnan(fv) or math.isinf(fv):
            return None
        return round(fv, digits)
    except (TypeError, ValueError):
        return None


def _fmt_hm(minutes: float) -> str:
    m = int(round(max(0, minutes)))
    h, rem = divmod(m, 60)
    if h == 0:
        return f"{rem}m"
    if rem == 0:
        return f"{h}h"
    return f"{h}h {rem}m"


def _to_date(val: Any) -> dt.date:
    if isinstance(val, dt.date) and not isinstance(val, dt.datetime):
        return val
    return dt.date.fromisoformat(str(val)[:10])


def _compute_streak(dates_minutes: dict[dt.date, float], end_date: dt.date | None = None) -> dict[str, Any]:
    if not dates_minutes:
        return {"current_at_last_record": 0, "longest": 0, "longest_start": None, "longest_end": None, "active_days": 0}
    sorted_dates = sorted(dates_minutes.keys())
    lo = sorted_dates[0]
    hi = end_date if end_date and end_date >= sorted_dates[-1] else sorted_dates[-1]

    cur = 0
    best = 0
    cur_start: dt.date | None = None
    best_start: dt.date | None = None
    best_end: dt.date | None = None
    active_days = 0

    d = lo
    while d <= hi:
        val = dates_minutes.get(d)
        if val is not None and val > 0:
            active_days += 1
            if cur == 0:
                cur_start = d
            cur += 1
            if cur > best:
                best = cur
                best_start = cur_start
                best_end = d
        else:
            cur = 0
            cur_start = None
        d += dt.timedelta(days=1)

    return {
        "current_at_last_record": cur,
        "longest": best,
        "longest_start": str(best_start) if best_start else None,
        "longest_end": str(best_end) if best_end else None,
        "active_days": active_days,
    }


def indices(logs: list[dict[str, Any]], start: dt.date | str | None = None, end: dt.date | str | None = None) -> dict[str, Any]:
    """Preserved Season 2 index calculation (exact formula compatibility)."""
    ok = [
        l
        for l in logs
        if all(k in l["activities"] for k in CORE)
        and 0 < sum(l["activities"][k] for k in CORE) <= 1440
    ]
    if not ok:
        return {"valid_days": 0}

    df = pd.DataFrame(
        [{k: l["activities"][k] for k in CORE} for l in ok],
        index=pd.to_datetime([l["date"] for l in ok]),
    )
    total = df.sum(axis=1)
    expected = pd.date_range(start or df.index.min(), end or df.index.max())
    means = df.mean()
    sc = [
        np.mean([m[l[f]] for l in ok if l.get(f) in m])
        if any(l.get(f) in m for l in ok)
        else np.nan
        for f, m in SCORES.items()
    ]
    r = {
        "TPI": means.Coding,
        "AAI": means.Study + means.University,
        "PhAI": means.Fitness,
        "SRI": means.Sleep,
        "ABI": (1440 - total).mean(),
        "TUI": total.mean(),
        "EI": np.mean(sc),
        "DCI": 100 * len(df) / len(expected),
    }
    r["PAI"] = sum(w * r[k] for k, w in WEIGHTS.items())
    z = (df - means) / df.std().replace(0, np.nan)
    notes_by_date = {str(_to_date(l["date"])): l.get("notes") for l in ok}

    outliers = []
    for c in CORE:
        for d in z.index[z[c].abs() > 3]:
            ds = str(d.date())
            outliers.append(
                {
                    "date": ds,
                    "activity": c,
                    "minutes": int(df.at[d, c]),
                    "z_score": _safe_round(z.at[d, c], 2),
                    "notes": notes_by_date.get(ds),
                }
            )

    return {
        "valid_days": len(df),
        **{k: None if np.isnan(v) else round(float(v), 2) for k, v in r.items()},
        "missing_dates": [str(d.date()) for d in expected.difference(df.index)],
        "outliers": outliers,
        "definitions": METRIC_DEFINITIONS,
    }


def compute_summary(
    logs: list[dict[str, Any]],
    start: dt.date | None = None,
    end: dt.date | None = None,
) -> dict[str, Any]:
    if not logs:
        return {"tracked_days": 0}

    sorted_logs = sorted(logs, key=lambda l: _to_date(l["date"]))
    dates = [_to_date(l["date"]) for l in sorted_logs]
    all_cats = sorted({k for l in sorted_logs for k in l["activities"]})
    frame_rows = [{c: float(l["activities"].get(c, 0)) for c in all_cats} for l in sorted_logs]
    df = pd.DataFrame(frame_rows, index=pd.to_datetime(dates))

    lo = start or dates[0]
    hi = end or dates[-1]
    span = max(1, (hi - lo).days + 1)

    total_by_cat = (df.sum() / 60).round(1).to_dict()
    total_minutes_by_cat = df.sum().round(0).to_dict()
    total_tracked_minutes = float(df.sum(axis=1).sum())
    daily_totals = df.sum(axis=1)

    most_active_idx = daily_totals.idxmax()
    least_active_idx = daily_totals.idxmin()
    top_activity = max(total_minutes_by_cat.items(), key=lambda x: x[1])[0] if total_minutes_by_cat else None

    streaks_map: dict[str, dict[str, Any]] = {}
    for cat in all_cats:
        dm = {d: float(l["activities"].get(cat, 0)) for d, l in zip(dates, sorted_logs)}
        streaks_map[cat] = _compute_streak(dm, hi)

    tracking_streak = _compute_streak({d: 1.0 for d in dates}, hi)

    return {
        "tracked_days": len(df),
        "span_days": span,
        "missing_days": max(0, span - len(df)),
        "continuity_pct": round(100 * len(df) / span, 1),
        "start_date": str(dates[0]),
        "end_date": str(dates[-1]),
        "total_tracked_minutes": round(total_tracked_minutes),
        "total_tracked_hours": round(total_tracked_minutes / 60, 1),
        "daily_avg_total_minutes": round(float(daily_totals.mean()), 1),
        "total_hours": total_by_cat,
        "total_minutes": total_minutes_by_cat,
        "daily_avg_minutes": df.mean().round(1).to_dict(),
        "most_active_day": {"date": str(most_active_idx.date()), "minutes": int(daily_totals.loc[most_active_idx])},
        "least_active_day": {"date": str(least_active_idx.date()), "minutes": int(daily_totals.loc[least_active_idx])},
        "most_time_consuming_activity": {
            "name": top_activity,
            "minutes": int(total_minutes_by_cat[top_activity]) if top_activity else 0,
            "pct": round(100 * total_minutes_by_cat[top_activity] / total_tracked_minutes, 1) if top_activity and total_tracked_minutes else 0,
        },
        "coding_streak": streaks_map.get("Coding", {"current_at_last_record": 0, "longest": 0}),
        "study_streak": streaks_map.get("Study", {"current_at_last_record": 0, "longest": 0}),
        "fitness_streak": streaks_map.get("Fitness", {"current_at_last_record": 0, "longest": 0}),
        "tracking_streak": tracking_streak,
        "streaks": streaks_map,
    }


def compute_activity_analytics(
    logs: list[dict[str, Any]],
    activity: str,
    prev_logs: list[dict[str, Any]] | None = None,
    start: dt.date | None = None,
    end: dt.date | None = None,
) -> dict[str, Any]:
    sorted_logs = sorted(logs, key=lambda l: _to_date(l["date"]))
    if not sorted_logs:
        return {
            "activity": activity,
            "color": ACTIVITY_COLORS.get(activity, "#828791"),
            "description": ACTIVITY_META.get(activity, {}).get("description", ""),
            "tracked_days": 0,
            "active_days": 0,
            "inactive_days": 0,
            "total_minutes": 0,
            "average_minutes": 0,
            "active_day_average": 0,
            "median_minutes": 0,
            "std_minutes": 0,
            "weekly_average_minutes": 0,
            "monthly_average_minutes": 0,
            "maximum_minutes": 0,
            "minimum_minutes": 0,
            "minimum_active_minutes": 0,
            "pct_of_tracked": 0,
            "consistency_pct": 0,
            "streak": {"current_at_last_record": 0, "longest": 0},
            "best_day": None,
            "previous_period_minutes": None,
            "delta_pct": None,
            "records": [],
            "weekly": [],
            "monthly": [],
            "weekday_vs_weekend": {"weekday_avg": 0, "weekend_avg": 0, "weekday_days": 0, "weekend_days": 0},
            "by_weekday": [],
        }

    dates = [_to_date(l["date"]) for l in sorted_logs]
    values = [float(l["activities"].get(activity, 0)) for l in sorted_logs]
    totals = [float(l["total"]) for l in sorted_logs]
    active = [v for v in values if v > 0]
    arr = np.array(values, dtype=float)

    lo = start or dates[0]
    hi = end or dates[-1]
    span = max(1, (hi - lo).days + 1)

    # Rolling 7-day average across recorded entries
    records = []
    for idx, (l, d, v, t) in enumerate(zip(sorted_logs, dates, values, totals)):
        window_slice = values[max(0, idx - 6) : idx + 1]
        records.append(
            {
                "date": str(d),
                "minutes": int(v),
                "total": int(t),
                "rolling_7d": round(sum(window_slice) / len(window_slice), 1),
                "notes": l.get("notes"),
            }
        )

    # Monthly aggregation
    monthly_map: dict[str, dict[str, Any]] = {}
    weekly_map: dict[str, dict[str, Any]] = {}
    weekday_vals: list[float] = []
    weekend_vals: list[float] = []
    dow_buckets: list[list[float]] = [[] for _ in range(7)]
    dow_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

    for d, v in zip(dates, values):
        mk = d.strftime("%Y-%m")
        mb = monthly_map.setdefault(mk, {"month": mk, "minutes": 0, "days": 0, "active_days": 0})
        mb["minutes"] += int(v)
        mb["days"] += 1
        if v > 0:
            mb["active_days"] += 1

        iso_y, iso_w, _ = d.isocalendar()
        wk = f"{iso_y}-W{iso_w:02d}"
        wb = weekly_map.setdefault(wk, {"week": wk, "start": str(d - dt.timedelta(days=d.weekday())), "minutes": 0, "days": 0, "active_days": 0})
        wb["minutes"] += int(v)
        wb["days"] += 1
        if v > 0:
            wb["active_days"] += 1

        wd = d.weekday()
        dow_buckets[wd].append(v)
        if wd < 5:
            weekday_vals.append(v)
        else:
            weekend_vals.append(v)

    monthly = [
        {**m, "hours": round(m["minutes"] / 60, 1), "daily_avg": round(m["minutes"] / m["days"], 1)}
        for m in sorted(monthly_map.values(), key=lambda x: x["month"])
    ]
    weekly = [
        {**w, "hours": round(w["minutes"] / 60, 1), "daily_avg": round(w["minutes"] / w["days"], 1)}
        for w in sorted(weekly_map.values(), key=lambda x: x["week"])
    ]
    by_weekday = [
        {"day": dow_names[i], "avg_minutes": round(sum(dow_buckets[i]) / len(dow_buckets[i]), 1) if dow_buckets[i] else 0, "days": len(dow_buckets[i])}
        for i in range(7)
    ]

    best_idx = int(np.argmax(arr))
    streak = _compute_streak({d: v for d, v in zip(dates, values)}, hi)

    total_min = int(arr.sum())
    all_tracked_min = sum(totals)
    weeks_count = max(1.0, len(sorted_logs) / 7.0)
    months_count = max(1.0, len(monthly))

    prev_total = None
    delta_pct = None
    if prev_logs is not None and len(prev_logs) > 0:
        prev_total = sum(int(l["activities"].get(activity, 0)) for l in prev_logs)
        if prev_total > 0:
            delta_pct = round(100 * (total_min - prev_total) / prev_total, 1)

    return {
        "activity": activity,
        "color": ACTIVITY_COLORS.get(activity, "#828791"),
        "description": ACTIVITY_META.get(activity, {}).get("description", ""),
        "tracked_days": len(sorted_logs),
        "span_days": span,
        "active_days": len(active),
        "inactive_days": max(0, len(sorted_logs) - len(active)),
        "total_minutes": total_min,
        "average_minutes": round(float(arr.mean()), 1),
        "active_day_average": round(sum(active) / len(active), 1) if active else 0,
        "median_minutes": round(float(np.median(arr)), 1),
        "std_minutes": round(float(np.std(arr, ddof=1)), 1) if len(arr) > 1 else 0,
        "p25_minutes": round(float(np.percentile(arr, 25)), 1),
        "p75_minutes": round(float(np.percentile(arr, 75)), 1),
        "p90_minutes": round(float(np.percentile(arr, 90)), 1),
        "weekly_average_minutes": round(total_min / weeks_count, 1),
        "monthly_average_minutes": round(total_min / months_count, 1),
        "maximum_minutes": int(arr.max()),
        "minimum_minutes": int(arr.min()),
        "minimum_active_minutes": int(min(active)) if active else 0,
        "pct_of_tracked": round(100 * total_min / all_tracked_min, 1) if all_tracked_min else 0,
        "consistency_pct": round(100 * len(active) / len(sorted_logs), 1),
        "span_consistency_pct": round(100 * len(active) / span, 1),
        "streak": streak,
        "best_day": {
            "date": str(dates[best_idx]),
            "minutes": int(values[best_idx]),
            "notes": sorted_logs[best_idx].get("notes"),
        },
        "previous_period_minutes": prev_total,
        "delta_pct": delta_pct,
        "records": records,
        "weekly": weekly,
        "monthly": monthly,
        "weekday_vs_weekend": {
            "weekday_avg": round(sum(weekday_vals) / len(weekday_vals), 1) if weekday_vals else 0,
            "weekend_avg": round(sum(weekend_vals) / len(weekend_vals), 1) if weekend_vals else 0,
            "weekday_days": len(weekday_vals),
            "weekend_days": len(weekend_vals),
        },
        "by_weekday": by_weekday,
    }


def compute_correlations(logs: list[dict[str, Any]]) -> dict[str, Any]:
    if len(logs) < 5:
        return {"sample_size": len(logs), "pairs": [], "matrix": [], "note": "At least 5 observations are required for correlation analysis."}

    cols: dict[str, list[float | None]] = {}
    for cat in CORE:
        cols[cat] = [float(l["activities"].get(cat, 0)) for l in logs]
    for field, mapping in SCORES.items():
        cols[field.capitalize()] = [float(mapping[l[field]]) if l.get(field) in mapping else np.nan for l in logs]

    df = pd.DataFrame(cols)
    corr = df.corr(method="pearson")
    keys = list(corr.columns)

    pairs = []
    for i in range(len(keys)):
        for j in range(i + 1, len(keys)):
            a, b = keys[i], keys[j]
            sub = df[[a, b]].dropna()
            if len(sub) < 5:
                continue
            r = corr.loc[a, b]
            if pd.isna(r):
                continue
            pairs.append({"x": a, "y": b, "r": round(float(r), 3), "n": int(len(sub)), "strength": _corr_strength(float(r))})

    pairs.sort(key=lambda p: abs(p["r"]), reverse=True)
    matrix = []
    for row_k in keys:
        row: dict[str, Any] = {"metric": row_k}
        for col_k in keys:
            val = corr.loc[row_k, col_k]
            row[col_k] = None if pd.isna(val) else round(float(val), 2)
        matrix.append(row)

    return {
        "sample_size": len(logs),
        "metrics": keys,
        "matrix": matrix,
        "pairs": pairs[:12],
        "note": "Pearson correlation measures linear association across paired valid observations. Correlation does not imply causation.",
    }


def _corr_strength(r: float) -> str:
    ar = abs(r)
    if ar >= 0.7:
        return "strong"
    if ar >= 0.4:
        return "moderate"
    if ar >= 0.2:
        return "weak"
    return "negligible"


def compute_historical(
    logs: list[dict[str, Any]],
    start: dt.date | None = None,
    end: dt.date | None = None,
) -> dict[str, Any]:
    sorted_logs = sorted(logs, key=lambda l: _to_date(l["date"]))
    if not sorted_logs:
        return {
            "months": [],
            "weeks": [],
            "weekday_pattern": [],
            "weekday_vs_weekend": {},
            "first_half_vs_second_half": None,
            "data_quality": {"tracked_days": 0, "missing_dates": [], "continuity_pct": 0, "outliers": [], "anomalies": []},
            "metric_definitions": METRIC_DEFINITIONS,
        }

    all_cats = sorted({k for l in sorted_logs for k in l["activities"]})
    dates = [_to_date(l["date"]) for l in sorted_logs]
    months_map: dict[str, dict[str, Any]] = {}
    weeks_map: dict[str, dict[str, Any]] = {}
    dow_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    weekdays = {n: {"minutes": 0, "days": 0, "activities": {}} for n in dow_names}
    wd_group = {"weekday": {"days": 0, "total": 0, "activities": {}}, "weekend": {"days": 0, "total": 0, "activities": {}}}

    anomalies: list[dict[str, Any]] = []

    for l, d in zip(sorted_logs, dates):
        mk = d.strftime("%Y-%m")
        mb = months_map.setdefault(
            mk,
            {
                "month": mk,
                "label": d.strftime("%b %Y"),
                "tracked_minutes": 0,
                "days": 0,
                "coding_active_days": 0,
                "study_active_days": 0,
                "activities": {},
                "satisfaction_scores": [],
                "feeling_scores": [],
            },
        )
        mb["tracked_minutes"] += l["total"]
        mb["days"] += 1
        if l["activities"].get("Coding", 0) > 0:
            mb["coding_active_days"] += 1
        if l["activities"].get("Study", 0) > 0:
            mb["study_active_days"] += 1
        for k, v in l["activities"].items():
            mb["activities"][k] = mb["activities"].get(k, 0) + v
        if l.get("satisfaction") in SCORES["satisfaction"]:
            mb["satisfaction_scores"].append(SCORES["satisfaction"][l["satisfaction"]])
        if l.get("feeling") in SCORES["feeling"]:
            mb["feeling_scores"].append(SCORES["feeling"][l["feeling"]])

        iso_y, iso_w, _ = d.isocalendar()
        wk = f"{iso_y}-W{iso_w:02d}"
        wb = weeks_map.setdefault(wk, {"week": wk, "start": str(d - dt.timedelta(days=d.weekday())), "tracked_minutes": 0, "days": 0, "activities": {}})
        wb["tracked_minutes"] += l["total"]
        wb["days"] += 1
        for k, v in l["activities"].items():
            wb["activities"][k] = wb["activities"].get(k, 0) + v

        dn = dow_names[d.weekday()]
        weekdays[dn]["minutes"] += l["total"]
        weekdays[dn]["days"] += 1
        for k, v in l["activities"].items():
            weekdays[dn]["activities"][k] = weekdays[dn]["activities"].get(k, 0) + v

        grp = wd_group["weekday" if d.weekday() < 5 else "weekend"]
        grp["days"] += 1
        grp["total"] += l["total"]
        for k, v in l["activities"].items():
            grp["activities"][k] = grp["activities"].get(k, 0) + v

        # Data quality flags (preserved without altering values)
        if (l.get("classes") or 0) > 10:
            anomalies.append(
                {
                    "date": str(d),
                    "type": "possible_swap",
                    "severity": "warning",
                    "message": f"Classes attended recorded as {l['classes']} while Class duration is {l['activities'].get('University', 0)} min (possible swapped entry; original values preserved).",
                }
            )
        if l["activities"].get("Sleep", 1) == 0 and "Sleep" in l["activities"]:
            anomalies.append(
                {
                    "date": str(d),
                    "type": "zero_sleep",
                    "severity": "info",
                    "message": f"0 min Sleep logged. Note: {l.get('notes') or 'None'}",
                }
            )
        if l["total"] > 1440:
            anomalies.append(
                {
                    "date": str(d),
                    "type": "exceeds_day",
                    "severity": "warning",
                    "message": f"Total tracked duration ({l['total']} min) exceeds 24 hours (1440 min).",
                }
            )

    months = []
    for mk in sorted(months_map.keys()):
        m = months_map[mk]
        acts_avg = {k: round(v / m["days"], 1) for k, v in m["activities"].items()}
        months.append(
            {
                "month": m["month"],
                "label": m["label"],
                "days": m["days"],
                "tracked_minutes": m["tracked_minutes"],
                "tracked_hours": round(m["tracked_minutes"] / 60, 1),
                "daily_avg_minutes": round(m["tracked_minutes"] / m["days"], 1),
                "coding_consistency": round(100 * m["coding_active_days"] / m["days"], 1),
                "study_consistency": round(100 * m["study_active_days"] / m["days"], 1),
                "activities": m["activities"],
                "activities_daily_avg": acts_avg,
                "satisfaction_avg": round(sum(m["satisfaction_scores"]) / len(m["satisfaction_scores"]), 2) if m["satisfaction_scores"] else None,
                "feeling_avg": round(sum(m["feeling_scores"]) / len(m["feeling_scores"]), 2) if m["feeling_scores"] else None,
            }
        )

    weeks = []
    for wk in sorted(weeks_map.keys()):
        w = weeks_map[wk]
        weeks.append(
            {
                "week": w["week"],
                "start": w["start"],
                "days": w["days"],
                "tracked_minutes": w["tracked_minutes"],
                "tracked_hours": round(w["tracked_minutes"] / 60, 1),
                "daily_avg_minutes": round(w["tracked_minutes"] / w["days"], 1),
                "activities": w["activities"],
            }
        )

    weekday_rows = []
    for n in dow_names:
        v = weekdays[n]
        row: dict[str, Any] = {
            "day": n,
            "days": v["days"],
            "average_minutes": round(v["minutes"] / v["days"], 1) if v["days"] else 0,
        }
        for c in all_cats:
            row[c] = round(v["activities"].get(c, 0) / v["days"], 1) if v["days"] else 0
        weekday_rows.append(row)

    wd_vs_we = {}
    for k, grp in wd_group.items():
        d_count = grp["days"] or 1
        wd_vs_we[k] = {
            "days": grp["days"],
            "total_avg_minutes": round(grp["total"] / d_count, 1) if grp["days"] else 0,
            "activities_avg": {c: round(grp["activities"].get(c, 0) / d_count, 1) if grp["days"] else 0 for c in all_cats},
        }

    # First half vs Second half comparison
    half_comparison = None
    if len(sorted_logs) >= 6:
        mid = len(sorted_logs) // 2
        h1 = sorted_logs[:mid]
        h2 = sorted_logs[mid:]
        rows = []
        for c in all_cats:
            a1 = sum(l["activities"].get(c, 0) for l in h1) / len(h1)
            a2 = sum(l["activities"].get(c, 0) for l in h2) / len(h2)
            diff = a2 - a1
            pct = round(100 * diff / a1, 1) if a1 > 0 else None
            rows.append(
                {
                    "activity": c,
                    "color": ACTIVITY_COLORS.get(c, "#828791"),
                    "first_half_avg": round(a1, 1),
                    "second_half_avg": round(a2, 1),
                    "diff_minutes": round(diff, 1),
                    "delta_pct": pct,
                }
            )
        half_comparison = {
            "first_half": {"start": str(_to_date(h1[0]["date"])), "end": str(_to_date(h1[-1]["date"])), "days": len(h1)},
            "second_half": {"start": str(_to_date(h2[0]["date"])), "end": str(_to_date(h2[-1]["date"])), "days": len(h2)},
            "activities": rows,
        }

    # Data quality summary using indices()
    quality = indices(sorted_logs, start, end)
    lo = start or dates[0]
    hi = end or dates[-1]
    span = max(1, (hi - lo).days + 1)
    completeness = round(100 * quality.get("valid_days", 0) / len(sorted_logs), 1) if sorted_logs else 0

    return {
        "range": {"start": str(dates[0]), "end": str(dates[-1]), "span_days": span},
        "months": months,
        "weeks": weeks,
        "weekday_pattern": weekday_rows,
        "weekday_vs_weekend": wd_vs_we,
        "first_half_vs_second_half": half_comparison,
        "indices": {k: v for k, v in quality.items() if k not in ("missing_dates", "outliers", "definitions")},
        "data_quality": {
            "tracked_days": len(sorted_logs),
            "valid_complete_days": quality.get("valid_days", 0),
            "completeness_pct": completeness,
            "missing_dates": quality.get("missing_dates", []),
            "continuity_pct": round(100 * len(sorted_logs) / span, 1),
            "outliers": quality.get("outliers", []),
            "anomalies": anomalies,
        },
        "metric_definitions": METRIC_DEFINITIONS,
    }


def compute_productivity(
    logs: list[dict[str, Any]],
    goals: list[dict[str, Any]],
    summary_data: dict[str, Any],
    start: dt.date | None = None,
    end: dt.date | None = None,
) -> dict[str, Any]:
    """Transparent productivity model separating Time, Consistency, Goals, and Subjective Experience."""
    sorted_logs = sorted(logs, key=lambda l: _to_date(l["date"]))
    if not sorted_logs:
        return {
            "coding_consistency": 0,
            "study_consistency": 0,
            "fitness_consistency": 0,
            "overall_consistency": 0,
            "average_tracked_minutes": 0,
            "coding_streak": {"current_at_last_record": 0, "longest": 0},
            "study_streak": {"current_at_last_record": 0, "longest": 0},
            "fitness_streak": {"current_at_last_record": 0, "longest": 0},
            "goals": goals,
            "goal_completion_avg": 0,
            "subjective": {"feeling_avg": None, "satisfaction_avg": None, "energy_avg": None},
            "composite": None,
            "weekday_vs_weekend": {},
            "note": "More tracked hours do not automatically indicate higher productivity.",
        }

    n = len(sorted_logs)
    coding = [l["activities"].get("Coding", 0) for l in sorted_logs]
    study = [l["activities"].get("Study", 0) for l in sorted_logs]
    fitness = [l["activities"].get("Fitness", 0) for l in sorted_logs]

    coding_cons = round(100 * sum(v > 0 for v in coding) / n, 1)
    study_cons = round(100 * sum(v > 0 for v in study) / n, 1)
    fitness_cons = round(100 * sum(v > 0 for v in fitness) / n, 1)
    continuity = summary_data.get("continuity_pct", 0)

    # Subjective scores normalized 0–100 strictly for display clarity alongside raw means
    feel_vals = [SCORES["feeling"][l["feeling"]] for l in sorted_logs if l.get("feeling") in SCORES["feeling"]]
    sat_vals = [SCORES["satisfaction"][l["satisfaction"]] for l in sorted_logs if l.get("satisfaction") in SCORES["satisfaction"]]
    eng_vals = [SCORES["energy"][l["energy"]] for l in sorted_logs if l.get("energy") in SCORES["energy"]]

    feel_avg = round(sum(feel_vals) / len(feel_vals), 2) if feel_vals else None
    sat_avg = round(sum(sat_vals) / len(sat_vals), 2) if sat_vals else None
    eng_avg = round(sum(eng_vals) / len(eng_vals), 2) if eng_vals else None

    sat_pct = round(100 * ((sat_avg - 1) / 4), 1) if sat_avg is not None else None
    goal_comp_avg = round(sum(min(100.0, g["completion"]) for g in goals) / len(goals), 1) if goals else None

    # Goal-period achievement counts
    goal_breakdown = {"Daily": {"total": 0, "met": 0}, "Weekly": {"total": 0, "met": 0}, "Monthly": {"total": 0, "met": 0}}
    for g in goals:
        p = g.get("period", "Daily")
        if p in goal_breakdown:
            goal_breakdown[p]["total"] += 1
            if g.get("completion", 0) >= 100:
                goal_breakdown[p]["met"] += 1

    # Transparent weighted composite (only from measurable non-hour-biased dimensions)
    components = [
        {"name": "Tracking continuity", "score": continuity, "weight": 0.25, "basis": f"{n} of {summary_data.get('span_days', n)} calendar days logged"},
        {"name": "Core consistency", "score": round((coding_cons + study_cons) / 2, 1), "weight": 0.35, "basis": f"Mean of Coding ({coding_cons}%) & Study ({study_cons}%) active days"},
    ]
    if sat_pct is not None:
        components.append({"name": "Subjective satisfaction", "score": sat_pct, "weight": 0.20, "basis": f"Mean satisfaction {sat_avg}/5 ({len(sat_vals)} ratings)"})
    if goal_comp_avg is not None:
        components.append({"name": "Goal progress", "score": goal_comp_avg, "weight": 0.20, "basis": f"Mean capped completion across {len(goals)} goals"})

    total_w = sum(c["weight"] for c in components)
    composite_score = round(sum(c["score"] * (c["weight"] / total_w) for c in components), 1) if total_w > 0 else None

    # Weekday vs Weekend focus split
    wd_focus = {"weekday": {"days": 0, "coding": 0, "study": 0, "fitness": 0, "total": 0}, "weekend": {"days": 0, "coding": 0, "study": 0, "fitness": 0, "total": 0}}
    for l in sorted_logs:
        d = _to_date(l["date"])
        b = wd_focus["weekday" if d.weekday() < 5 else "weekend"]
        b["days"] += 1
        b["coding"] += l["activities"].get("Coding", 0)
        b["study"] += l["activities"].get("Study", 0)
        b["fitness"] += l["activities"].get("Fitness", 0)
        b["total"] += l["total"]

    wd_summary = {}
    for k, b in wd_focus.items():
        dc = b["days"] or 1
        wd_summary[k] = {
            "days": b["days"],
            "coding_avg": round(b["coding"] / dc, 1) if b["days"] else 0,
            "study_avg": round(b["study"] / dc, 1) if b["days"] else 0,
            "fitness_avg": round(b["fitness"] / dc, 1) if b["days"] else 0,
            "total_avg": round(b["total"] / dc, 1) if b["days"] else 0,
        }

    # Feeling distribution
    feeling_counts = {k: 0 for k in ["Excellent", "Good", "Neutral", "Low", "Stressed"]}
    for l in sorted_logs:
        if l.get("feeling") in feeling_counts:
            feeling_counts[l["feeling"]] += 1

    return {
        "coding_consistency": coding_cons,
        "study_consistency": study_cons,
        "fitness_consistency": fitness_cons,
        "overall_consistency": continuity,
        "average_tracked_minutes": round(sum(l["total"] for l in sorted_logs) / n, 1),
        "average_coding_minutes": round(sum(coding) / n, 1),
        "average_study_minutes": round(sum(study) / n, 1),
        "average_fitness_minutes": round(sum(fitness) / n, 1),
        "coding_streak": summary_data.get("coding_streak", {"current_at_last_record": 0, "longest": 0}),
        "study_streak": summary_data.get("study_streak", {"current_at_last_record": 0, "longest": 0}),
        "fitness_streak": summary_data.get("fitness_streak", {"current_at_last_record": 0, "longest": 0}),
        "goals": goals,
        "goal_completion_avg": goal_comp_avg,
        "goal_breakdown": goal_breakdown,
        "subjective": {
            "feeling_avg": feel_avg,
            "feeling_scale": 5,
            "feeling_n": len(feel_vals),
            "feeling_counts": feeling_counts,
            "satisfaction_avg": sat_avg,
            "satisfaction_scale": 5,
            "satisfaction_n": len(sat_vals),
            "energy_avg": eng_avg,
            "energy_scale": 3,
            "energy_n": len(eng_vals),
        },
        "composite": {
            "score": composite_score,
            "components": [
                {**c, "normalized_weight": round(c["weight"] / total_w, 2)}
                for c in components
            ],
            "methodology": "Weights emphasize consistency, tracking continuity, subjective satisfaction, and goal progress—deliberately excluding raw total hours so longer days are not equated with better productivity.",
        },
        "weekday_vs_weekend": wd_summary,
        "note": "More tracked hours do not automatically indicate higher productivity.",
    }


def generate_insights(
    logs: list[dict[str, Any]],
    summary_data: dict[str, Any],
    distribution: list[dict[str, Any]],
    historical: dict[str, Any],
    goals: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Generate strictly data-backed editorial observations with cited values and date ranges."""
    insights: list[dict[str, Any]] = []
    if len(logs) < 3:
        return insights

    date_range = f"{summary_data.get('start_date', '')} to {summary_data.get('end_date', '')}"
    total_min = summary_data.get("total_tracked_minutes", 0) or 1

    # 1. Data continuity
    cont = summary_data.get("continuity_pct", 0)
    missing = summary_data.get("missing_days", 0)
    insights.append(
        {
            "id": "continuity",
            "category": "Data quality",
            "headline": f"{cont}% calendar continuity across {summary_data.get('span_days', len(logs))} days",
            "detail": f"{len(logs)} days logged with {missing} unrecorded calendar {'day' if missing == 1 else 'days'}. Missing dates are excluded from averages rather than treated as zero.",
            "metric_value": f"{cont}%",
            "comparison_basis": f"{len(logs)} / {summary_data.get('span_days', len(logs))} days",
            "date_range": date_range,
            "accent": "#5CA678" if cont >= 90 else "#C99D55",
        }
    )

    # 2. Largest time allocation (excluding Sleep if non-sleep activity dominates comparison)
    if distribution:
        top = distribution[0]
        pct = round(100 * top["value"] / total_min, 1)
        insights.append(
            {
                "id": "top-activity",
                "category": "Allocation",
                "headline": f"{top['name']} accounted for {pct}% of all tracked time",
                "detail": f"Total of {_fmt_hm(top['value'])} recorded across {len(logs)} days (mean {_fmt_hm(top['value'] / len(logs))}/day).",
                "metric_value": _fmt_hm(top["value"]),
                "comparison_basis": f"{pct}% of {_fmt_hm(total_min)}",
                "date_range": date_range,
                "accent": ACTIVITY_COLORS.get(top["name"], "#828791"),
            }
        )

    # 3. Month-over-month coding shift (requires at least 2 full-ish months)
    months = historical.get("months", [])
    if len(months) >= 2:
        prev_m, curr_m = months[-2], months[-1]
        pc = prev_m["activities_daily_avg"].get("Coding", 0)
        cc = curr_m["activities_daily_avg"].get("Coding", 0)
        if pc > 0 and prev_m["days"] >= 5 and curr_m["days"] >= 3:
            pct_chg = round(100 * (cc - pc) / pc, 1)
            direction = "rose" if pct_chg >= 0 else "fell"
            insights.append(
                {
                    "id": "mom-coding",
                    "category": "Trend",
                    "headline": f"Daily coding {direction} {abs(pct_chg)}% in {curr_m['label']} vs. {prev_m['label']}",
                    "detail": f"Average daily coding moved from {_fmt_hm(pc)}/day ({prev_m['days']} logged days) to {_fmt_hm(cc)}/day ({curr_m['days']} logged days).",
                    "metric_value": f"{'+' if pct_chg >= 0 else ''}{pct_chg}%",
                    "comparison_basis": f"{curr_m['label']} vs {prev_m['label']}",
                    "date_range": f"{prev_m['month']} – {curr_m['month']}",
                    "accent": ACTIVITY_COLORS["Coding"],
                }
            )

        ps = prev_m["activities_daily_avg"].get("Study", 0)
        cs = curr_m["activities_daily_avg"].get("Study", 0)
        if ps > 0 and prev_m["days"] >= 5 and curr_m["days"] >= 3:
            pct_chg = round(100 * (cs - ps) / ps, 1)
            direction = "increased" if pct_chg >= 0 else "decreased"
            insights.append(
                {
                    "id": "mom-study",
                    "category": "Trend",
                    "headline": f"Daily study {direction} {abs(pct_chg)}% in {curr_m['label']} vs. {prev_m['label']}",
                    "detail": f"Mean study shifted from {_fmt_hm(ps)}/day to {_fmt_hm(cs)}/day between consecutive months.",
                    "metric_value": f"{'+' if pct_chg >= 0 else ''}{pct_chg}%",
                    "comparison_basis": f"{curr_m['label']} vs {prev_m['label']}",
                    "date_range": f"{prev_m['month']} – {curr_m['month']}",
                    "accent": ACTIVITY_COLORS["Study"],
                }
            )

    # 4. Weekday vs Weekend pattern for Coding & Study
    wd_we = historical.get("weekday_vs_weekend", {})
    wd = wd_we.get("weekday", {})
    we = wd_we.get("weekend", {})
    if wd.get("days", 0) >= 5 and we.get("days", 0) >= 2:
        wd_c = wd["activities_avg"].get("Coding", 0)
        we_c = we["activities_avg"].get("Coding", 0)
        if wd_c > 0 or we_c > 0:
            higher = "weekends" if we_c > wd_c else "weekdays"
            base = min(wd_c, we_c)
            ratio_text = f"{round(abs(we_c - wd_c) / base * 100)}% more" if base > 0 else f"{_fmt_hm(abs(we_c - wd_c))} more"
            insights.append(
                {
                    "id": "wd-we-coding",
                    "category": "Pattern",
                    "headline": f"Coding averaged {ratio_text} on {higher}",
                    "detail": f"Weekdays ({wd['days']} days): {_fmt_hm(wd_c)}/day · Weekends ({we['days']} days): {_fmt_hm(we_c)}/day.",
                    "metric_value": _fmt_hm(max(wd_c, we_c)),
                    "comparison_basis": f"n={wd['days']} wd, {we['days']} we",
                    "date_range": date_range,
                    "accent": ACTIVITY_COLORS["Coding"],
                }
            )

    # 5. Half-to-half structural shift
    half = historical.get("first_half_vs_second_half")
    if half and half.get("activities"):
        coding_h = next((a for a in half["activities"] if a["activity"] == "Coding"), None)
        if coding_h and coding_h["delta_pct"] is not None:
            dir_word = "up" if coding_h["delta_pct"] >= 0 else "down"
            insights.append(
                {
                    "id": "half-shift",
                    "category": "Comparison",
                    "headline": f"Second half coding moved {dir_word} {abs(coding_h['delta_pct'])}% vs. first half",
                    "detail": f"{half['first_half']['start']}–{half['first_half']['end']} ({_fmt_hm(coding_h['first_half_avg'])}/day) compared against {half['second_half']['start']}–{half['second_half']['end']} ({_fmt_hm(coding_h['second_half_avg'])}/day).",
                    "metric_value": f"{'+' if coding_h['delta_pct'] >= 0 else ''}{coding_h['delta_pct']}%",
                    "comparison_basis": f"{half['first_half']['days']} vs {half['second_half']['days']} days",
                    "date_range": date_range,
                    "accent": ACTIVITY_COLORS["Coding"],
                }
            )

    # 6. Most extreme logged day / notable outlier
    outliers = historical.get("data_quality", {}).get("outliers", [])
    if outliers:
        top_out = max(outliers, key=lambda o: abs(o.get("z_score") or 0))
        note_part = f" Note: “{top_out['notes']}”" if top_out.get("notes") else ""
        insights.append(
            {
                "id": "outlier",
                "category": "Anomaly",
                "headline": f"Notable {top_out['activity']} spike on {top_out['date']}: {_fmt_hm(top_out['minutes'])}",
                "detail": f"Registered z-score {top_out['z_score']} relative to the selected window mean.{note_part}",
                "metric_value": _fmt_hm(top_out["minutes"]),
                "comparison_basis": f"|z| = {abs(top_out['z_score'])}",
                "date_range": top_out["date"],
                "accent": "#C99D55",
            }
        )

    return insights

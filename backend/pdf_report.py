"""Editorial-quality PDF report generator using ReportLab."""

from __future__ import annotations

import datetime as dt
import io
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

from analytics import ACTIVITY_COLORS, _fmt_hm

BG_HEADER = colors.HexColor("#101114")
INK = colors.HexColor("#1C1E23")
MUTED = colors.HexColor("#6B707B")
RULE = colors.HexColor("#DFDFD8")
PAPER = colors.HexColor("#FBFBF8")


def _wrap_text(text: str, max_chars: int = 86) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if len(cand) <= max_chars:
            cur = cand
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def generate_pdf_report(
    title: str,
    subtitle: str,
    report_range: dict[str, Any],
    summary: dict[str, Any],
    distribution: list[dict[str, Any]],
    historical: dict[str, Any],
    insights: list[dict[str, Any]],
    owner_name: str = "Personal Observatory",
) -> bytes:
    buf = io.BytesIO()
    W, H = letter  # 612 x 792
    c = canvas.Canvas(buf, pagesize=letter)
    c.setTitle(title)

    def draw_header_band(page_num: int) -> float:
        c.setFillColor(PAPER)
        c.rect(0, 0, W, H, stroke=0, fill=1)
        c.setFillColor(BG_HEADER)
        c.rect(0, H - 96, W, 96, stroke=0, fill=1)
        c.setFillColor(colors.HexColor("#969BA5"))
        c.setFont("Helvetica", 8)
        c.drawString(48, H - 30, "MY DATA, MY STORY  ·  PERSONAL ANALYTICS REPORT")
        c.drawRightString(W - 48, H - 30, f"PAGE {page_num}")
        c.setFillColor(colors.HexColor("#F1F0EB"))
        c.setFont("Times-Roman", 22)
        c.drawString(48, H - 58, title)
        c.setFillColor(colors.HexColor("#969BA5"))
        c.setFont("Helvetica", 9)
        c.drawString(48, H - 78, f"{subtitle}   ·   {owner_name}   ·   Generated {dt.datetime.now(dt.timezone.utc).strftime('%d %b %Y %H:%M UTC')}")
        return H - 126

    y = draw_header_band(1)

    # Period meta row
    c.setStrokeColor(RULE)
    c.setLineWidth(0.7)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 8)
    c.drawString(48, y, "REPORTING PERIOD")
    c.drawString(210, y, "RECORDED DAYS")
    c.drawString(330, y, "CONTINUITY (DCI)")
    c.drawString(450, y, "TOTAL TRACKED")
    y -= 18
    c.setFillColor(INK)
    c.setFont("Courier-Bold", 11)
    c.drawString(48, y, f"{report_range.get('start') or '—'} → {report_range.get('end') or '—'}")
    c.drawString(210, y, str(summary.get("tracked_days", 0)))
    c.drawString(330, y, f"{summary.get('continuity_pct', 0)}%")
    c.drawString(450, y, _fmt_hm(summary.get("total_tracked_minutes", 0)))
    y -= 16
    c.line(48, y, W - 48, y)
    y -= 26

    # Activity distribution bar + table
    c.setFillColor(INK)
    c.setFont("Times-Roman", 15)
    c.drawString(48, y, "Activity Distribution")
    y -= 16
    total_val = sum(d["value"] for d in distribution) or 1

    # Vector stacked bar
    bar_x, bar_w, bar_h = 48, W - 96, 16
    cursor_x = bar_x
    for item in distribution:
        seg_w = (item["value"] / total_val) * bar_w
        if seg_w <= 0:
            continue
        c.setFillColor(colors.HexColor(ACTIVITY_COLORS.get(item["name"], "#828791")))
        c.rect(cursor_x, y - bar_h, seg_w, bar_h, stroke=0, fill=1)
        cursor_x += seg_w
    y -= 36

    # Table headers
    c.setFillColor(MUTED)
    c.setFont("Helvetica-Bold", 7.5)
    c.drawString(62, y, "ACTIVITY")
    c.drawRightString(290, y, "TOTAL")
    c.drawRightString(380, y, "HOURS")
    c.drawRightString(468, y, "DAILY MEAN")
    c.drawRightString(W - 48, y, "SHARE")
    y -= 6
    c.line(48, y, W - 48, y)
    y -= 15

    daily_avg_map = summary.get("daily_avg_minutes", {})
    for item in distribution:
        share = round(100 * item["value"] / total_val, 1)
        c.setFillColor(colors.HexColor(ACTIVITY_COLORS.get(item["name"], "#828791")))
        c.rect(48, y - 1, 7, 7, stroke=0, fill=1)
        c.setFillColor(INK)
        c.setFont("Helvetica", 9.5)
        c.drawString(62, y, item["name"])
        c.setFont("Courier", 9)
        c.drawRightString(290, y, _fmt_hm(item["value"]))
        c.drawRightString(380, y, f"{item['value'] / 60:.1f}h")
        c.drawRightString(468, y, _fmt_hm(daily_avg_map.get(item["name"], 0)))
        c.drawRightString(W - 48, y, f"{share}%")
        y -= 18

    y -= 14
    c.line(48, y, W - 48, y)
    y -= 24

    # Historical Month-by-Month table
    months = historical.get("months", [])
    if months:
        c.setFillColor(INK)
        c.setFont("Times-Roman", 15)
        c.drawString(48, y, "Month-by-Month Summary")
        y -= 18
        c.setFillColor(MUTED)
        c.setFont("Helvetica-Bold", 7.5)
        c.drawString(48, y, "MONTH")
        c.drawRightString(170, y, "DAYS")
        c.drawRightString(255, y, "TRACKED")
        c.drawRightString(340, y, "CODING/DAY")
        c.drawRightString(430, y, "STUDY/DAY")
        c.drawRightString(W - 48, y, "CODING % DAYS")
        y -= 6
        c.line(48, y, W - 48, y)
        y -= 14
        for m in months[-8:]:
            c.setFillColor(INK)
            c.setFont("Helvetica", 9)
            c.drawString(48, y, m["label"])
            c.setFont("Courier", 8.5)
            c.drawRightString(170, y, str(m["days"]))
            c.drawRightString(255, y, f"{m['tracked_hours']:.1f}h")
            c.drawRightString(340, y, _fmt_hm(m["activities_daily_avg"].get("Coding", 0)))
            c.drawRightString(430, y, _fmt_hm(m["activities_daily_avg"].get("Study", 0)))
            c.drawRightString(W - 48, y, f"{m['coding_consistency']}%")
            y -= 16
        y -= 12

    # Key observations
    if insights:
        if y < 220:
            c.showPage()
            y = draw_header_band(2)
        c.setStrokeColor(RULE)
        c.line(48, y, W - 48, y)
        y -= 24
        c.setFillColor(INK)
        c.setFont("Times-Roman", 15)
        c.drawString(48, y, "Analytical Observations")
        y -= 18
        for ins in insights[:6]:
            if y < 95:
                c.showPage()
                y = draw_header_band(2)
            c.setFillColor(colors.HexColor(ins.get("accent", "#4F7CF5")))
            c.rect(48, y - 2, 3, 12, stroke=0, fill=1)
            c.setFillColor(INK)
            c.setFont("Helvetica-Bold", 9)
            c.drawString(58, y, ins["headline"])
            c.setFillColor(MUTED)
            c.setFont("Courier", 7.5)
            c.drawRightString(W - 48, y, f"{ins['metric_value']} · {ins['comparison_basis']}")
            y -= 12
            c.setFillColor(MUTED)
            c.setFont("Helvetica", 8)
            for ln in _wrap_text(ins["detail"], 92):
                c.drawString(58, y, ln)
                y -= 10
            y -= 8

    # Data quality footer section
    dq = historical.get("data_quality", {})
    if y < 100:
        c.showPage()
        y = draw_header_band(2)
    y -= 6
    c.setStrokeColor(RULE)
    c.line(48, y, W - 48, y)
    y -= 16
    c.setFillColor(MUTED)
    c.setFont("Helvetica-Bold", 7.5)
    c.drawString(48, y, "DATA QUALITY & METHODOLOGY NOTES")
    y -= 12
    c.setFont("Helvetica", 8)
    missing_list = dq.get("missing_dates", [])
    missing_str = ", ".join(missing_list[:8]) + ("…" if len(missing_list) > 8 else "") if missing_list else "None"
    c.drawString(48, y, f"Complete days: {dq.get('valid_complete_days', 0)}/{dq.get('tracked_days', 0)} ({dq.get('completeness_pct', 0)}%)  ·  Missing dates: {missing_str}")
    y -= 11
    c.drawString(48, y, f"Flagged anomalies: {len(dq.get('anomalies', []))}  ·  Z-score |3| outliers: {len(dq.get('outliers', []))}. Original historical values are preserved without silent alteration.")
    y -= 11
    c.drawString(48, y, "Missing calendar dates are excluded from averages rather than treated as zero-hour activity. Time spent is not equated with productivity.")

    c.save()
    buf.seek(0)
    return buf.read()

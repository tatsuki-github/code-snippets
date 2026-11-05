"""ペース・時間・日付・距離の表示用フォーマット。"""

from __future__ import annotations

from datetime import date, datetime
from zoneinfo import ZoneInfo


def format_japanese_date(d: date) -> str:
    """例: 2026年5月14日"""
    return f"{d.year}年{d.month}月{d.day}日"


def activity_start_local(iso_utc: str | None, tz_name: str) -> datetime:
    """Strava の start_date (UTC Z) を指定タイムゾーンの aware datetime に。"""
    if not iso_utc:
        raise ValueError("start_date が空です")
    # Strava: "2018-02-14T15:24:37Z"
    if iso_utc.endswith("Z"):
        iso_utc = iso_utc[:-1] + "+00:00"
    utc = datetime.fromisoformat(iso_utc)
    if utc.tzinfo is None:
        utc = utc.replace(tzinfo=ZoneInfo("UTC"))
    return utc.astimezone(ZoneInfo(tz_name))


def format_moving_time(seconds: float | int | None) -> str | None:
    """
    疾走時間表示。1時間未満は M:SS、1時間以上は H:MM:SS。
    秒は小数第2位まで（Strava は整数秒が多い）。
    """
    if seconds is None:
        return None
    s = float(seconds)
    if s < 0:
        return None
    frac = s - int(s)
    total = int(round(s)) if frac < 1e-6 else int(s)
    h, rem = divmod(total, 3600)
    m, sec = divmod(rem, 60)
    if frac >= 1e-6:
        sec_f = sec + frac
        if h > 0:
            return f"{h}:{m:02d}:{sec_f:05.2f}"
        return f"{m}:{sec_f:05.2f}"
    if h > 0:
        return f"{h}:{m:02d}:{sec:02d}"
    return f"{m}:{sec:02d}"


def format_avg_pace_column(moving_seconds: float | None, distance_m: float | None) -> str | None:
    """
    Notion「平均ペース」列用。距離に関わらず 1km あたりのペースを mm:ss.xx で返す。
    疾走距離が 1km 未満でも、走った距離から換算した分/km になる。
    """
    if moving_seconds is None or not distance_m or distance_m <= 0 or moving_seconds <= 0:
        return None
    return pace_per_km_mm_ss_xx(moving_seconds, distance_m)


def pace_per_km_mm_ss_xx(moving_seconds: float, distance_m: float) -> str | None:
    """
    1km あたりのペースを mm:ss.xx 形式（小数秒2桁）。
    距離が極小のときは None。
    """
    if not distance_m or distance_m <= 0 or moving_seconds is None or moving_seconds <= 0:
        return None
    km = distance_m / 1000.0
    sec_per_km = moving_seconds / km
    m_part = int(sec_per_km // 60)
    s_part = sec_per_km - m_part * 60
    return f"{m_part}:{s_part:05.2f}"


def distance_km_str(distance_m: float | None, decimals: int = 2) -> str | None:
    if distance_m is None:
        return None
    km = distance_m / 1000.0
    if decimals == 2:
        return f"{km:.2f}"
    return f"{km:.{decimals}f}"


def distance_km_number(distance_m: float | None) -> float | None:
    if distance_m is None:
        return None
    return round(distance_m / 1000.0, 3)


def parse_duration_to_seconds(text: str | None) -> float | None:
    """
    キュー用: '1:00', '1:02:59', '50.9'（秒のみ）を秒に。
    """
    if text is None or str(text).strip() == "":
        return None
    t = str(text).strip()
    parts = t.split(":")
    try:
        if len(parts) == 1:
            return float(parts[0])
        if len(parts) == 2:
            m, s = parts
            return int(m) * 60 + float(s)
        if len(parts) == 3:
            h, m, s = parts
            return int(h) * 3600 + int(m) * 60 + float(s)
    except ValueError:
        return None
    return None

"""記録の種目・タイムから中学生カテゴリーを断定除外するルール。"""
from __future__ import annotations

from typing import TYPE_CHECKING, Mapping, Optional

if TYPE_CHECKING:
    from pipeline.sb_updater import MeetDistanceEntry

# 5000m が 14:00 未満（13分台・14分切り）は中学生として断定不可
MIDDLE_SCHOOL_5000M_MAX_SECONDS = 14 * 60

# 種目別: このタイム未満なら中学生として断定不可（秒）
_MIDDLE_SCHOOL_TIME_EXCLUSION_THRESHOLDS: dict[str, float] = {
    "800m": 1 * 60 + 50,   # 1:50 未満
    "1500m": 3 * 60 + 45,  # 3:45 未満
    "3000m": 8 * 60,       # 8:00 未満
    "5000m": MIDDLE_SCHOOL_5000M_MAX_SECONDS,  # 14:00 未満
}

# 中学競技でトラック上に設けられない距離
_MIDDLE_SCHOOL_EXCLUDED_TRACK_DISTANCES = frozenset({"5000m", "10000m"})


def middle_school_excluded_by_distance(distance: str) -> bool:
    """中学生がトラック上で競技しない距離か。"""
    return bool(distance) and distance in _MIDDLE_SCHOOL_EXCLUDED_TRACK_DISTANCES


def middle_school_excluded_by_time(distance: str, time_seconds: Optional[float]) -> bool:
    """種目・タイムから中学生を断定除外できるか（しきい値未満）。"""
    if time_seconds is None:
        return False
    threshold = _MIDDLE_SCHOOL_TIME_EXCLUSION_THRESHOLDS.get(distance)
    if threshold is None:
        return False
    return time_seconds < threshold


def middle_school_excluded_by_performance(
    distance: str,
    time_str: str = "",
) -> bool:
    """種目・タイムの組み合わせで中学生カテゴリーを断定除外できるか。"""
    if middle_school_excluded_by_distance(distance):
        return True
    from pipeline.sb_updater import TimeConverter

    seconds = TimeConverter.time_to_seconds(time_str) if time_str else None
    return middle_school_excluded_by_time(distance, seconds)


def adjust_category_for_track_performance(
    category: str,
    distance: str,
    time_str: str = "",
) -> str:
    """中学生判定後に、種目・タイムで断定除外できる場合は大学・一般へ落とす。"""
    if category != "中学生":
        return category
    if middle_school_excluded_by_performance(distance, time_str):
        return "大学・一般"
    return category


def row_excludes_middle_school_category(
    records: Mapping[str, "MeetDistanceEntry"],
) -> bool:
    """行内のいずれかの種目が中学生カテゴリーと両立しないか。"""
    from lib.race_metadata import meet_record_distance
    from pipeline.sb_updater import TimeConverter

    for storage_key, entry in records.items():
        distance = meet_record_distance(storage_key)
        if middle_school_excluded_by_distance(distance):
            return True
        seconds = TimeConverter.time_to_seconds(entry.time or "")
        if seconds is not None and middle_school_excluded_by_time(distance, seconds):
            return True
    return False

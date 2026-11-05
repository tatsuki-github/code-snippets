"""同組混在を手がかりに、JRC 所属の誤「小学生」分類を補正する。"""
from __future__ import annotations

from collections import defaultdict
from typing import TYPE_CHECKING, Callable, Dict, FrozenSet, Iterable, Mapping, Optional, Set, Tuple

if TYPE_CHECKING:
    from pipeline.sb_updater import MeetDistanceEntry

EventHeatKey = Tuple[str, str, str, str]
RowKey = Tuple[str, str, str, str, str, str]
MeetSBData = Dict[RowKey, Dict[str, "MeetDistanceEntry"]]

CATEGORY_ELEMENTARY = "小学生"
_NON_ELEMENTARY_CATEGORIES = frozenset({"中学生", "高校生", "大学・一般"})


def _grade_year_int(value: object) -> Optional[int]:
    if value is None:
        return None
    try:
        year = int(value)
    except (TypeError, ValueError):
        return None
    return year if year >= 1 else None


def grade_year_excludes_junior_category(grade_year: object) -> bool:
    """中学生は学年1–3のみ。4以上が付いていれば中学生へ昇格しない。"""
    from pipeline.sb_updater import CategoryDeterminer

    year = _grade_year_int(grade_year)
    if year is None:
        return False
    return year >= CategoryDeterminer.GRADE_YEAR_MIN_NOT_JUNIOR


def event_heat_key_from_record(record: Mapping[str, object]) -> Optional[EventHeatKey]:
    """参考 URL × 距離 × 性別 × 組 で同一レース組を識別する。"""
    heat = record.get("heat")
    if heat is None or heat == "":
        return None
    url = str(record.get("url", "") or "").strip()
    distance = str(record.get("distance", "") or "").strip()
    gender = str(record.get("gender", "男子") or "男子").strip()
    if not url or not distance:
        return None
    from lib.csv_handler import OutputCSVHandler

    url_key = OutputCSVHandler._normalize_url_key(url)
    return (url_key, distance, gender, str(heat))


def event_heat_key_from_entry(
    *,
    ref: str,
    distance: str,
    gender: str,
    heat: Optional[int],
) -> Optional[EventHeatKey]:
    if heat is None:
        return None
    url = str(ref or "").strip()
    if not url or not distance:
        return None
    from lib.csv_handler import OutputCSVHandler

    url_key = OutputCSVHandler._normalize_url_key(url)
    return (url_key, distance, gender, str(heat))


def has_strong_elementary_anchor(
    meet_name: str,
    race_section: str = "",
) -> bool:
    """小学隔離組・種目見出し・学童大会など、混在組でも小学生を維持する根拠。"""
    from lib.category_timeline import is_elementary_exclusive_meet
    from lib.race_metadata import parse_category_from_race_section

    if is_elementary_exclusive_meet(meet_name):
        return True
    section_category = parse_category_from_race_section(race_section)
    return section_category == CATEGORY_ELEMENTARY


def build_mixed_elementary_heats(
    records: Iterable[Mapping[str, object]],
    *,
    resolve_category: Callable[[Mapping[str, object]], str],
) -> FrozenSet[EventHeatKey]:
    """同組に小学生と他カテゴリーが混在する組キーを返す。"""
    heat_categories: Dict[EventHeatKey, Set[str]] = defaultdict(set)
    for record in records:
        key = event_heat_key_from_record(record)
        if key is None:
            continue
        category = resolve_category(record)
        if category:
            heat_categories[key].add(category)
    mixed: Set[EventHeatKey] = set()
    for key, categories in heat_categories.items():
        if CATEGORY_ELEMENTARY not in categories:
            continue
        if categories & _NON_ELEMENTARY_CATEGORIES:
            mixed.add(key)
    return frozenset(mixed)


def adjust_category_for_elementary_isolation(
    category: str,
    *,
    affiliation: str,
    meet_name: str = "",
    race_section: str = "",
    grade_year: object = None,
    event_key: Optional[EventHeatKey] = None,
    mixed_heats: FrozenSet[EventHeatKey] = frozenset(),
) -> str:
    """混在組の JRC 小学生を中学生へ補正する（スライス1: JRC のみ）。"""
    if category != CATEGORY_ELEMENTARY:
        return category
    if has_strong_elementary_anchor(meet_name, race_section):
        return category
    from lib.affiliation import is_junior_club_affiliation

    if not is_junior_club_affiliation(affiliation):
        return category
    if event_key is None or event_key not in mixed_heats:
        return category
    if grade_year_excludes_junior_category(grade_year):
        return category
    return "中学生"


def apply_elementary_isolation_to_meet_sb_data(
    meet_sb_data: MeetSBData,
) -> None:
    """タイムライン・学年再分類後の meet_sb_data に隔離ルールを適用する。"""
    heat_categories: Dict[EventHeatKey, Set[str]] = defaultdict(set)
    candidates: list[
        tuple[RowKey, str, "MeetDistanceEntry", Optional[EventHeatKey]]
    ] = []

    from lib.race_metadata import meet_record_distance

    for row_key, records in meet_sb_data.items():
        meet_name, _name, affiliation, _region, gender, category = row_key
        for storage_key, entry in records.items():
            distance = meet_record_distance(storage_key)
            event_key = event_heat_key_from_entry(
                ref=entry.ref,
                distance=distance,
                gender=gender,
                heat=entry.heat,
            )
            if event_key is not None and category:
                heat_categories[event_key].add(category)
            if category == CATEGORY_ELEMENTARY:
                candidates.append((row_key, storage_key, entry, event_key))

    mixed_heats = frozenset(
        key
        for key, categories in heat_categories.items()
        if CATEGORY_ELEMENTARY in categories
        and categories & _NON_ELEMENTARY_CATEGORIES
    )
    if not mixed_heats:
        return

    moves: list[tuple[RowKey, RowKey, Dict[str, "MeetDistanceEntry"]]] = []
    seen_row_keys: set[RowKey] = set()
    for row_key, _distance, entry, event_key in candidates:
        if row_key in seen_row_keys:
            continue
        meet_name, name, affiliation, region, gender, category = row_key
        if category != CATEGORY_ELEMENTARY:
            continue
        row_records = meet_sb_data[row_key]
        max_grade: Optional[int] = None
        race_section = ""
        for row_entry in row_records.values():
            year = _grade_year_int(row_entry.grade_year)
            if year is not None and (max_grade is None or year > max_grade):
                max_grade = year
            section = str(getattr(row_entry, "race_section", "") or "").strip()
            if section and not race_section:
                race_section = section
        new_category = adjust_category_for_elementary_isolation(
            category,
            affiliation=affiliation,
            meet_name=meet_name,
            race_section=race_section,
            grade_year=max_grade,
            event_key=event_key,
            mixed_heats=mixed_heats,
        )
        if new_category == category:
            continue
        seen_row_keys.add(row_key)
        new_key = (meet_name, name, affiliation, region, gender, new_category)
        moves.append((row_key, new_key, meet_sb_data[row_key]))

    for old_key, new_key, records in moves:
        if old_key not in meet_sb_data:
            continue
        del meet_sb_data[old_key]
        if new_key in meet_sb_data:
            meet_sb_data[new_key].update(records)
        else:
            meet_sb_data[new_key] = records

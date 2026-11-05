"""学年度（4月始まり）に基づく学年・カテゴリー進級推定。"""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import TYPE_CHECKING, Dict, List, Optional, Sequence, Tuple

if TYPE_CHECKING:
    from pipeline.sb_updater import MeetDistanceEntry

RowKey = Tuple[str, str, str, str, str, str]
PersonKey = Tuple[str, str, str]
MeetSBData = Dict[RowKey, Dict[str, "MeetDistanceEntry"]]

_SKIP_STRICT_CATEGORIES = frozenset({"高校生", "小学生", "大学・一般"})


@dataclass(frozen=True)
class GradeObservation:
    academic_year: int
    grade_year: Optional[int]
    category: str
    affiliation: str


def academic_year(date_str: str | None) -> int | None:
    """YYYY/MM/DD を学年度（4 月開始）に変換する。1〜3 月は前年度に属する。"""
    parts = (date_str or "").split("/")
    if len(parts) != 3:
        return None
    try:
        year, month = int(parts[0]), int(parts[1])
    except ValueError:
        return None
    if not (1 <= month <= 12):
        return None
    return year - 1 if month <= 3 else year


def school_stage_from_offset(offset: int) -> tuple[str, int | None] | None:
    """中1入学年度からの経過年数で (カテゴリー, 学年) を返す。

    offset < 0 は中1より前（小学生）。例: offset -1 → 小6、-5 → 小2。
    """
    if offset < 0:
        grade = 7 + offset
        if 1 <= grade <= 6:
            return ("小学生", grade)
        return None
    if offset <= 2:
        return ("中学生", offset + 1)
    if offset <= 5:
        return ("高校生", offset - 2)
    return ("大学・一般", None)


def _grade_year_int(value: object) -> Optional[int]:
    if value is None:
        return None
    try:
        year = int(value)
    except (TypeError, ValueError):
        return None
    return year if year >= 1 else None


def _build_grade_map(observations: Sequence[GradeObservation]) -> dict[int, int]:
    """中学生記録から「学年度→学年」の対応を多数決で作る。"""
    votes: dict[int, Counter[int]] = defaultdict(Counter)
    for obs in observations:
        if obs.category != "中学生":
            continue
        gy = _grade_year_int(obs.grade_year)
        if gy is not None and 1 <= gy <= 3:
            votes[obs.academic_year][gy] += 1
    return {ay: counter.most_common(1)[0][0] for ay, counter in votes.items()}


def _grade_of(ay: int, grade_map: dict[int, int], explicit: Optional[int]) -> Optional[int]:
    if explicit is not None and 1 <= explicit <= 3:
        return explicit
    if ay in grade_map:
        return grade_map[ay]
    if grade_map:
        anchor_ay = min(grade_map)
        g = grade_map[anchor_ay] + (ay - anchor_ay)
        return g if 1 <= g <= 3 else None
    return None


def _is_regressive_ms_grade1(
    observations: Sequence[GradeObservation],
    candidate_ay: int,
) -> bool:
    """同年または過去学年度に中2以上の記録があるとき、当該年の中1は無効。

    中学校所属の観測のみを根拠とする（JRC 等の誤中学生行は除外）。
    """
    from lib.affiliation import strict_category_from_affiliation

    for obs in observations:
        if obs.category != "中学生":
            continue
        if strict_category_from_affiliation(obs.affiliation) != "中学生":
            continue
        gy = _grade_year_int(obs.grade_year)
        if gy is None or gy < 2:
            continue
        if obs.academic_year < candidate_ay:
            return True
        if obs.academic_year == candidate_ay:
            return True
    return False


def find_middle_school_anchor(
    observations: Sequence[GradeObservation],
    *,
    allow_grade_inference: bool = True,
) -> int | None:
    """選手の中1入学とみなす最古の学年度を返す。

    過去（または同年）に中2以上が確定している学年度の「中1」は
    学年の若返りとして除外する。
    """
    from lib.affiliation import is_middle_school_affiliation

    explicit: list[int] = []
    for obs in observations:
        gy = _grade_year_int(obs.grade_year)
        if gy != 1:
            continue
        if obs.category in _SKIP_STRICT_CATEGORIES:
            continue
        if not (
            obs.category == "中学生"
            or is_middle_school_affiliation(obs.affiliation)
        ):
            continue
        if _is_regressive_ms_grade1(observations, obs.academic_year):
            continue
        explicit.append(obs.academic_year)

    inferred: int | None = None
    if allow_grade_inference:
        ms_obs = [o for o in observations if o.category == "中学生"]
        grade_map = _build_grade_map(ms_obs)
        if grade_map:
            all_ays = {o.academic_year for o in ms_obs}
            min_ay, max_ay = min(all_ays), max(all_ays)
            for ay in range(min_ay - 3, max_ay + 1):
                explicit_grade = grade_map.get(ay)
                if _grade_of(ay, grade_map, explicit_grade) == 1:
                    inferred = ay
                    break

    candidates = explicit + ([inferred] if inferred is not None else [])
    if not candidates:
        return None
    return min(candidates)


def _should_skip_progression(affiliation: str, category: str) -> bool:
    from lib.affiliation import strict_category_from_affiliation

    strict = strict_category_from_affiliation(affiliation)
    if strict in _SKIP_STRICT_CATEGORIES:
        return True
    # 大会名等で既に高校生・小学生・大学・一般と確定している行は、
    # 無印所属（九州学院等）でもアンカー進級で中学生へ戻さない。
    if category in _SKIP_STRICT_CATEGORIES:
        return True
    return False


def _rekey_category(
    meet_sb_data: MeetSBData,
    old_key: RowKey,
    new_category: str,
) -> RowKey:
    if old_key[5] == new_category:
        return old_key
    meet_name, name, affiliation, region, gender, _ = old_key
    if new_category == "高校生":
        from lib.csv_handler import normalize_affiliation_display

        affiliation = normalize_affiliation_display(affiliation, new_category)
    new_key = (meet_name, name, affiliation, region, gender, new_category)
    records = meet_sb_data.pop(old_key)
    if new_key in meet_sb_data:
        meet_sb_data[new_key].update(records)
    else:
        meet_sb_data[new_key] = records
    return new_key


def middle_school_grade_at_date(
    date_str: str | None,
    ms_entry_year: int,
) -> int | None:
    """中1入学学年度と日付から中学学年 {1,2,3} を返す。

    式: academic_year(日付) - ms_entry_year + 1（中学在籍中のみ）。
    """
    ay = academic_year(date_str)
    if ay is None:
        return None
    stage = school_stage_from_offset(ay - ms_entry_year)
    if stage is None or stage[0] != "中学生":
        return None
    return stage[1]


def resolve_middle_school_grade_year(
    *,
    date_str: str | None,
    raw_grade: int | None,
    ms_entry_year: int | None,
    meet_name: str = "",
    race_section: str = "",
    name_cell: str = "",
) -> int | None:
    """中学行の学年を、大会名/種目/氏名 → アンカー推定 → 生データの順で解決する。"""
    from lib.race_metadata import (
        parse_grade_year_from_meet_name,
        parse_grade_year_from_name,
        parse_grade_year_from_race_section,
    )

    parsed = (
        parse_grade_year_from_meet_name(meet_name)
        or parse_grade_year_from_race_section(race_section)
        or parse_grade_year_from_name(name_cell)
        or raw_grade
    )
    if ms_entry_year is not None:
        ay = academic_year(date_str)
        if ay is not None:
            stage = school_stage_from_offset(ay - ms_entry_year)
            if stage is not None:
                category, grade = stage
                if category == "中学生" and grade is not None:
                    return grade
                # 中1アンカー確定後は高校以上の時期に生データの中1〜3へ戻さない
                return None
    inferred = middle_school_grade_at_date(date_str, ms_entry_year) if ms_entry_year else None
    if inferred is not None:
        return inferred
    if parsed is not None and 1 <= parsed <= 3:
        return parsed
    return None


def apply_ms_anchor_grade_correction(
    meet_sb_data: MeetSBData,
    external_anchors: Dict[PersonKey, int],
    *,
    ref_date_labels: Optional[Dict[str, str]] = None,
    url_date_labels: Optional[Dict[str, str]] = None,
    meet_date_labels: Optional[Dict[str, str]] = None,
) -> None:
    """ms_anchors と日付から中学行の grade_year を上書きする（in-place）。"""
    if not external_anchors:
        return
    from lib.csv_handler import AthleteCSVHandler, OutputCSVHandler

    from lib.homonym_clusters import PersonKey, resolve_person_key

    for row_key, records in meet_sb_data.items():
        meet_name, name, affiliation, _region, gender, category = row_key
        if category != "中学生":
            continue
        norm_name = AthleteCSVHandler._normalize_name(name)
        if not norm_name or not gender:
            continue
        sample_ay: int | None = None
        sample_gy: int | None = None
        for entry in records.values():
            date_str = OutputCSVHandler._resolve_output_date(
                entry.ref,
                meet_name,
                ref_date_labels=ref_date_labels,
                url_date_labels=url_date_labels,
                meet_date_labels=meet_date_labels,
            )
            sample_ay = academic_year(date_str)
            sample_gy = _grade_year_int(entry.grade_year)
            if sample_ay is not None:
                break
        person_key = resolve_person_key(
            norm_name,
            gender,
            affiliation,
            sample_ay,
            category,
            sample_gy,
            tuple(external_anchors.keys()),
        )
        anchor = external_anchors.get(person_key)
        if anchor is None:
            continue
        for entry in records.values():
            date_str = OutputCSVHandler._resolve_output_date(
                entry.ref,
                meet_name,
                ref_date_labels=ref_date_labels,
                url_date_labels=url_date_labels,
                meet_date_labels=meet_date_labels,
            )
            race_section = str(getattr(entry, "race_section", "") or "")
            corrected = resolve_middle_school_grade_year(
                date_str=date_str,
                raw_grade=_grade_year_int(entry.grade_year),
                ms_entry_year=anchor,
                meet_name=meet_name,
                race_section=race_section,
                name_cell=name,
            )
            if corrected is not None:
                entry.grade_year = corrected


def apply_grade_progression(
    meet_sb_data: MeetSBData,
    *,
    ref_date_labels: Optional[Dict[str, str]] = None,
    url_date_labels: Optional[Dict[str, str]] = None,
    meet_date_labels: Optional[Dict[str, str]] = None,
    school_affiliation_hints: Optional[Dict[tuple[str, str], str]] = None,
    external_ms_anchors: Optional[Dict[PersonKey, int]] = None,
) -> None:
    """中1アンカーと学年度差から学年・カテゴリーを補正する（タイムラインへ委譲）。"""
    from lib.category_timeline import apply_category_timeline

    apply_category_timeline(
        meet_sb_data,
        ref_date_labels=ref_date_labels,
        url_date_labels=url_date_labels,
        meet_date_labels=meet_date_labels,
        school_affiliation_hints=school_affiliation_hints,
        external_ms_anchors=external_ms_anchors,
    )
    apply_ms_anchor_grade_correction(
        meet_sb_data,
        external_ms_anchors or {},
        ref_date_labels=ref_date_labels,
        url_date_labels=url_date_labels,
        meet_date_labels=meet_date_labels,
    )

from __future__ import annotations

from datetime import date

from win_mtg.models import KeyResult, KrNote, KrProgress, OkrDefinition, WeekData


def format_progress_fraction(current: float, target: float, unit: str) -> str:
    if unit == "回" or unit == "件":
        current_s = f"{int(current)}"
        target_s = f"{int(target)}"
    else:
        current_s = f"{current:g}"
        target_s = f"{target:g}"
    return f"{current_s} / {target_s}{unit}"


def compute_percent(current: float, target: float) -> float:
    if target <= 0:
        return 0.0
    return round(current / target * 100, 1)


def quarter_elapsed_ratio(okr: OkrDefinition, as_of: date) -> float:
    if not okr.quarter_start or not okr.quarter_end:
        return 0.5
    start = okr.quarter_start
    end = okr.quarter_end
    if as_of <= start:
        return 0.0
    if as_of >= end:
        return 1.0
    total_days = (end - start).days or 1
    elapsed = (as_of - start).days
    return elapsed / total_days


def auto_score(percent: float, elapsed_ratio: float) -> str:
    expected_green = elapsed_ratio * 0.9 * 100
    expected_yellow = elapsed_ratio * 0.6 * 100
    if percent >= expected_green:
        return "green"
    if percent >= expected_yellow:
        return "yellow"
    return "red"


def resolve_score(
    kr_id: str,
    percent: float,
    week: WeekData,
    okr: OkrDefinition,
) -> str:
    manual = week.scores.get(kr_id)
    if manual in {"green", "yellow", "red"}:
        return manual
    elapsed = quarter_elapsed_ratio(okr, week.presentation_date)
    return auto_score(percent, elapsed)


def build_kr_progress(okr: OkrDefinition, week: WeekData) -> tuple[KrProgress, ...]:
    rows: list[KrProgress] = []
    for kr in okr.key_results:
        metric = week.metrics.get(kr.id, {})
        current = float(metric.get("current", 0))
        target = float(metric.get("target_override", kr.target))
        if "percent_override" in metric:
            percent = float(metric["percent_override"])
        else:
            percent = compute_percent(current, target)
        score = resolve_score(kr.id, percent, week, okr)
        note = week.notes.get(kr.id)
        rows.append(
            KrProgress(
                kr=kr,
                current=current,
                target=target,
                percent=percent,
                score=score,
                note=note,
            )
        )
    return tuple(rows)


def score_label(score: str) -> str:
    return {"green": "緑", "yellow": "黄", "red": "赤"}.get(score, score)


def checked_items(note: KrNote | None) -> list[str]:
    if not note:
        return []
    return [cb.label for cb in note.checkboxes if cb.checked]

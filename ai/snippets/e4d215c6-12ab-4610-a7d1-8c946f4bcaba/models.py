from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parent.parent.parent
WIN_MTG_DIR = ROOT / "input" / "win_mtg"
OKR_PATH = WIN_MTG_DIR / "okr.yaml"
WEEKS_DIR = WIN_MTG_DIR / "weeks"


@dataclass(frozen=True)
class KeyResult:
    id: str
    title: str
    target: float
    unit: str
    objective_id: str
    objective_title: str


@dataclass(frozen=True)
class CheckboxItem:
    label: str
    checked: bool


@dataclass(frozen=True)
class KrNote:
    text: str
    checkboxes: tuple[CheckboxItem, ...] = ()


@dataclass(frozen=True)
class OkrActivity:
    kr_id: str
    text: str


@dataclass(frozen=True)
class OkrDefinition:
    quarter: str
    team: str
    quarter_start: date | None
    quarter_end: date | None
    key_results: tuple[KeyResult, ...]


@dataclass(frozen=True)
class WeekData:
    week: str
    presentation_date: date
    okr_activities: tuple[OkrActivity, ...]
    focus_actions: dict[str, tuple[str, ...]]
    weekly_done: dict[str, tuple[str, ...]]
    metrics: dict[str, dict[str, float]]
    scores: dict[str, str]
    notes: dict[str, KrNote]


@dataclass(frozen=True)
class KrProgress:
    kr: KeyResult
    current: float
    target: float
    percent: float
    score: str
    note: KrNote | None


@dataclass(frozen=True)
class WinMtgBundle:
    okr: OkrDefinition
    week: WeekData
    kr_progress: tuple[KrProgress, ...]


def _parse_date(value: str | date | None) -> date | None:
    if not value:
        return None
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value))


def load_okr(path: Path | None = None) -> OkrDefinition:
    p = path or OKR_PATH
    raw = yaml.safe_load(p.read_text(encoding="utf-8")) or {}
    key_results: list[KeyResult] = []
    for obj in raw.get("objectives") or []:
        obj_id = str(obj["id"])
        obj_title = str(obj["title"])
        for kr in obj.get("key_results") or []:
            key_results.append(
                KeyResult(
                    id=str(kr["id"]),
                    title=str(kr["title"]),
                    target=float(kr["target"]),
                    unit=str(kr.get("unit") or "件"),
                    objective_id=obj_id,
                    objective_title=obj_title,
                )
            )
    return OkrDefinition(
        quarter=str(raw.get("quarter") or ""),
        team=str(raw.get("team") or ""),
        quarter_start=_parse_date(raw.get("quarter_start")),
        quarter_end=_parse_date(raw.get("quarter_end")),
        key_results=tuple(key_results),
    )


def load_week(week_id: str, weeks_dir: Path | None = None) -> WeekData:
    base = weeks_dir or WEEKS_DIR
    path = base / f"{week_id}.yaml"
    if not path.exists():
        raise FileNotFoundError(f"週次 YAML がありません: {path}")
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    activities = tuple(
        OkrActivity(kr_id=str(a["kr_id"]), text=str(a["text"]))
        for a in raw.get("okr_activities") or []
    )
    focus: dict[str, tuple[str, ...]] = {}
    for category, items in (raw.get("focus_actions") or {}).items():
        focus[str(category)] = tuple(str(i) for i in items)
    weekly_done: dict[str, tuple[str, ...]] = {}
    for category, items in (raw.get("weekly_done") or {}).items():
        weekly_done[str(category)] = tuple(str(i) for i in items)
    metrics: dict[str, dict[str, float]] = {}
    for kr_id, metric in (raw.get("metrics") or {}).items():
        metrics[str(kr_id)] = {k: float(v) for k, v in metric.items()}
    scores = {str(k): str(v) for k, v in (raw.get("scores") or {}).items()}
    notes: dict[str, KrNote] = {}
    for kr_id, note in (raw.get("notes") or {}).items():
        checkboxes = tuple(
            CheckboxItem(label=str(c["label"]), checked=bool(c["checked"]))
            for c in note.get("checkboxes") or []
        )
        notes[str(kr_id)] = KrNote(text=str(note.get("text") or ""), checkboxes=checkboxes)
    pres = raw["presentation_date"]
    if isinstance(pres, date):
        presentation_date = pres
    else:
        presentation_date = date.fromisoformat(str(pres))
    return WeekData(
        week=str(raw["week"]),
        presentation_date=presentation_date,
        okr_activities=activities,
        focus_actions=focus,
        weekly_done=weekly_done,
        metrics=metrics,
        scores=scores,
        notes=notes,
    )


def kr_index(okr: OkrDefinition) -> dict[str, KeyResult]:
    return {kr.id: kr for kr in okr.key_results}


def validate_week_references(okr: OkrDefinition, week: WeekData) -> list[str]:
    errors: list[str] = []
    known = kr_index(okr)
    for activity in week.okr_activities:
        if activity.kr_id not in known:
            errors.append(f"okr_activities: 未知の kr_id {activity.kr_id}")
    for kr_id in week.metrics:
        if kr_id not in known:
            errors.append(f"metrics: 未知の kr_id {kr_id}")
    for kr_id in week.scores:
        if kr_id not in known:
            errors.append(f"scores: 未知の kr_id {kr_id}")
    for kr_id in week.notes:
        if kr_id not in known:
            errors.append(f"notes: 未知の kr_id {kr_id}")
    return errors


def build_bundle(okr: OkrDefinition, week: WeekData) -> WinMtgBundle:
    from win_mtg.progress import build_kr_progress

    errors = validate_week_references(okr, week)
    if errors:
        raise ValueError("\n".join(errors))
    progress = build_kr_progress(okr, week)
    return WinMtgBundle(okr=okr, week=week, kr_progress=progress)

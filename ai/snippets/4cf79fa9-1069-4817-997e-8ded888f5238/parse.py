"""Cursor SDK 出力 JSON の検証・正規化。"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any, Iterable, List, Sequence, Tuple

from lib.sb_lookup import TARGET_DISTANCES

DEFAULT_EVENT_DISTANCES = frozenset(TARGET_DISTANCES)


@dataclass(frozen=True)
class StartlistEntry:
    meet_name: str
    event_distance: str
    race_section: str
    heat: int
    lane: int
    name: str
    affiliation: str
    grade_year: int | None
    gender: str
    category: str


def extract_json_payload(text: str) -> Any:
    """SDK 応答から JSON を抽出する（```json フェンス・前後の説明文に対応）。"""
    stripped = text.strip()

    fence = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", stripped)
    if fence:
        stripped = fence.group(1).strip()

    try:
        return json.loads(stripped)
    except json.JSONDecodeError:
        pass

    # 説明文が混ざっている場合、最初の JSON 配列 / オブジェクトを走査で抽出
    payload = _find_first_json_block(stripped)
    if payload is None:
        raise ValueError("応答から JSON を抽出できませんでした")
    return json.loads(payload)


def _find_first_json_block(text: str) -> str | None:
    """先頭から最初に閉じる JSON 配列 / オブジェクトの文字列を返す。"""
    start_chars = {"[": "]", "{": "}"}
    for i, ch in enumerate(text):
        if ch not in start_chars:
            continue
        closing = start_chars[ch]
        depth = 0
        in_string = False
        escaped = False
        for j in range(i, len(text)):
            c = text[j]
            if in_string:
                if escaped:
                    escaped = False
                elif c == "\\":
                    escaped = True
                elif c == '"':
                    in_string = False
                continue
            if c == '"':
                in_string = True
            elif c == ch:
                depth += 1
            elif c == closing:
                depth -= 1
                if depth == 0:
                    return text[i : j + 1]
        break
    return None


def parse_startlist_entries(
    raw: str | Sequence[dict[str, Any]],
    *,
    event_distances: frozenset[str] | None = None,
) -> List[StartlistEntry]:
    """SDK JSON を StartlistEntry リストに変換する。"""
    allowed = event_distances or DEFAULT_EVENT_DISTANCES
    if isinstance(raw, str):
        data = extract_json_payload(raw)
    else:
        data = raw

    if isinstance(data, dict):
        if "entries" in data:
            items = data["entries"]
        elif "startlist" in data:
            items = data["startlist"]
        else:
            raise ValueError("JSON オブジェクトに entries / startlist がありません")
    elif isinstance(data, list):
        items = data
    else:
        raise ValueError("JSON は配列または entries を持つオブジェクトである必要があります")

    entries: List[StartlistEntry] = []
    for item in items:
        entry = _parse_one(item)
        if entry.event_distance not in allowed:
            continue
        entries.append(entry)
    return entries


def _parse_one(item: dict[str, Any]) -> StartlistEntry:
    required = (
        "event_distance",
        "heat",
        "lane",
        "name",
        "affiliation",
        "gender",
    )
    for key in required:
        if key not in item or item[key] in (None, ""):
            raise ValueError(f"必須フィールドがありません: {key}")

    event_distance = str(item["event_distance"]).strip()
    heat = int(item["heat"])
    lane = int(item["lane"])
    name = str(item["name"]).strip()
    affiliation = str(item["affiliation"]).strip()
    gender = str(item["gender"]).strip()

    grade_raw = item.get("grade_year")
    grade_year: int | None
    if grade_raw in (None, ""):
        grade_year = None
    else:
        grade_year = int(grade_raw)

    return StartlistEntry(
        meet_name=str(item.get("meet_name") or "").strip(),
        event_distance=event_distance,
        race_section=str(item.get("race_section") or "").strip(),
        heat=heat,
        lane=lane,
        name=name,
        affiliation=affiliation,
        grade_year=grade_year,
        gender=gender,
        category=str(item.get("category") or "中学生").strip(),
    )


HeatGroupKey = Tuple[str, str, int]


def heat_keys_in_document_order(entries: Sequence[StartlistEntry]) -> List[HeatGroupKey]:
    """PDF パース順（スタートリストの出現順）で組キーを返す。"""
    seen: set[HeatGroupKey] = set()
    order: List[HeatGroupKey] = []
    for entry in entries:
        key: HeatGroupKey = (entry.event_distance, entry.race_section, entry.heat)
        if key in seen:
            continue
        seen.add(key)
        order.append(key)
    return order


def group_entries_by_heat(entries: Iterable[StartlistEntry]) -> dict[HeatGroupKey, List[StartlistEntry]]:
    """(event_distance, race_section, heat) ごとにグループ化。"""
    groups: dict[HeatGroupKey, List[StartlistEntry]] = {}
    for entry in entries:
        key = (entry.event_distance, entry.race_section, entry.heat)
        groups.setdefault(key, []).append(entry)
    for key in groups:
        groups[key].sort(key=lambda e: (e.lane, e.name))
    return groups

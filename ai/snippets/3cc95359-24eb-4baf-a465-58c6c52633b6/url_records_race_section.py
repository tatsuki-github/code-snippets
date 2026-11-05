"""url records cache から race_section を single_table 行に紐付ける。"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Mapping, Sequence

from lib.csv_handler import OutputCSVHandler


def normalize_url_key(url: str) -> str:
    return OutputCSVHandler._normalize_url_key(url)


def _strict_key(url_key: str, name: str, affiliation: str, distance: str) -> tuple[str, str, str, str]:
    return (
        url_key,
        (name or "").strip(),
        (affiliation or "").strip(),
        (distance or "").strip(),
    )


def _relaxed_key(url_key: str, name: str, distance: str) -> tuple[str, str, str]:
    return (url_key, (name or "").strip(), (distance or "").strip())


def load_race_section_index(
    cache_paths: Sequence[Path],
) -> tuple[dict[tuple[str, str, str, str], str], dict[tuple[str, str, str], str]]:
    """キャッシュ JSON 群から race_section インデックスを構築する。"""
    strict: dict[tuple[str, str, str, str], str] = {}
    relaxed: dict[tuple[str, str, str], str] = {}
    for path in cache_paths:
        if not path.is_file():
            continue
        with path.open(encoding="utf-8") as f:
            payload = json.load(f)
        entries = payload.get("entries") or {}
        if not isinstance(entries, dict):
            continue
        for entry in entries.values():
            if not isinstance(entry, dict):
                continue
            for rec in entry.get("records") or []:
                if not isinstance(rec, dict):
                    continue
                race_section = str(rec.get("race_section") or "").strip()
                if not race_section:
                    continue
                url = normalize_url_key(
                    str(rec.get("url") or rec.get("seed_url") or "")
                )
                if not url:
                    continue
                name = str(rec.get("name") or "").strip()
                affiliation = str(rec.get("affiliation") or "").strip()
                distance = str(rec.get("distance") or "").strip()
                strict.setdefault(
                    _strict_key(url, name, affiliation, distance),
                    race_section,
                )
                relaxed.setdefault(
                    _relaxed_key(url, name, distance),
                    race_section,
                )
    return strict, relaxed


def lookup_race_section(
    row: Mapping[str, str],
    *,
    strict_index: Mapping[tuple[str, str, str, str], str],
    relaxed_index: Mapping[tuple[str, str, str], str],
) -> str:
    ref = str(row.get("参考", "") or "").strip()
    if not ref:
        return ""
    url_key = normalize_url_key(ref)
    name = str(row.get("名前", "") or "").strip()
    affiliation = str(row.get("所属", "") or "").strip()
    distance = str(row.get("距離", "") or "").strip()
    hit = strict_index.get(_strict_key(url_key, name, affiliation, distance))
    if hit:
        return hit
    return relaxed_index.get(_relaxed_key(url_key, name, distance), "")


def enrich_rows_with_race_section(
    rows: Sequence[Mapping[str, str]],
    *,
    strict_index: Mapping[tuple[str, str, str, str], str],
    relaxed_index: Mapping[tuple[str, str, str], str],
) -> list[dict[str, str]]:
    enriched: list[dict[str, str]] = []
    for row in rows:
        item = dict(row)
        race_section = lookup_race_section(
            row,
            strict_index=strict_index,
            relaxed_index=relaxed_index,
        )
        if race_section:
            item["_race_section"] = race_section
        enriched.append(item)
    return enriched


def default_race_section_indices(
    cache_dir: Path | None = None,
) -> tuple[dict[tuple[str, str, str, str], str], dict[tuple[str, str, str], str]]:
    import paths

    directory = cache_dir or paths.CACHE_DIR
    cache_paths = sorted(directory.glob("sb_url_records_cache_*.json"))
    return load_race_section_index(cache_paths)

"""レポート集計用の人物キー（同名異人の分離）。"""
from __future__ import annotations

from reports.build_progression import normalize_name


def normalize_person_key(name: str, prefecture: str = "") -> tuple[str, str]:
    """氏名と都道府県から人物キーを返す。"""
    return normalize_name(name), (prefecture or "").strip()

"""市町村略称など無印中学校所属の一括マッピング。"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Dict, FrozenSet

_REFERENCE_PATH = (
    Path(__file__).resolve().parent.parent
    / "data"
    / "reference"
    / "junior_affiliation_short_to_display.json"
)

_FALLBACK_MAPPING: Dict[str, str] = {
    "岱明": "岱明中",
    "玉名": "玉名中",
    "山鹿": "山鹿中",
    "荒尾海陽": "荒尾海陽中",
    "米野岳": "米野岳中",
    "鹿本": "鹿本中",
    "筑紫丘": "筑紫丘中",
    "前原西": "前原西中",
    "片江": "片江中",
    "三橋": "三橋中",
    "二丈": "二丈中",
    "宅峰": "宅峰中",
    "筑邦西": "筑邦西中",
    "荒尾第三": "荒尾三中",
    "荒尾四": "荒尾四中",
}

_FALLBACK_DUAL = frozenset({"玉名", "鹿本", "松橋"})


@lru_cache(maxsize=1)
def _load_reference() -> tuple[Dict[str, str], FrozenSet[str]]:
    path = _REFERENCE_PATH
    if not path.is_file():
        return dict(_FALLBACK_MAPPING), _FALLBACK_DUAL
    payload = json.loads(path.read_text(encoding="utf-8"))
    mapping = dict(payload.get("mapping") or _FALLBACK_MAPPING)
    dual = frozenset(payload.get("dual_junior_high_municipal") or _FALLBACK_DUAL)
    return mapping, dual


def junior_affiliation_short_to_display() -> Dict[str, str]:
    """無印所属 → 表示用中学校略称。"""
    mapping, _ = _load_reference()
    return mapping


def dual_junior_high_municipal_short() -> FrozenSet[str]:
    """市名無印が中学・高校両方に使われる所属（strict 判定から除外）。"""
    _, dual = _load_reference()
    return dual


# 後方互換: csv_handler から参照されるモジュール定数
JUNIOR_AFFILIATION_SHORT_TO_DISPLAY: Dict[str, str] = junior_affiliation_short_to_display()
DUAL_JUNIOR_HIGH_MUNICIPAL_SHORT: FrozenSet[str] = dual_junior_high_municipal_short()

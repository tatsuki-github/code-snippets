"""スタートリスト SB レポートの距離セット（800/1500/3000 固定 vs 1000m 追加）。"""
from __future__ import annotations

from typing import Sequence

# スタートリスト PDF にこれらのいずれかがあれば従来モード（1000m なし）
CLASSIC_STARTLIST_EVENT_DISTANCES = frozenset({"800m", "1500m", "3000m"})

# PDF パース対象（1000m 含む。モード判定後にエントリを絞る）
PARSE_EVENT_DISTANCES = frozenset({"800m", "1000m", "1500m", "3000m"})

CLASSIC_SB_DISTANCES: tuple[str, ...] = ("800m", "1500m", "3000m")
EXTENDED_SB_DISTANCES: tuple[str, ...] = ("800m", "1000m", "1500m", "3000m")


def resolve_startlist_sb_distances(raw_entries: Sequence[dict]) -> tuple[str, ...]:
    """スタートリスト種目から SB 表示・照合距離を決める。

    800m / 1500m / 3000m のいずれかがスタートリストに含まれる → 従来の 3 距離。
    いずれも無い（U16 の 1000m のみ等）→ 1000m 列を含む 4 距離。
    """
    events = {
        str(entry.get("event_distance") or "").strip()
        for entry in raw_entries
        if entry.get("event_distance")
    }
    if events & CLASSIC_STARTLIST_EVENT_DISTANCES:
        return CLASSIC_SB_DISTANCES
    return EXTENDED_SB_DISTANCES

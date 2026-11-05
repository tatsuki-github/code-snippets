"""single_table CSV の行差分（Notion 同期用）。"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Set

import pandas as pd


ROW_KEY_COLUMNS = ("選手距離キー", "大会名", "日付")


def _normalize_date_for_row_key(value: str) -> str:
    """行キー照合用に日付を YYYY/MM/DD に揃える。"""
    s = value.strip()
    m = re.fullmatch(r"(\d{4})/(\d{1,2})/(\d{1,2})", s)
    if m:
        return f"{m.group(1)}/{int(m.group(2)):02d}/{int(m.group(3)):02d}"
    m = re.fullmatch(r"(\d{4})-(\d{1,2})-(\d{1,2})", s)
    if m:
        return f"{m.group(1)}/{int(m.group(2)):02d}/{int(m.group(3)):02d}"
    return s


def build_row_key(row: Dict[str, object]) -> str:
    parts: List[str] = []
    for col in ROW_KEY_COLUMNS:
        val = str(row.get(col, "") or "").strip()
        if col == "日付" and val:
            val = _normalize_date_for_row_key(val)
        parts.append(val)
    return "|".join(parts)


def row_content_hash(row: Dict[str, object]) -> str:
    items = sorted((k, "" if pd.isna(v) else str(v)) for k, v in row.items())
    text = json.dumps(items, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


@dataclass
class ChangedRows:
    created: Set[str] = field(default_factory=set)
    updated: Set[str] = field(default_factory=set)
    removed: Set[str] = field(default_factory=set)

    def has_changes(self) -> bool:
        return bool(self.created or self.updated or self.removed)


def load_row_state(state_path: Path) -> Dict[str, str]:
    if not state_path.exists():
        return {}
    raw = json.loads(state_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        return {}
    return {str(k): str(v) for k, v in raw.items()}


def save_row_state(state_path: Path, state: Dict[str, str]) -> None:
    state_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = state_path.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(state, ensure_ascii=False, sort_keys=True, indent=2),
        encoding="utf-8",
    )
    tmp.replace(state_path)


def diff_csv_rows(csv_path: Path, state_path: Path) -> tuple[ChangedRows, Dict[str, str]]:
    """
    CSV と前回 state を比較する。
    Returns:
        (ChangedRows, new_state)
    """
    df = pd.read_csv(csv_path, encoding="utf-8-sig")
    prev = load_row_state(state_path)
    current: Dict[str, str] = {}
    for _, series in df.iterrows():
        row = {col: series[col] for col in df.columns}
        key = build_row_key(row)
        if not key or key == "||":
            continue
        current[key] = row_content_hash(row)

    change = ChangedRows()
    for key, h in current.items():
        if key not in prev:
            change.created.add(key)
        elif prev[key] != h:
            change.updated.add(key)
    for key in prev:
        if key not in current:
            change.removed.add(key)
    return change, current


def rows_for_keys(df: pd.DataFrame, keys: Set[str]) -> List[Dict[str, object]]:
    out: List[Dict[str, object]] = []
    for _, series in df.iterrows():
        row = {col: series[col] for col in df.columns}
        key = build_row_key(row)
        if key in keys:
            out.append(row)
    return out


NOTION_SYNC_CATEGORIES = ["小学生", "中学生", "高校生", "大学・一般"]
BUNDLE_CATEGORIES = NOTION_SYNC_CATEGORIES


def categories_with_csv_changes(
    workdir: Path,
    prefix: str,
    categories: Optional[List[str]] = None,
) -> Set[str]:
    """カテゴリ別 CSV に差分があるラベル集合。"""
    cats = categories if categories is not None else list(NOTION_SYNC_CATEGORIES)
    changed: Set[str] = set()
    for cat in cats:
        if cat == "all":
            continue
        csv_path = workdir / f"{prefix}_{cat}_single_table.csv"
        state_path = workdir / "sync_state" / f"{prefix}_{cat}_rows.json"
        if not csv_path.exists():
            continue
        diff, _ = diff_csv_rows(csv_path, state_path)
        if diff.has_changes():
            changed.add(cat)
    return changed


def select_scheduled_db_labels(
    changed_categories: Set[str],
    scheduled_targets: Set[str],
    *,
    include_all_when_category_changes: bool = True,
) -> Set[str]:
    """NOTION_SB_SCHEDULED_DBS と CSV 差分から同期対象 DB ラベルを決める。"""
    labels: Set[str] = set()
    for cat in changed_categories:
        if cat in scheduled_targets:
            labels.add(cat)
    if include_all_when_category_changes and changed_categories and "all" in scheduled_targets:
        labels.add("all")
    return labels


def notion_sync_labels_with_csv_changes(workdir: Path, prefix: str) -> Set[str]:
    """差分がある Notion DB ラベル。中学生以上のカテゴリ変更時は all も含める。"""
    changed = categories_with_csv_changes(workdir, prefix)
    if changed:
        if changed - {"小学生"}:
            return changed | {"all"}
        return changed
    all_csv = workdir / f"{prefix}_all_single_table.csv"
    all_state = workdir / "sync_state" / f"{prefix}_all_rows.json"
    if all_csv.exists():
        from pipeline.notion_sb_sync import diff_csv_rows_for_notion

        diff, _ = diff_csv_rows_for_notion(all_csv, all_state)
        if diff.has_changes():
            return {"all"}
    return set()

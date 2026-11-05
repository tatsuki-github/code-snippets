#!/usr/bin/env python3
"""カレンダー予定の description_file を description に取り込み、元メモを削除する。

削除前に必ず本文を YAML へインライン化する（generate_calendar の resolve_description と同仕様）。
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from yaml_io import load_events_yaml, write_events_yaml  # noqa: E402

EventDict = dict[str, Any]


def collect_referenced_files(events: list[EventDict]) -> set[str]:
    return {
        str(event.get("description_file") or "").strip()
        for event in events
        if str(event.get("description_file") or "").strip()
    }


def _resolve_file_path(repo: Path, relative: str) -> Path:
    path = Path(relative)
    if not path.is_absolute():
        path = repo / path
    return path


def inline_event_descriptions(
    events: list[EventDict],
    repo: Path,
) -> tuple[list[EventDict], set[Path]]:
    """各イベントの description_file を description へ取り込み、参照パス集合を返す。"""
    updated: list[EventDict] = []
    referenced: set[Path] = set()
    for event in events:
        new_event = dict(event)
        relative = str(new_event.get("description_file") or "").strip()
        if not relative:
            updated.append(new_event)
            continue

        file_path = _resolve_file_path(repo, relative)
        if not file_path.exists():
            raise FileNotFoundError(
                f"description_file が見つかりません: {relative} ({file_path})"
            )
        file_content = file_path.read_text(encoding="utf-8")
        existing = str(new_event.get("description") or "")
        if existing:
            new_event["description"] = f"{existing.rstrip()}\n\n{file_content}"
        else:
            new_event["description"] = file_content
        del new_event["description_file"]
        referenced.add(file_path.resolve())
        updated.append(new_event)
    return updated, referenced


def delete_files_and_empty_parents(paths: set[Path], *, repo: Path) -> list[Path]:
    """ファイルを削除し、空になった親ディレクトリも（repo 直下まで）削除する。"""
    deleted: list[Path] = []
    for path in sorted(paths, key=lambda p: len(p.parts), reverse=True):
        if path.exists() and path.is_file():
            path.unlink()
            deleted.append(path)
        parent = path.parent
        while parent != repo and parent.exists():
            try:
                next(parent.iterdir())
            except StopIteration:
                parent.rmdir()
                parent = parent.parent
                continue
            break
    return deleted


def apply_inline_and_delete(year: int, *, repo: Path = ROOT, delete: bool = True) -> tuple[int, int]:
    yaml_path = repo / "input" / f"events.{year}.yaml"
    data = load_events_yaml(yaml_path)
    events = [dict(raw) for raw in (data.get("events") or [])]
    for event in events:
        event["title"] = str(event.get("title") or "")

    updated, files = inline_event_descriptions(events, repo)
    write_events_yaml(yaml_path, {"year": year, "events": updated})
    deleted_count = 0
    if delete and files:
        deleted = delete_files_and_empty_parents(files, repo=repo)
        deleted_count = len(deleted)
    return len(files), deleted_count


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="description_file を description に取り込み、元メモを削除する"
    )
    parser.add_argument("--year", type=int, default=2026)
    parser.add_argument(
        "--keep-files",
        action="store_true",
        help="YAML へのインライン化のみ行い、元ファイルは削除しない",
    )
    parser.add_argument("--apply", action="store_true", help="YAML 書き込みと削除を実行")
    args = parser.parse_args(argv)

    yaml_path = ROOT / "input" / f"events.{args.year}.yaml"
    data = load_events_yaml(yaml_path)
    events = list(data.get("events") or [])
    refs = sorted(collect_referenced_files(events))
    print(f"{args.year}年: description_file 参照 {len(refs)} 件")
    for rel in refs:
        print(f"  - {rel}")

    if not args.apply:
        print("ドライラン（--apply で書き込み・削除）")
        return 0

    file_count, deleted_count = apply_inline_and_delete(
        args.year,
        delete=not args.keep_files,
    )
    print(f"インライン化: {file_count} ファイル参照を description へ統合")
    if args.keep_files:
        print("元ファイルは保持（--keep-files）")
    else:
        print(f"削除: {deleted_count} ファイル（空ディレクトリも整理）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

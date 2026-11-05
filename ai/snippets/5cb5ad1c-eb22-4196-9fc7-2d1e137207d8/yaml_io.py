"""Shared YAML event read/write utilities."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import yaml

EVENT_DUMP_KEYS = [
    "date",
    "end_date",
    "all_day",
    "category",
    "status",
    "start_time",
    "end_time",
    "location",
    "description",
    "description_file",
    "tags",
    "urls",
]


def yaml_scalar(value: str) -> str:
    s = str(value)
    looks_like_number = bool(re.fullmatch(r"[-+]?\d+(?:\.\d+)?", s))
    looks_like_bool = s.lower() in {"true", "false", "null", "yes", "no", "on", "off"}
    if (
        "\n" in s
        or ":" in s
        or s.startswith("'")
        or s.startswith('"')
        or looks_like_number
        or looks_like_bool
    ):
        return "'" + s.replace("'", "''") + "'"
    return s


def _dump_scalar(key: str, val: Any, indent: str) -> list[str]:
    if isinstance(val, bool):
        return [f"{indent}{key}: {'true' if val else 'false'}"]
    if key in {"date", "end_date", "start_time", "end_time"}:
        return [f"{indent}{key}: '{val}'"]
    if isinstance(val, (int, float)) and key not in {"description"}:
        return [f"{indent}{key}: {val}"]
    s = str(val)
    if "\n" in s:
        lines = [f"{indent}{key}: |"]
        for row in s.splitlines():
            lines.append(f"{indent}  {row}")
        return lines
    if ":" in s or "'" in s:
        return [f"{indent}{key}: '{s.replace(chr(39), chr(39) * 2)}'"]
    return [f"{indent}{key}: {yaml_scalar(s)}"]


def dump_event(ev: dict) -> str:
    lines = [f"- title: {yaml_scalar(str(ev['title']))}"]
    for key in EVENT_DUMP_KEYS:
        if key not in ev:
            continue
        val = ev[key]
        if val is None or val == "" or val == []:
            continue
        if key == "tags":
            lines.append("  tags:")
            for tag in val:
                lines.append(f"    - {yaml_scalar(str(tag))}")
        elif key == "urls":
            lines.append("  urls:")
            for url in val:
                lines.append(f"    - {yaml_scalar(str(url))}")
        else:
            lines.extend(_dump_scalar(key, val, "  "))
    return "\n".join(lines)


def write_events_yaml(path: Path, data: dict) -> None:
    count = len(data["events"])
    header = f"# 件数: {count}\n"
    if path.exists():
        existing = path.read_text(encoding="utf-8")
        header_match = re.match(r"((?:#.*\n)*)", existing)
        if header_match and header_match.group(1).strip():
            header = header_match.group(1)
            if re.search(r"^# 件数: \d+", header, flags=re.MULTILINE):
                header = re.sub(
                    r"^# 件数: \d+",
                    f"# 件数: {count}",
                    header,
                    count=1,
                    flags=re.MULTILINE,
                )
            else:
                header = f"# 件数: {count}\n" + header
    body = ["events:"]
    body.extend(dump_event(ev) for ev in data["events"])
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        header + "year: " + str(data["year"]) + "\n" + "\n".join(body) + "\n",
        encoding="utf-8",
    )


def load_events_yaml(path: Path) -> dict:
    with path.open(encoding="utf-8") as f:
        return yaml.safe_load(f) or {}

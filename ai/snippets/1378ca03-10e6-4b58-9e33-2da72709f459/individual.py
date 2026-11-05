"""Excel由来の3段組み（学童など）を読む。"""
from __future__ import annotations

from dataclasses import dataclass
import re

from lib.result_pdf.text import normalize

_SECTION = re.compile(r"(男子|女子)(\d)年\s*(\d+)m\s*タイムレース\s*(\d+組|総合結果)")
_ROW = re.compile(r"^(\d{1,3})\s+((?:\d+:)?\d{1,2}\.\d{2})\s+(?:[+-]\d\.\d\s+)?(.+?)\s*\((\d)\)\s*熊\s*本\s+(.+)$")
_LONG_ROW = re.compile(r"^(\d{1,3})\s+\d")


@dataclass
class Sheet:
    records: list[dict[str, str]]
    skipped_rows: int


def _column_edges(page: object) -> list[float]:
    xs = sorted(word["x0"] for word in page.extract_words(x_tolerance=1.5, y_tolerance=1.5)
                if normalize(word["text"]).startswith("順位"))
    edges: list[float] = []
    for x in xs:
        if not edges or x - edges[-1] > 60:
            edges.append(x)
    return edges


def parse_pages(pages: list[object]) -> Sheet:
    from lib.csv_handler import OutputCSVHandler  # csv_handler が scraper を読み込むため遅延

    records: list[dict[str, str]] = []
    skipped = 0
    seen: set[tuple[str, ...]] = set()
    section: tuple[str, str, str, str] | None = None
    edges: list[float] = []
    for page in pages:
        edges = _column_edges(page) or edges
        bounds = [max(edge - 4, 0) for edge in edges] + [page.width]
        for left, right in zip(bounds, bounds[1:]):
            text = page.crop((left, 0, min(right, page.width), page.height)).extract_text() or ""
            for raw in text.split("\n"):
                line = normalize(raw).strip()
                found = _SECTION.search(line)
                if found:
                    section = found.groups()
                    continue
                if section is None or section[3] == "総合結果":  # 総合結果は各組の再掲
                    continue
                gender, grade, metres, heat = section
                distance = f"{metres}m"
                if int(metres) < 800 or distance not in OutputCSVHandler.DISTANCES:
                    continue
                row = _ROW.match(line)
                if row is None:
                    # 氏名が隣の列へはみ出した行は文字順が崩れるので、推測で直さない。
                    skipped += bool(_LONG_ROW.match(line))
                    continue
                record = {"gender": gender, "grade": row[4], "distance": distance, "heat": heat.rstrip("組"),
                                "place": row[1], "time": row[2], "name": row[3].strip(), "affiliation": row[5].strip()}
                # 同じ全結果が後ろのページに再掲される大会がある。
                key = gender, grade, distance, record["name"], record["time"]
                if key not in seen:
                    seen.add(key)
                    records.append(record)
    return Sheet(records, skipped)

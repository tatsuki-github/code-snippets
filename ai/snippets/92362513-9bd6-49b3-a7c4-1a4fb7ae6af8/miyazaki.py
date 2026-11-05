"""宮崎陸協の「記録表」PDFを読む。

1行に4人ぶんの【位・氏名・所属・記録】が並び、氏名は所属の行の1行上、県名は1行下にある。
座標で列を割り当てる。組ごとに順位とタイムの並びが合わなければ、そのPDFは読まない。
"""
from __future__ import annotations

from dataclasses import dataclass, field
import re

from lib.result_pdf.text import normalize

_TIME = re.compile(r"^(?:\d{1,2}:)?\d{1,2}:\d{2}(?:\.\d{1,2})?$|^\d{1,2}\.\d{2}$")
_ROW_TOLERANCE = 2.4
_DISTANCE = re.compile(r"^(\d+m(?:SC|W)?)$")


@dataclass
class Entry:
    gender: str
    distance: str
    heat: str
    place: int
    name: str
    affiliation: str
    time: str


@dataclass
class Sheet:
    title: str
    day: str  # YYYY/MM/DD
    entries: list[Entry] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)


def is_record_sheet(text: str) -> bool:
    return "記録表" in text and "所属" in text and "氏名" in text


def _rows(words: list[dict]) -> list[list[dict]]:
    rows: list[list[dict]] = []
    for word in sorted(words, key=lambda w: (w["top"], w["x0"])):
        if rows and abs(rows[-1][0]["top"] - word["top"]) <= _ROW_TOLERANCE:
            rows[-1].append(word)
        else:
            rows.append([word])
    return [sorted(row, key=lambda w: w["x0"]) for row in rows]


def _is_time(text: str) -> bool:
    return bool(_TIME.match(text))


def _in(row: list[dict], low: float, high: float) -> list[dict]:
    return [w for w in row if low <= w["x0"] < high]


def parse_pages(pages: list[object], distances: frozenset[str]) -> Sheet:
    sheet = Sheet(title="", day="")
    for page in pages:
        rows = _rows(page.extract_words(x_tolerance=1.5, y_tolerance=1.5))
        header = next((i for i, row in enumerate(rows) if {"位", "氏名", "所属", "記録"} <= {w["text"] for w in row}), None)
        if header is None:
            continue
        top_text = [" ".join(w["text"] for w in row) for row in rows[:header]]
        if not sheet.title and top_text:
            sheet.title = normalize(top_text[0]).strip()
        for line in top_text:
            day = re.search(r"(\d{4})年(\d{1,2})月(\d{1,2})日", normalize(line))
            if day and not sheet.day:
                sheet.day = f"{day[1]}/{int(day[2]):02d}/{int(day[3]):02d}"
        page_gender = "女子" if any("女子" in normalize(line) and "男子" not in normalize(line) for line in top_text) else (
            "男子" if any("男子" in normalize(line) for line in top_text) else "")
        if not page_gender:
            continue  # 男女混合の表（共生スポーツ等）は対象外
        starts = [w["x0"] for w in rows[header] if w["text"] == "位"]
        if len(starts) < 1:
            continue
        width = starts[1] - starts[0] if len(starts) > 1 else 168.0
        event, heat, group_label = "", "", ""
        for index in range(header + 1, len(rows)):
            row = rows[index]
            times = [w for w in row if _is_time(w["text"]) and w["x0"] > starts[0]]
            if not times:
                continue
            above = rows[index - 1] if index > header + 1 else []
            below = rows[index + 1] if index + 1 < len(rows) else []
            if above and any(_is_time(w["text"]) for w in above):
                above = []
            starter = [w for w in row if w["x0"] < starts[0] - 20 and re.match(r"^\d{1,2}/\d{1,2}$", w["text"])]
            if starter:  # 新しい組の最初の行: 種目は下の行の左端、区分は上の行の左端にある
                heat_words = [w for w in row if starts[0] - 60 < w["x0"] < starts[0] - 5 and w["text"].isdigit()]
                heat = heat_words[-1]["text"] if heat_words else ""
                event = next((normalize(w["text"]) for w in below if w["x0"] < starts[0] - 20), "")
                group_label = " ".join(normalize(w["text"]) for w in above if w["x0"] < starts[0] - 20)
            distance = event if _DISTANCE.match(event) else ""
            if distance not in distances:
                continue
            gender = "女子" if "女" in group_label else "男子" if "男" in group_label else page_gender
            for column, start in enumerate(starts):
                high = starts[column + 1] - 4 if column + 1 < len(starts) else start + width
                cell = _in(row, start - 3, high)
                ranks = [w for w in cell if w["text"].isdigit() and abs(w["x0"] - start) <= 6]
                column_times = [w for w in cell if _is_time(w["text"])]
                if not ranks or not column_times:
                    continue
                rank_word, time_word = ranks[0], column_times[-1]
                club = [w["text"] for w in cell if rank_word["x1"] < w["x0"] < time_word["x0"] - 1]
                names = " ".join(normalize(w["text"]) for w in _in(above, start + 8, high))
                prefecture = "".join(w["text"] for w in _in(below, start + 8, start + 60))
                affiliation = "".join(normalize(part) for part in club)
                if not names or not affiliation:
                    sheet.problems.append(f"{distance} {gender} {rank_word['text']}位: 氏名または所属が読めない")
                    continue
                sheet.entries.append(Entry(gender, distance, heat, int(rank_word["text"]), names.strip(),
                                           f"{affiliation}　{prefecture}" if prefecture else affiliation, time_word["text"]))
    _check(sheet)
    return sheet


def _seconds(value: str) -> float:
    total = 0.0
    for part in value.split(":"):
        total = total * 60 + float(part)
    return total


def _check(sheet: Sheet) -> None:
    """組ごとに、順位の昇順でタイムが遅くなっていなければ読み違い。"""
    heats: dict[tuple[str, str, str], list[Entry]] = {}
    for entry in sheet.entries:
        heats.setdefault((entry.gender, entry.distance, entry.heat), []).append(entry)
    for key, entries in heats.items():
        ordered = sorted(entries, key=lambda e: e.place)
        if len({e.place for e in ordered}) != len(ordered):
            sheet.problems.append(f"{key}: 順位が重複")
        if any(_seconds(a.time) > _seconds(b.time) + 1e-6 for a, b in zip(ordered, ordered[1:])):
            sheet.problems.append(f"{key}: 順位とタイムの並びが合わない")

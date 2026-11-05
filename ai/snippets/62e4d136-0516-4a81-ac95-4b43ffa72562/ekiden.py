"""全区間結果PDF（1チーム3行: 氏名／通過順位・通過記録／区間順位・区間記録）を読む。"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from lib.result_pdf.text import clock_seconds, distance_km, normalize

_CELL = re.compile(r"^\((\d+)\)$")
_LEG_HEAD = re.compile(r"^第(\d+)区$")
_NAME_GRADE = re.compile(r"^(.+?)\((\d)\)$")
_RAGGED = 2.5  # 同じ行とみなす top の差


@dataclass
class Leg:
    leg: int
    distance_km: str = ""
    name: str = ""
    grade: str = ""
    time: str = ""
    seconds: int | None = None
    rank: str = ""
    passing_rank: str = ""
    passing_time: str = ""
    new_record: bool = False
    status: str = "完走"


@dataclass
class Team:
    number: str
    name: str
    rank: str = ""
    time: str = ""
    seconds: int | None = None
    comment: str = ""
    page: int = 0
    legs: list[Leg] = field(default_factory=list)

    @property
    def finished(self) -> bool:
        return bool(self.rank and self.time)


@dataclass
class EkidenSheet:
    title: str
    gender: str
    leg_count: int
    total_km: str
    distances: dict[int, str]
    teams: list[Team]
    pending_teams: list[Team]


def _lines(words: list[dict]) -> list[list[dict]]:
    rows: list[list[dict]] = []
    for word in sorted(words, key=lambda w: (w["top"], w["x0"])):
        if rows and abs(rows[-1][0]["top"] - word["top"]) <= _RAGGED:
            rows[-1].append(word)
        else:
            rows.append([word])
    return [sorted(row, key=lambda w: w["x0"]) for row in rows]


def _text(row: list[dict]) -> str:
    return " ".join(normalize(word["text"]) for word in row)


def _center(word: dict) -> float:
    return (word["x0"] + word["x1"]) / 2


def _leg_columns(row: list[dict]) -> dict[int, float]:
    columns = {}
    for word in row:
        match = _LEG_HEAD.match(normalize(word["text"]))
        if match:
            columns[int(match[1])] = _center(word)
    return columns


def _nearest(columns: dict[int, float], x: float) -> int:
    return min(columns, key=lambda leg: abs(columns[leg] - x))


def _result_cells(row: list[dict], columns: dict[int, float], left: float) -> dict[int, dict[str, str]]:
    """`(順位) 時刻` と NSR・DNF を座標で区間列へ割り当てる。"""
    cells: dict[int, dict[str, str]] = {}
    pending_rank = ""
    for word in row:
        if word["x1"] < left:
            continue
        text = normalize(word["text"])
        rank = _CELL.match(text)
        if rank:
            pending_rank = rank[1]
        elif clock_seconds(text) is not None:
            cell = cells.setdefault(_nearest(columns, _center(word)), {})
            cell.update(rank=pending_rank, time=text)
            pending_rank = ""
        elif text.upper() in {"NSR", "DNF", "DNS"}:
            cell = cells.setdefault(_nearest(columns, _center(word)), {})
            cell["mark"] = text.upper()
    return cells


def _is_result_line(row: list[dict], columns: dict[int, float], left: float) -> bool:
    return any(_CELL.match(normalize(w["text"])) and w["x0"] >= left for w in row)


def _names(row: list[dict], columns: dict[int, float]) -> dict[int, tuple[str, str]]:
    """姓と名が分かれた語を列ごとに結合し、学年を外す。"""
    grouped: dict[int, list[str]] = {}
    for word in row:
        grouped.setdefault(_nearest(columns, _center(word)), []).append(normalize(word["text"]))
    names = {}
    for leg, parts in grouped.items():
        joined = " ".join(parts)
        match = _NAME_GRADE.match(joined)
        names[leg] = (match[1].strip(), match[2]) if match else (joined.strip(), "")
    return names


def _left_fields(words: list[dict]) -> tuple[str, str, str, str, str]:
    """左の列（順位・記録・No.・チーム・コメント）を読み分ける。"""
    rank = time = number = comment = ""
    team: list[str] = []
    for word in sorted(words, key=lambda w: (w["x0"], w["top"])):
        text = normalize(word["text"])
        if clock_seconds(text) is not None and not time:
            time = text
        elif text.isdigit() and not rank and not time and word["x0"] < 40:
            rank = text
        elif text.isdigit() and not number:
            number = text
        elif text.isdigit():
            rank = rank or text
        elif number:
            team.append(word)
        else:
            comment = (comment + " " + text).strip()
    team.sort(key=lambda w: (round(w["top"]), w["x0"]))
    return rank, time, number, "".join(normalize(w["text"]) for w in team), comment


def parse_pages(pages: list[object], title: str = "") -> EkidenSheet:
    words_by_page = [page.extract_words(x_tolerance=1.5, y_tolerance=1.5) for page in pages]
    columns: dict[int, float] = {}
    distances: dict[int, str] = {}
    gender = total_km = ""
    title_lines: list[str] = []
    teams: list[Team] = []
    pending: list[Team] = []
    for page_number, words in enumerate(words_by_page, 1):
        rows = _lines(words)
        index = 0
        page_columns = columns
        block_start = 0
        while index < len(rows):
            row = rows[index]
            text = _text(row)
            found = _leg_columns(row)
            if len(found) >= 2:
                columns = page_columns = found
                index += 1
                block_start = index
                continue
            if "[女子]" in text:
                gender = "女"
            elif "[男子]" in text:
                gender = "男"
            match = re.search(r"(\d+(?:\.\d+)?)km", text)
            if text.startswith("コース") and match:
                total_km = distance_km(match[0])
            if not columns:
                if not text.startswith(("期日", "コース", "[")):
                    title_lines.append(text)
                index += 1
                continue
            first = min(columns.values())
            spacing = (max(columns.values()) - first) / max(len(columns) - 1, 1)
            left = first - spacing / 2
            if text.startswith("順位") and not distances:
                for word in row:
                    km = distance_km(word["text"])
                    if km and word["x1"] > left:
                        distances[_nearest(columns, _center(word))] = km
                index += 1
                block_start = index
                continue
            if not _is_result_line(row, columns, left):
                index += 1
                continue
            # 通過行と区間行の間に左列だけの行（大会新・チーム名の折返し）が挟まることがある。
            following = index + 1
            while following < len(rows) and all(w["x0"] < left for w in rows[following]):
                following += 1
            second_line = rows[following] if following < len(rows) else []
            has_split = bool(second_line) and _is_result_line(second_line, columns, left)
            first_line = row
            passing = _result_cells(first_line, columns, left)
            splits = _result_cells(second_line, columns, left) if has_split else {}
            bottom = (second_line if has_split else first_line)[0]["top"]
            name_row: list[dict] = []
            for candidate in reversed(rows[block_start:index]):
                name_row = [w for w in candidate if w["x0"] >= left]
                if name_row:
                    break
            top = name_row[0]["top"] if name_row else first_line[0]["top"]
            left_words = [w for w in words if top - 1 <= w["top"] <= bottom + 3 and w["x0"] < left]
            rank, time, number, name, comment = _left_fields(left_words)
            names = _names(name_row, columns) if name_row else {}
            team = Team(number=number, name=name, rank=rank, time=time, seconds=clock_seconds(time),
                        comment=comment, page=page_number)
            for leg in sorted(columns):
                cell, through = splits.get(leg, {}), passing.get(leg, {})
                mark = cell.get("mark", "") or through.get("mark", "")
                runner, grade = names.get(leg, ("", ""))
                status = mark if mark in {"DNF", "DNS"} else "完走"
                if not cell.get("time") and status == "完走":
                    status = "DNF"
                team.legs.append(Leg(leg=leg, distance_km=distances.get(leg, ""), name=runner, grade=grade,
                                     time=cell.get("time", ""), seconds=clock_seconds(cell.get("time", "")),
                                     rank=cell.get("rank", ""), passing_rank=through.get("rank", ""),
                                     passing_time=through.get("time", ""), new_record=mark == "NSR", status=status))
            (teams if team.name else pending).append(team)
            index = following + 1 if has_split else index + 1
            block_start = index
    return EkidenSheet(title=" ".join(title_lines).strip(), gender=gender, leg_count=len(columns),
                       total_km=total_km, distances=distances, teams=teams, pending_teams=pending)

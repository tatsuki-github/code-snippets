#!/usr/bin/env python3
"""Markdown表で書いたWBSを読み込み、機能軸・工程軸で工数を集計する。"""

import re
import sys
from collections import defaultdict

KEY_FEATURE = "機能"
KEY_PHASE = "工程"
KEY_ESTIMATE = "見積(人日)"
KEY_ACTUAL = "実績(人日)"


def split_row(line):
    """1行のMarkdown表をセルのリストに分解する（\\| は区切りにしない）。"""
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    cells = re.split(r"(?<!\\)\|", line)
    return [c.strip().replace("\\|", "|") for c in cells]


def is_delimiter_row(cells):
    return bool(cells) and all(re.fullmatch(r":?-{1,}:?", c) for c in cells)


def parse_first_table(text):
    """本文中の最初のMarkdown表を (見出し, 行データ, 警告) として返す。"""
    lines = text.splitlines()
    header, rows, warnings = None, [], []

    for i, line in enumerate(lines):
        if not line.lstrip().startswith("|"):
            if header is not None:
                break
            continue

        cells = split_row(line)

        if header is None:
            header = cells
            continue
        if is_delimiter_row(cells):
            if len(cells) != len(header):
                raise SystemExit(
                    f"{i + 1}行目: 見出し行({len(header)}列)と区切り行({len(cells)}列)の"
                    "列数が違います。この表はMarkdownの表として描画されません"
                )
            continue

        if len(cells) != len(header):
            warnings.append(
                f"{i + 1}行目: 列数が{len(cells)}（見出しは{len(header)}）: "
                f"{cells[0] if cells else ''}"
            )
        cells = (cells + [""] * len(header))[: len(header)]
        rows.append(dict(zip(header, cells)))

    if header is None:
        raise SystemExit("Markdownの表が見つかりませんでした")
    return header, rows, warnings


def to_number(value, row_id, column, warnings):
    value = value.strip()
    if value in ("", "-", "—"):
        return 0.0
    try:
        return float(value)
    except ValueError:
        warnings.append(f"{row_id}: {column} が数値ではありません: {value!r}")
        return 0.0


def render_table(headers, rows, align_right=()):
    delim = ["---:" if h in align_right else "---" for h in headers]
    out = ["| " + " | ".join(headers) + " |", "| " + " | ".join(delim) + " |"]
    for row in rows:
        out.append("| " + " | ".join(str(c) for c in row) + " |")
    return "\n".join(out)


def fmt(value):
    return str(int(value)) if float(value).is_integer() else f"{value:g}"


def main(path):
    with open(path, encoding="utf-8") as f:
        header, rows, warnings = parse_first_table(f.read())

    for key in (KEY_FEATURE, KEY_PHASE, KEY_ESTIMATE, KEY_ACTUAL):
        if key not in header:
            raise SystemExit(f"列 {key!r} が見つかりません。見出し: {header}")

    by_feature = defaultdict(lambda: [0.0, 0.0, 0])
    by_phase = defaultdict(lambda: [0.0, 0.0, 0])
    cross = defaultdict(float)
    features, phases = [], []
    total_estimate = total_actual = 0.0

    for row in rows:
        row_id = row.get("ID", "?")
        feature, phase = row[KEY_FEATURE], row[KEY_PHASE]
        estimate = to_number(row[KEY_ESTIMATE], row_id, KEY_ESTIMATE, warnings)
        actual = to_number(row[KEY_ACTUAL], row_id, KEY_ACTUAL, warnings)

        if feature not in features:
            features.append(feature)
        if phase not in phases:
            phases.append(phase)

        for bucket, key in ((by_feature, feature), (by_phase, phase)):
            bucket[key][0] += estimate
            bucket[key][1] += actual
            bucket[key][2] += 1
        cross[(feature, phase)] += estimate
        total_estimate += estimate
        total_actual += actual

    print(f"## 集計結果（{len(rows)}タスク）\n")

    print("### 機能軸\n")
    body = [[f, fmt(by_feature[f][0]), fmt(by_feature[f][1]), by_feature[f][2]]
            for f in features]
    body.append(["**合計**", f"**{fmt(total_estimate)}**",
                 f"**{fmt(total_actual)}**", len(rows)])
    print(render_table(["機能", "見積(人日)", "実績(人日)", "タスク数"], body,
                       align_right=("見積(人日)", "実績(人日)", "タスク数")))

    print("\n### 工程軸\n")
    body = [[p, fmt(by_phase[p][0]), fmt(by_phase[p][1]), by_phase[p][2]]
            for p in phases]
    body.append(["**合計**", f"**{fmt(total_estimate)}**",
                 f"**{fmt(total_actual)}**", len(rows)])
    print(render_table(["工程", "見積(人日)", "実績(人日)", "タスク数"], body,
                       align_right=("見積(人日)", "実績(人日)", "タスク数")))

    print("\n### 機能 × 工程（見積人日）\n")
    body = []
    for f in features:
        row = [f] + [fmt(cross[(f, p)]) if cross[(f, p)] else "-" for p in phases]
        row.append(fmt(by_feature[f][0]))
        body.append(row)
    body.append(["**合計**"] + [fmt(by_phase[p][0]) for p in phases]
                + [f"**{fmt(total_estimate)}**"])
    print(render_table(["機能"] + phases + ["合計"], body,
                       align_right=tuple(phases) + ("合計",)))

    if warnings:
        print("\n### 警告\n")
        for w in warnings:
            print(f"- {w}")
        sys.exit(1)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("使い方: python3 wbs_rollup.py <WBSのMarkdownファイル>")
    main(sys.argv[1])

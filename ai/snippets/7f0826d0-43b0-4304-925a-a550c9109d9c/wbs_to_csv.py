#!/usr/bin/env python3
"""wbs.md の表を CSV に変換する。使い方: python3 wbs_to_csv.py wbs.md wbs.csv"""
import csv
import re
import sys

# エスケープされた \| を一時的に退避するための、表に出てこない文字
SENTINEL = "\x00"


def split_row(line: str) -> list[str]:
    line = line.strip().replace(r"\|", SENTINEL)
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [c.strip().replace(SENTINEL, "|") for c in line.split("|")]


def parse(text: str) -> tuple[list[str], list[list[str]]]:
    lines = [ln for ln in text.splitlines() if ln.strip().startswith("|")]
    if len(lines) < 2:
        sys.exit("表が見つかりません")
    header = split_row(lines[0])
    if not all(re.fullmatch(r":?-{1,}:?", c) for c in split_row(lines[1])):
        sys.exit("2行目が区切り行ではありません")

    rows = []
    for lineno, ln in enumerate(lines[2:], start=3):
        cells = split_row(ln)
        if len(cells) != len(header):
            # ここで落とすのが肝。列数の不一致を先に検知する
            sys.exit(f"{lineno}行目: 列数が{len(header)}ではなく{len(cells)}です")
        rows.append(cells)
    return header, rows


def main() -> None:
    src, dest = sys.argv[1], sys.argv[2]
    with open(src, encoding="utf-8") as f:
        header, rows = parse(f.read())
    # Excel向けなので utf-8-sig（BOM付き）。newline="" は csv モジュールの作法
    with open(dest, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(rows)
    print(f"{len(rows)}行を {dest} に書き出しました")


if __name__ == "__main__":
    main()

"""和暦と西暦の相互変換（明治〜令和）。標準ライブラリのみ。"""
from __future__ import annotations

import re
from datetime import date

# (元号, 開始日, ローマ字略号)
ERAS = [
    ("令和", date(2019, 5, 1), "R"),
    ("平成", date(1989, 1, 8), "H"),
    ("昭和", date(1926, 12, 25), "S"),
    ("大正", date(1912, 7, 30), "T"),
    ("明治", date(1868, 1, 25), "M"),
]


def to_wareki(d: date, *, gannen: bool = True, short: bool = False) -> str:
    """date を '令和8年4月1日' のようにする。元年は '元年'（gannen=False なら '1年'）。short=True なら 'R8.4.1'。"""
    for name, start, abbr in ERAS:
        if d >= start:
            y = d.year - start.year + 1
            if short:
                return f"{abbr}{y}.{d.month}.{d.day}"
            ys = "元" if y == 1 and gannen else str(y)
            return f"{name}{ys}年{d.month}月{d.day}日"
    raise ValueError(f"明治より前は扱えません: {d}")


_PATTERN = re.compile(r"^\s*(明治|大正|昭和|平成|令和|[MTSHR])\s*(元|\d+)\s*[年.\-/]\s*(\d{1,2})\s*[月.\-/]\s*(\d{1,2})\s*日?\s*$")


def from_wareki(text: str) -> date:
    """'令和8年4月1日'・'R8.4.1'・'平成元年1月8日'（全角数字も可）を date にする。存在しない日付や、元号の範囲外は ValueError。"""
    text = text.translate(str.maketrans("０１２３４５６７８９", "0123456789"))
    m = _PATTERN.match(text)
    if not m:
        raise ValueError(f"和暦として読めません: {text!r}")
    era, y, mo, dd = m.group(1), m.group(2), int(m.group(3)), int(m.group(4))
    year = 1 if y == "元" else int(y)
    for i, (name, start, abbr) in enumerate(ERAS):
        if era in (name, abbr):
            d = date(start.year + year - 1, mo, dd)  # 存在しない日付は ValueError
            end = ERAS[i - 1][1] if i > 0 else None
            if d < start or (end is not None and d >= end):
                raise ValueError(f"{era}{year}年{mo}月{dd}日 は元号の範囲外です")
            return d
    raise ValueError(f"未対応の元号: {era}")

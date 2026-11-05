"""PDF由来の文字の正規化。"""
from __future__ import annotations

import re
import unicodedata

# NFKCで畳まれない康熙部首・CJK部首補助（Excel→PDFで混ざる）。
RADICALS = str.maketrans({
    "⼀": "一", "⼆": "二", "⼈": "人", "⼊": "入", "⼒": "力", "⼤": "大", "⼥": "女", "⼦": "子",
    "⼩": "小", "⼭": "山", "⼯": "工", "⼿": "手", "⽇": "日", "⽉": "月", "⽊": "木", "⽔": "水",
    "⽕": "火", "⽥": "田", "⽩": "白", "⽬": "目", "⽯": "石", "⽮": "矢", "⾦": "金", "⾧": "長",
    "⾨": "門", "⾬": "雨", "⾼": "高", "⿊": "黒", "⼠": "士", "⼾": "戸", "⾵": "風", "⾺": "馬",
    "⻄": "西", "⻁": "虎", "⻘": "青", "⻑": "長", "⻤": "鬼", "⻯": "竜", "⻩": "黄", "⻫": "斉",
    "⻭": "歯", "⻲": "亀", "⻆": "角", "⺠": "民", "⺟": "母", "⾞": "車", "⾕": "谷", "⾔": "言",
})


def normalize(value: str) -> str:
    """NFKCだけでは残る部首文字も通常の漢字へ戻す。"""
    return unicodedata.normalize("NFKC", value.translate(RADICALS)).translate(RADICALS)


def clock_seconds(value: str) -> int | None:
    """`1:02:03` / `29:52` を秒へ。時刻形式でなければ None。"""
    if not re.fullmatch(r"\d{1,3}(?::\d{2}){1,2}", value):
        return None
    total = 0
    for part in value.split(":"):
        total = total * 60 + int(part)
    return total


def distance_km(value: str) -> str:
    """`１０ｋｍ` `8107.5m` と、km の誤記 `4.0975m` を km の文字列へ。"""
    text = normalize(value).lower().replace(" ", "")
    match = re.fullmatch(r"(\d+(?:\.\d+)?)(km|m)", text)
    if not match:
        return ""
    number, unit = float(match[1]), match[2]
    # 1区間が 100m 未満はありえないので、m 表記でも km と読み替える。
    km = number / 1000 if unit == "m" and number >= 100 else number
    return f"{km:.4f}".rstrip("0").rstrip(".")

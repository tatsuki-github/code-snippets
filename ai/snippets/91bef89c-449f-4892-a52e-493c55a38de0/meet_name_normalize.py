"""大会名の正規化（日付ノイズ除去）。

スクレイパーと meet_name_resolver の循環 import を避けるため独立モジュールとする。
"""
from __future__ import annotations

import re

_MEET_NAME_DATE_SUFFIX_RE = re.compile(r"（\d{4}/\d{1,2}/\d{1,2}）$")
# 福岡陸協の「大会名　2026/04/18～2026/04/19」のような期間の付記
_MEET_NAME_DATE_RANGE_RE = re.compile(r"[\s　]*\d{4}/\d{1,2}/\d{1,2}(?:\s*[～~〜]\s*(?:\d{4}/)?(?:\d{1,2}/)?\d{1,2})?$")
# meet7 の <font> 等に大会名と連結される「本日はYYYY年M月D日(曜)」表示
_MEET7_HONJITSU_SUFFIX_RE = re.compile(
    r"本日は\d{4}年\d{1,2}月\d{1,2}日\([月火水木金土日]\)(?:です)?$"
)
# meet7 結果行が大会名欄に混入したときのタイム表記（例: 2'23"32）
_EMBEDDED_RACE_TIME_RE = re.compile(r"\d+'\d+[\"″''']?\d*")
_INTERNAL_MEET_ID_RE = re.compile(r"^\d{5,12}(?:（[^）]+）)?$")
_DATE_COMMA_PREFIX_RE = re.compile(r"^\d{4},\d{1,2},\d{1,2}")
_BIB_PREFIX_RE = re.compile(r"^\d{1,2}-?\d*[A-Za-z]?\d+")


def strip_meet_name_date_suffix(name: str) -> str:
    """大会名末尾のノイズ（日付サフィックス・meet7 本日表示）を除去する。"""
    t = (name or "").strip()
    if not t:
        return ""
    t = _MEET_NAME_DATE_SUFFIX_RE.sub("", t).strip()
    t = _MEET_NAME_DATE_RANGE_RE.sub("", t).strip()
    t = _MEET7_HONJITSU_SUFFIX_RE.sub("", t).strip()
    return t


def is_plausible_meet_name(name: str) -> bool:
    """single_table の大会名がレポート対象として妥当か（結果行の誤混入を除外）。"""
    t = (name or "").strip()
    if not t or len(t) > 120:
        return False
    if _INTERNAL_MEET_ID_RE.fullmatch(t):
        return False
    if _DATE_COMMA_PREFIX_RE.match(t):
        return False
    if _EMBEDDED_RACE_TIME_RE.search(t):
        return False
    if t.endswith("大会新") and _BIB_PREFIX_RE.match(t):
        return False
    return True

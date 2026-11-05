"""所属から都道府県を解決する。"""
from __future__ import annotations

import json
import logging
import re
from pathlib import Path
from typing import Dict, Iterable, Optional
from urllib.parse import urlparse

logger = logging.getLogger(__name__)

DEFAULT_PREFECTURE = "熊本県"
PREFECTURE_COLUMN = "都道府県"

# 大会ソース（記録の取得元ドメイン）から推定する都道府県。
# fukuriku.com（福岡陸上競技協会）の大会にしか出ていない所属は福岡県とみなす。
FUKURIKU_DOMAIN_SUFFIX = "fukuriku.com"
FUKUOKA_PREFECTURE = "福岡県"
JAAF_NAGASAKI_DOMAIN_SUFFIX = "jaaf-nagasaki.net"
NAGASAKI_PREFECTURE = "長崎県"

# 記録取得元ドメイン → 都道府県（所属の全 URL が同一陸協ドメインのときのみ採用）
_SOURCE_DOMAIN_PREFECTURE: tuple[tuple[str, str], ...] = (
    (FUKURIKU_DOMAIN_SUFFIX, FUKUOKA_PREFECTURE),
    (JAAF_NAGASAKI_DOMAIN_SUFFIX, NAGASAKI_PREFECTURE),
)

# 出場するだけで都道府県が確定する大会（県選手権など）。大会名 → 都道府県。
# ここに登録した大会に出場している所属は、その県の所属とみなす（明示シグナルは尊重）。
MEET_PREFECTURE: Dict[str, str] = {
    "第16回福岡県中学選手権": FUKUOKA_PREFECTURE,
}

# 末尾県名除去と競合する略称（JSON で明示する）
_EXPLICIT_OVERRIDES: Dict[str, str] = {
    "熊本大": DEFAULT_PREFECTURE,
    "熊本大学": DEFAULT_PREFECTURE,
}

# 県名そのものは含まないが、市・地名から都道府県が確定する所属（部分一致）。
# 例: 「諫早」「諫早農」「西諫早中」はいずれも長崎県（諫早市）。
# 「玖島」「玖島中」は長崎県（佐世保市玖島町の玖島中学校）。
# 「延岡」「延岡学園」は宮崎県（延岡市）。
_PLACE_PREFECTURE: Dict[str, str] = {
    "諫早": NAGASAKI_PREFECTURE,
    "玖島": NAGASAKI_PREFECTURE,
    "延岡": "宮崎県",
    "日田": "大分県",
}


def short_prefecture_to_full(short: str) -> str:
    """県名略称（熊本・東京等）を正式名称にする。"""
    if short == "北海道":
        return "北海道"
    if short == "東京":
        return "東京都"
    if short == "大阪":
        return "大阪府"
    if short == "京都":
        return "京都府"
    return f"{short}県"


def _spaced_prefecture_pattern(word: str, *, end_anchor: bool) -> str:
    if not word:
        return ""
    chars = list(word)
    body = "".join([c + r"[\s\u3000]*" for c in chars[:-1]]) + chars[-1]
    suffix = r"(?:[\s\u3000]*[都府県道])?"
    if end_anchor:
        return body + suffix + r"[\s\u3000]*$"
    return body + suffix


def parse_trailing_prefecture(affiliation: str) -> Optional[str]:
    """所属末尾の都道府県略称を正式名称で返す（除去前の生文字列向け）。"""
    from lib.csv_handler import _PREFECTURE_NAMES

    if not affiliation:
        return None
    for pref in sorted(_PREFECTURE_NAMES, key=len, reverse=True):
        pat = re.compile(_spaced_prefecture_pattern(pref, end_anchor=True))
        if pat.search(affiliation):
            return short_prefecture_to_full(pref)
    return None


def parse_embedded_prefecture(affiliation: str) -> Optional[str]:
    """所属文字列中に含まれる都道府県略称を正式名称で返す（福岡陸協・近大福岡高 等）。"""
    from lib.csv_handler import _PREFECTURE_NAMES

    if not affiliation:
        return None
    for pref in sorted(_PREFECTURE_NAMES, key=len, reverse=True):
        pat = re.compile(_spaced_prefecture_pattern(pref, end_anchor=False))
        if pat.search(affiliation):
            return short_prefecture_to_full(pref)
    return None


def parse_place_prefecture(affiliation: str) -> Optional[str]:
    """所属に含まれる市・地名から都道府県を返す（諫早→長崎県 など）。"""
    if not affiliation:
        return None
    for place, pref in _PLACE_PREFECTURE.items():
        if place in affiliation:
            return pref
    return None


def _prefecture_from_text_candidates(texts: tuple[str, ...]) -> Optional[str]:
    for text in texts:
        if not text:
            continue
        trailing = parse_trailing_prefecture(text)
        if trailing:
            return trailing
        embedded = parse_embedded_prefecture(text)
        if embedded:
            return embedded
        place = parse_place_prefecture(text)
        if place:
            return place
    return None


def default_affiliation_prefecture_path() -> Path:
    import paths as _paths
    return _paths.REFERENCE_DIR / "affiliation_prefecture.json"


def affiliation_lookup_key(affiliation: str, *, category: str = "") -> str:
    from lib.csv_handler import normalize_affiliation_display

    text = affiliation.strip()
    if not text:
        return ""
    return normalize_affiliation_display(text, category=category)


def load_affiliation_prefecture_lookup(path: Path) -> Dict[str, str]:
    if not path.is_file():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        logger.warning("所属都道府県辞書の読み込みに失敗しました: %s", exc)
        return {}
    if not isinstance(raw, dict):
        return {}
    lookup: Dict[str, str] = {}
    for key, value in raw.items():
        if not isinstance(key, str) or not isinstance(value, str):
            continue
        k = key.strip()
        v = value.strip()
        if k and v:
            lookup[k] = v
    return lookup


def _domain_of(url: str) -> Optional[str]:
    """URL からホスト名（小文字）を取り出す。URL でなければ None。"""
    if not url:
        return None
    text = url.strip()
    if "://" not in text:
        return None
    netloc = urlparse(text).netloc.lower()
    return netloc or None


def _domain_matches_suffix(domain: str, suffix: str) -> bool:
    return domain == suffix or domain.endswith("." + suffix)


def _prefecture_for_source_domain(domain: str) -> Optional[str]:
    for suffix, pref in _SOURCE_DOMAIN_PREFECTURE:
        if _domain_matches_suffix(domain, suffix):
            return pref
    return None


def meet_source_fallback_prefecture(source_urls: Iterable[str]) -> Optional[str]:
    """大会ソース URL 群から都道府県を推定する。

    記録の取得元がすべて同一陸協ドメイン（fukuriku.com → 福岡県、
    jaaf-nagasaki.net → 長崎県）の場合のみその県を返す。
    判定できる URL が 1 件もない、未登録ドメイン、または複数県が混在する場合は None。
    """
    domains = {d for u in source_urls if (d := _domain_of(u))}
    if not domains:
        return None
    prefs: set[str] = set()
    for domain in domains:
        pref = _prefecture_for_source_domain(domain)
        if pref is None:
            return None
        prefs.add(pref)
    if len(prefs) == 1:
        return next(iter(prefs))
    return None


def meet_membership_prefecture(meet_names: Iterable[str]) -> Optional[str]:
    """出場大会名から都道府県を推定する。

    MEET_PREFECTURE に登録された「県が確定する大会」（県選手権など）に
    1 つでも出場していれば、その都道府県を返す。該当が無ければ None。
    """
    for name in meet_names:
        key = (name or "").strip()
        if key in MEET_PREFECTURE:
            return MEET_PREFECTURE[key]
    return None


def resolve_affiliation_prefecture(
    affiliation: str,
    *,
    category: str = "",
    lookup: Optional[Dict[str, str]] = None,
    raw_affiliation: Optional[str] = None,
    fallback_prefecture: str = DEFAULT_PREFECTURE,
) -> str:
    """
    所属の都道府県を返す。

    優先順: 明示オーバーライド → JSON 辞書 → 生/正規化所属の末尾・文中県名 → fallback_prefecture

    `fallback_prefecture` は明示シグナルが無いときの既定値（通常は熊本県）。
    大会ソースが fukuriku.com のみの所属に福岡県を充てる等、呼び出し側が文脈に応じて
    上書きできる。空文字を渡すと「明示シグナル無し」を判定するセンチネルとして使える。
    """
    raw = (raw_affiliation if raw_affiliation is not None else affiliation).strip()
    key = affiliation_lookup_key(affiliation, category=category)
    if not key and not raw:
        return fallback_prefecture

    if key in _EXPLICIT_OVERRIDES:
        return _EXPLICIT_OVERRIDES[key]

    table = lookup if lookup is not None else load_affiliation_prefecture_lookup(
        default_affiliation_prefecture_path()
    )
    if key in table:
        return table[key]

    raw_key = (
        affiliation_lookup_key(raw, category=category)
        if raw != affiliation.strip()
        else key
    )
    inferred = _prefecture_from_text_candidates(
        tuple(dict.fromkeys([raw, affiliation.strip(), key, raw_key]))
    )
    if inferred:
        return inferred

    return fallback_prefecture


def make_home_prefecture_resolver(
    lookup: Optional[Dict[str, str]] = None,
):
    """所属名→確定都道府県（不明は None）を返すキャッシュ付き関数を作る。

    レポートで「県外と判明した所属だけ除外（不明は残す）」フィルタに使う。
    明示シグナル（オーバーライド／JSON 辞書／県名・地名）が無ければ None を返す。
    """
    table = lookup if lookup is not None else load_affiliation_prefecture_lookup(
        default_affiliation_prefecture_path()
    )
    cache: Dict[str, Optional[str]] = {}

    def resolve_home(affiliation: str) -> Optional[str]:
        name = (affiliation or "").strip()
        if name in cache:
            return cache[name]
        pref = resolve_affiliation_prefecture(
            name, category="中学生", lookup=table, fallback_prefecture="")
        result = pref or None
        cache[name] = result
        return result

    return resolve_home

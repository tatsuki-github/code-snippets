"""レコード段で性別を決定的に再導出するモジュール（純関数）。

## 背景

URL 記録キャッシュには **性別を保存しない**（スクレイプ生データのみ）。
性別は CSV 出力前に本モジュールで、見出し・大会名・URL から再導出する。

旧キャッシュに誤った ``gender`` が残っていても再導出で補正できる。
混合種目の「男女」を ``女`` の部分一致で女子化する誤判定は
``extract_gender_from_text`` 側で防止する。

## 再導出ルール（優先順）

1. page_title の性別（HTML ``<title>`` に「女子」「男子」があるとき最優先。
   旧キャッシュで race_section が大会名だけの誤値でも title で救える）
2. race_section の性別（「男女」を含む混合種目は判定不能=None）
3. meet_name の性別（同上）
4. URL の女子シグナル（kumariku の ``lady``/``ladies`` パス等）→ 女子
5. 上記で判定不能なときは record に既存の ``gender`` があれば維持
   （旧キャッシュ互換。正しい女子等を潰さない）
6. ``gender`` 欠落時のみフォールバック「男子」

``page_title`` が欠落している kumariku の REL 結果ページは
``enrich_page_titles`` で URL から補完してから再導出する。

「共通」は中学の学年区分（1年/2年/3年/共通）であり混合の根拠にしない。混合の
根拠は「男女」を含むことに限定する（男女共通・男女混合・男女別 等）。

人物単位の女子→男子復元（性別表記の無い大会での取りこぼし）は本モジュールでは
扱わず、CSV 出力後に `fix_gender_misassignment` で適用する（都道府県が必要なため）。
"""
from __future__ import annotations

import re
from collections import defaultdict
from typing import Callable, Iterable, Optional
from urllib.parse import urlparse

MALE = "男子"
FEMALE = "女子"

# 混合種目の根拠（「男女共通」「男女混合」「男女別」等）。「共通」単独は学年区分。
_MIXED_MARKER = "男女"

# URL に含まれる女子大会シグナル（小文字比較）。
_FEMALE_URL_MARKERS = ("lady", "ladies", "women", "woman", "josi", "joshi")
_KUMARIKU_REL_PAGE = re.compile(r"rel\d+\.html?$", re.IGNORECASE)
_KUMARIKU_HOST_MARKERS = ("kumariku.org", "kcrk", "haaa.jp", "kgrr.org", "jaic.org")


def extract_gender_from_text(text: Optional[str]) -> Optional[str]:
    """見出し・大会名から性別を抽出する。判定不能なら None。

    「男女」を含む混合種目は単一性別を断定できないため None を返す
    （「男女共通」が ``女`` 部分一致で女子化する逆バグの防止）。
    """
    if not text:
        return None
    if _MIXED_MARKER in text:
        return None
    lower = text.lower()
    if "女子" in text or "女" in text or "women" in lower or "woman" in lower:
        return FEMALE
    if "男子" in text or "男" in text or "men" in lower or "man" in lower:
        return MALE
    return None


def gender_from_url(url: Optional[str]) -> Optional[str]:
    """URL から女子大会シグナルを検出する（女子のみ。男子は既定フォールバック）。"""
    if not url:
        return None
    lower = url.lower()
    if any(marker in lower for marker in _FEMALE_URL_MARKERS):
        return FEMALE
    return None


def is_kumariku_result_page(url: Optional[str]) -> bool:
    """kumariku 系の個別結果ページ（RELnnn.htm）か。"""
    if not url:
        return False
    parsed = urlparse(url.strip())
    host = (parsed.netloc or "").lower()
    if not any(marker in host for marker in _KUMARIKU_HOST_MARKERS):
        return False
    base = (parsed.path or "").rstrip("/").rsplit("/", 1)[-1]
    return bool(_KUMARIKU_REL_PAGE.match(base))


def fetch_kumariku_page_title(url: str) -> Optional[str]:
    """kumariku 結果ページの ``<title>`` を取得する（欠落 page_title の補完用）。"""
    try:
        import requests
        from bs4 import BeautifulSoup

        from pipeline.scraper import _decode_http_body_text
    except ImportError:
        return None
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        soup = BeautifulSoup(_decode_http_body_text(response.content), "html.parser")
    except OSError:
        return None
    title_tag = soup.find("title")
    if not title_tag:
        return None
    title = title_tag.get_text(strip=True)
    return title or None


def enrich_page_titles(
    records: Iterable[dict],
    *,
    fetch_title: Callable[[str], Optional[str]] | None = None,
) -> int:
    """``page_title`` 欠落の kumariku REL 記録に、結果ページ URL から title を補完する。"""
    fetcher = fetch_title or fetch_kumariku_page_title
    by_url: dict[str, list[dict]] = defaultdict(list)
    for record in records:
        if record.get("page_title"):
            continue
        url = record.get("url")
        if is_kumariku_result_page(url):
            by_url[str(url)].append(record)

    enriched = 0
    for url, recs in by_url.items():
        title = fetcher(url)
        if not title:
            continue
        for record in recs:
            record["page_title"] = title
            enriched += 1
    return enriched


def resolve_record_gender(record: dict) -> str:
    """1レコードの性別を title→見出し→大会名→URL→既存値→フォールバックの順で再導出する。

    氏名に付いた「(男)」「(女)」から読み取った ``gender_hint`` は、本人の表記なので最優先する。
    """
    if record.get("gender_hint") in (MALE, FEMALE):
        return record["gender_hint"]
    title_gender = extract_gender_from_text(record.get("page_title"))
    if title_gender is not None:
        return title_gender

    section_gender = extract_gender_from_text(record.get("race_section"))
    if section_gender is not None:
        return section_gender

    meet_gender = extract_gender_from_text(record.get("meet_name"))
    if meet_gender is not None:
        return meet_gender

    url_gender = gender_from_url(record.get("url")) or gender_from_url(
        record.get("seed_url")
    )
    if url_gender is not None:
        return url_gender

    race_section = record.get("race_section") or ""
    if _MIXED_MARKER in race_section:
        # 「男女共通」等で女子と誤判定されていた旧キャッシュは男子へ戻す
        return MALE

    existing = record.get("gender")
    if existing in (MALE, FEMALE):
        return existing
    return MALE


def apply_gender_resolution(records: Iterable[dict]) -> int:
    """レコード列の ``gender`` を再導出値で上書きし、変更件数を返す。"""
    changed = 0
    for record in records:
        new_gender = resolve_record_gender(record)
        if record.get("gender") != new_gender:
            record["gender"] = new_gender
            changed += 1
    return changed

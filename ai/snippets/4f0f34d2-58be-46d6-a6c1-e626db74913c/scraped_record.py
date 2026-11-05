"""スクレイプ record の標準スキーマ（v2）。"""
from __future__ import annotations

import re
from typing import Any, Dict, Iterable, List, Optional

from bs4 import BeautifulSoup

SCRAPED_RECORD_SCHEMA_VERSION = 2
# スクレイパー抽出ロジック変更時に increment（URL キャッシュの自動再取得トリガ）
SCRAPER_REVISION = 6

SCRAPED_RECORD_REQUIRED_KEYS = (
    "name",
    "affiliation",
    "distance",
    "time",
    "meet_name",
    "url",
    "race_section",
)

SCRAPED_RECORD_OPTIONAL_KEYS = (
    "no",
    "grade_year",
    "heat",
    "heat_order",
    "lane",
    "place",
    "region",
    "result_note",
    "name_reading",
    "start_time",
    "meet_venue",
    "page_updated_at",
    "event_start_at",
    "meet_gr",
    "meet_records_extra",
    "meet_day_label",
    "meet_date_page",
    "seed_url",
    "meet_date",
    "source_site",
    "record_schema",
    "extras",
)


def is_ekiden_record(record: Dict[str, Any]) -> bool:
    """駅伝の区間記録か。距離が 3km/5km/10km でもSBの対象にしない。"""
    extras = record.get("extras")
    return (isinstance(extras, dict) and extras.get("record_kind") == "駅伝区間") or str(
        record.get("distance") or "").startswith("駅伝")


def build_scraped_record(
    *,
    name: str,
    affiliation: str,
    distance: str,
    time: str,
    meet_name: str,
    url: str,
    race_section: str = "",
    source_site: str = "",
    **fields: Any,
) -> Dict[str, Any]:
    """標準 scraped record を組み立てる。race_section は常に含める。

    性別はキャッシュに保存しない（CSV 出力前に gender_resolver で再導出）。
    """
    record: Dict[str, Any] = {
        "name": name,
        "affiliation": affiliation or "",
        "distance": distance,
        "time": time,
        "meet_name": meet_name,
        "url": url,
        "race_section": race_section or "",
        "record_schema": SCRAPED_RECORD_SCHEMA_VERSION,
    }
    if source_site:
        record["source_site"] = source_site
    for key in SCRAPED_RECORD_OPTIONAL_KEYS:
        if key in ("record_schema", "source_site", "extras"):
            continue
        val = fields.get(key)
        if val is not None and val != "":
            record[key] = val
    extras = fields.get("extras")
    if isinstance(extras, dict) and extras:
        record["extras"] = extras
    return record


def records_satisfy_cache_schema(records: List[Dict]) -> bool:
    """キャッシュ record が v2 必須キーを満たすか。"""
    if not isinstance(records, list):
        return False
    for record in records:
        if not isinstance(record, dict):
            return False
        for key in SCRAPED_RECORD_REQUIRED_KEYS:
            if key not in record:
                return False
    return True


def cache_entry_satisfies_schema(entry: dict) -> bool:
    """URL キャッシュエントリが現行 scraper / record スキーマを満たすか。"""
    if not isinstance(entry, dict):
        return False
    if entry.get("scraper_revision") != SCRAPER_REVISION:
        return False
    records = entry.get("records")
    if not isinstance(records, list):
        return False
    return records_satisfy_cache_schema(records)


def attach_page_context(records: List[Dict], context: Dict[str, Any]) -> List[Dict]:
    """ページ単位メタデータを各 record に複製する。"""
    if not context:
        return records
    for record in records:
        for key, val in context.items():
            if val is not None and val != "" and key not in record:
                record[key] = val
    return records


def parse_kumariku_page_context(soup: BeautifulSoup) -> Dict[str, Any]:
    """kumariku 結果ページから会場・更新日・GR 等を抽出。"""
    ctx: Dict[str, Any] = {}

    for node in soup.children:
        text = str(node) if node else ""
        m = re.search(r"<!--\s*(\d{4}/\d{1,2}/\d{1,2}\s+\d{1,2}:\d{2}:\d{2})", text)
        if m:
            ctx["page_updated_at"] = m.group(1).strip()
            break

    elem = soup.find("p", class_="h3-align")
    if elem:
        lines = [ln.strip() for ln in elem.get_text("\n").splitlines() if ln.strip()]
        if lines:
            ctx["event_start_at"] = lines[0]
        for line in lines:
            if "更新" in line:
                m = re.search(r"(\d{4}/\d{1,2}/\d{1,2}\s+\d{1,2}:\d{2}:\d{2})", line)
                if m:
                    ctx["page_updated_at"] = m.group(1)
            elif "競技場" in line or "会　　場" in line or "会場" in line:
                ctx["meet_venue"] = re.sub(r"^[^:：]+[:：]\s*", "", line).strip()

    pre = soup.find("pre")
    if pre:
        extra_lines: List[str] = []
        for line in pre.get_text().splitlines():
            stripped = line.strip()
            if not stripped:
                continue
            if "大会記録" in stripped or "(GR)" in stripped or "（GR）" in stripped:
                ctx.setdefault("meet_gr", stripped)
            else:
                extra_lines.append(stripped)
        if extra_lines:
            ctx["meet_records_extra"] = extra_lines

    return ctx


def parse_meet7_page_context(soup: BeautifulSoup) -> Dict[str, Any]:
    """meet7 結果ページから日目・開催日を抽出。"""
    ctx: Dict[str, Any] = {}
    for text in soup.stripped_strings:
        day_match = re.search(
            r"(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日\s*[（(]?\s*(\d+)\s*日目",
            text,
        )
        if day_match:
            year, month, day, _ = day_match.groups()
            ctx["meet_day_label"] = text.strip()
            ctx["meet_date_page"] = (
                f"{year}/{int(month):02d}/{int(day):02d}"
            )
            break
        date_match = re.search(r"(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日", text)
        if date_match and "meet_date_page" not in ctx:
            year, month, day = date_match.groups()
            ctx["meet_date_page"] = (
                f"{year}/{int(month):02d}/{int(day):02d}"
            )
    return ctx


def parse_meet_date_text(text: object) -> Optional[str]:
    """日付文字列から YYYY/MM/DD を抽出する。"""
    if text is None:
        return None
    s = str(text).strip()
    if not s:
        return None
    m = re.search(r"(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日", s)
    if m:
        return f"{m.group(1)}/{int(m.group(2)):02d}/{int(m.group(3)):02d}"
    m = re.search(r"(\d{4})/(\d{1,2})/(\d{1,2})", s)
    if m:
        return f"{m.group(1)}/{int(m.group(2)):02d}/{int(m.group(3)):02d}"
    m = re.search(r"(\d{4})-(\d{1,2})-(\d{1,2})", s)
    if m:
        return f"{m.group(1)}/{int(m.group(2)):02d}/{int(m.group(3)):02d}"
    return None


def resolve_scraped_meet_date(record: Dict[str, Any]) -> str:
    """スクレイプ結果から得た日付のみ（urls.csv は含まない）。"""
    for key in ("meet_date_page", "event_start_at"):
        parsed = parse_meet_date_text(record.get(key))
        if parsed:
            return parsed
    return ""


def resolve_record_meet_date(
    record: Dict[str, Any],
    *,
    urls_csv_date: Optional[str] = None,
) -> str:
    """record の日付を解決する。スクレイプ結果を urls.csv より優先。"""
    scraped = resolve_scraped_meet_date(record)
    if scraped:
        return scraped
    injected = parse_meet_date_text(record.get("meet_date"))
    if injected:
        return injected
    if urls_csv_date:
        parsed = parse_meet_date_text(urls_csv_date)
        if parsed:
            return parsed
        return str(urls_csv_date).strip()
    return ""


def build_ref_date_labels(
    records: Iterable[Dict[str, Any]],
    normalize_url_key,
) -> Dict[str, str]:
    """参考 URL ごとにスクレイプ由来の日付ラベルを構築する。"""
    out: Dict[str, str] = {}
    for record in records:
        ref = str(record.get("url") or "").strip()
        if not ref:
            continue
        date = resolve_record_meet_date(record)
        if date:
            out[normalize_url_key(ref)] = date
    return out


def inject_pipeline_context(
    records: Iterable[Dict],
    *,
    seed_url: str,
    meet_date: Optional[str] = None,
) -> List[Dict]:
    """urls.csv 由来の seed_url / meet_date を record に注入。"""
    out: List[Dict] = []
    for record in records:
        rec = dict(record)
        rec["seed_url"] = seed_url
        if meet_date and not rec.get("meet_date"):
            rec["meet_date"] = meet_date
        out.append(rec)
    return out

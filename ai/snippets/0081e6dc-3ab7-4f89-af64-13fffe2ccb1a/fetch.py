"""結果PDFの取得。内容の同一性は sha256、更新確認は Last-Modified で行う。"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib

import requests


@dataclass(frozen=True)
class FetchedPdf:
    url: str
    content: bytes | None  # 304 のときは None
    sha256: str
    last_modified: str


def fetch_pdf(url: str, session: requests.Session, *, last_modified: str = "", sha256: str = "") -> FetchedPdf:
    headers = {"If-Modified-Since": last_modified} if last_modified else {}
    response = session.get(url, headers=headers, timeout=60)
    if response.status_code == 304:
        return FetchedPdf(url, None, sha256, last_modified)
    response.raise_for_status()
    return FetchedPdf(url, response.content, hashlib.sha256(response.content).hexdigest(),
                      response.headers.get("Last-Modified", ""))

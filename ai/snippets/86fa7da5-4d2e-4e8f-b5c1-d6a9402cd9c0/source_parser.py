"""SOURCE.md のパース。"""

from __future__ import annotations

import re

from knowledge_audio.models import SourceRef

SOURCE_HEADING_RE = re.compile(r"^##\s+source:([a-zA-Z0-9][\w-]*)\s*$", re.MULTILINE)
FIELD_RE = re.compile(
    r"^-\s+\*\*(?P<key>[^*]+)\*\*\s*:\s*(?P<value>.*)$",
    re.MULTILINE,
)

REQUIRED_FIELDS = (
    "title",
    "authors",
    "year",
    "journal_or_venue",
    "doi_or_url",
    "type",
    "trust_level",
)


class SourceParseError(ValueError):
    """SOURCE.md の形式エラー。"""


def parse_sources(markdown: str) -> dict[str, SourceRef]:
    matches = list(SOURCE_HEADING_RE.finditer(markdown))
    if not matches:
        raise SourceParseError("## source:<id> 見出しがありません")

    sources: dict[str, SourceRef] = {}
    for i, match in enumerate(matches):
        source_id = match.group(1)
        start = match.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(markdown)
        block = markdown[start:end]
        fields = {m.group("key").strip(): m.group("value").strip() for m in FIELD_RE.finditer(block)}
        missing = [f for f in REQUIRED_FIELDS if not fields.get(f)]
        if missing:
            raise SourceParseError(
                f"source:{source_id} に必須項目が不足: {', '.join(missing)}"
            )
        sources[source_id] = SourceRef(
            id=source_id,
            title=fields["title"],
            authors=fields["authors"],
            year=fields["year"],
            journal_or_venue=fields["journal_or_venue"],
            doi_or_url=fields["doi_or_url"],
            type=fields["type"],
            trust_level=fields["trust_level"],
            summary=fields.get("summary", ""),
            limits=fields.get("limits", ""),
        )
    return sources

from __future__ import annotations

import re
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import yaml

from win_mtg.models import WeekData

ROOT = Path(__file__).resolve().parent.parent.parent
REPORT_TITLE = "日報"
MAX_THEMES_PER_CATEGORY = 4

AUDIT_LINE_RE = re.compile(
    r"^\s*-\s*(?:（未コミット）)?`[^`]*`\s*@\S+\s*—\s*(.+?)\s*$"
)
COMMIT_PREFIX_RE = re.compile(
    r"^(?:feat|fix|chore|refactor|docs?|test|style|perf)(?:\([^)]+\))?!?\s*:?\s*",
    re.IGNORECASE,
)
TODAY_SECTION_RE = re.compile(r"^##\s+本日", re.MULTILINE)
REPO_HEADER_RE = re.compile(r"^###\s+(.+?)\s*$")

# 上にあるルールほど同点時に優先
THEME_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("CI / コード実行", ("Code Interpreter", "Bedrock CI", "AgentCore CI", "Azure CI", "コード実行")),
    ("セキュリティ・認可", ("IDOR", "認可", "fail-closed", "セキュリティ", "Blob", "403", "allowlist", "権限")),
    ("課金・ウォレット", ("ウォレット", "課金", "cost", "バウチャー", "voucher", "billing", "請求", "usage", "JST")),
    ("通知機能", ("通知", "notification", "ベル", "announce", "告知")),
    ("ベクトル化・検索", ("ベクトル", "vector", "FAISS", "merged", "embedding", "VectorStore")),
    ("Agent Teams / スキル", ("Agent Teams", "PMO", "DevOps", "スキル", "crew", "hub agent", "Engineering Teams")),
    ("Studio / ワークフロー", ("workflow", "ワークフロー", "実行履歴", "execution history", "API key")),
    ("管理画面・Console", ("Console", "Admin", "管理画面", "member", "workspace selector", "voucher")),
    ("UI / 表示改善", ("表示", "UI", "Markdown", "吹き出し", "breadcrumbs", "preview", "吹き出し")),
    ("テスト・品質", ("テスト", "audit", "vulnerabilit", "npm audit")),
    ("Redis / セッション", ("Redis", "CLUSTER", "MOVED", "sessionId", "session")),
    ("モデル・メニュー", ("MENUS", "GPT", "Claude", "Opus", "Sonnet", "menuConfig", "defaultModel", "モデル")),
    ("デプロイ・ビルド", ("ZipDeploy", "Oryx", "tsconfig", "build")),
)

# focus_actions カテゴリ名に合わせたリポジトリ → カテゴリ写像
REPO_CATEGORY: dict[str, str] = {
    "narekomu-ai-chatbot": "Chatbot",
    "narekomu-ai-chatbot-functions": "Chatbot",
    "narekomu-ai-agent-studio": "Agent Studio",
    "narekomu-ai-agent-teams": "Agent Teams",
    "narekomu-ai-admin": "Platform",
    "narekomu-ai-console": "Platform",
    "narekomu-ai-auth": "Platform",
    "narekomu-ai-help": "Platform",
    "narekomu-ai-platform": "Platform",
    "emdash-site": "Emdash",
    "emdash-ai-assistant": "Emdash",
    "modx": "MODX",
    "milbon": "AI駆動開発",
    "rd-playwright-mcp": "R&D",
    "rd-daily-report": "R&D",
}


def events_yaml_path(year: int, root: Path | None = None) -> Path:
    base = root or ROOT
    return base / "input" / f"events.{year}.yaml"


def week_monday(week_id: str) -> date:
    year, week = _parse_week_id(week_id)
    return date.fromisocalendar(year, week, 1)


def week_report_dates(week_id: str, *, through: date | None = None) -> list[date]:
    """ISO 週の月曜から、through（既定: その週の金曜）までの日付一覧。"""
    monday = week_monday(week_id)
    friday = monday + timedelta(days=4)
    end = through or friday
    if end < monday:
        return []
    if end > friday:
        end = friday
    days: list[date] = []
    cursor = monday
    while cursor <= end:
        days.append(cursor)
        cursor += timedelta(days=1)
    return days


def repo_to_category(repo_name: str) -> str:
    if repo_name in REPO_CATEGORY:
        return REPO_CATEGORY[repo_name]
    if repo_name.startswith("narekomu-ai-"):
        return repo_name.removeprefix("narekomu-ai-").replace("-", " ").title()
    return repo_name


def parse_daily_report_body(description: str) -> dict[str, list[str]]:
    """日報 description から repo → 作業内容リストを抽出する。"""
    match = TODAY_SECTION_RE.search(description or "")
    if not match:
        return {}
    body = description[match.start() :]
    current_repo: str | None = None
    by_repo: dict[str, list[str]] = {}

    for line in body.splitlines():
        repo_match = REPO_HEADER_RE.match(line)
        if repo_match:
            current_repo = repo_match.group(1).strip()
            by_repo.setdefault(current_repo, [])
            continue
        if not current_repo:
            continue
        audit_match = AUDIT_LINE_RE.match(line)
        if audit_match:
            text = audit_match.group(1).strip()
            if text:
                by_repo[current_repo].append(text)
    return by_repo


def strip_commit_prefix(text: str) -> str:
    stripped = COMMIT_PREFIX_RE.sub("", text.strip())
    return stripped.strip() or text.strip()


def primary_theme(text: str) -> str:
    normalized = strip_commit_prefix(text)
    best_label = ""
    best_score = 0
    for label, keywords in THEME_RULES:
        score = sum(
            1
            for kw in keywords
            if kw.lower() in normalized.lower() or kw in normalized
        )
        if score > best_score:
            best_score = score
            best_label = label
    if best_score > 0:
        return best_label
    lowered = normalized.lower()
    if lowered.startswith("fix") or "修正" in normalized or "不具合" in normalized:
        return "バグ修正"
    if lowered.startswith("feat") or "追加" in normalized or "実装" in normalized:
        return "機能追加"
    if lowered.startswith("doc") or "ドキュメント" in normalized:
        return "ドキュメント"
    if lowered.startswith("test") or "テスト" in normalized:
        return "テスト・品質"
    return "機能改善"


def abstract_items(items: list[str], *, max_themes: int = MAX_THEMES_PER_CATEGORY) -> list[str]:
    """コミットメッセージ群をテーマ別の要約行に抽象化する。"""
    if not items:
        return []
    if len(items) == 1:
        theme = primary_theme(items[0])
        return [theme]

    theme_counts: dict[str, int] = {}
    for item in items:
        theme = primary_theme(item)
        theme_counts[theme] = theme_counts.get(theme, 0) + 1

    ranked = sorted(theme_counts.items(), key=lambda pair: (-pair[1], pair[0]))
    lines: list[str] = []
    for label, count in ranked[:max_themes]:
        if count == 1:
            lines.append(label)
        else:
            lines.append(f"{label}（{count}件）")

    shown = sum(count for _, count in ranked[:max_themes])
    rest = len(items) - shown
    if rest > 0:
        lines.append(f"その他（{rest}件）")
    return lines


def _parse_week_id(week_id: str) -> tuple[int, int]:
    match = re.match(r"^(\d{4})-W(\d{2})$", week_id)
    if not match:
        raise ValueError(f"週 ID の形式が不正です: {week_id}")
    return int(match.group(1)), int(match.group(2))


def _load_events_for_dates(dates: list[date], root: Path) -> list[dict[str, Any]]:
    if not dates:
        return []
    years = sorted({d.year for d in dates})
    date_set = {d.isoformat() for d in dates}
    events: list[dict[str, Any]] = []
    for year in years:
        path = events_yaml_path(year, root)
        if not path.is_file():
            continue
        raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        for event in raw.get("events") or []:
            if str(event.get("title") or "") != REPORT_TITLE:
                continue
            event_date = event.get("date")
            if isinstance(event_date, date):
                event_date = event_date.isoformat()
            if str(event_date or "") not in date_set:
                continue
            events.append(event)
    events.sort(key=lambda e: str(e.get("date") or ""))
    return events


def build_weekly_done_from_reports(
    week_id: str,
    root: Path | None = None,
    *,
    through: date | None = None,
) -> dict[str, tuple[str, ...]]:
    """今週の日報イベントから weekly_done（カテゴリ → 作業一覧）を構築する。"""
    base = root or ROOT
    dates = week_report_dates(week_id, through=through)
    events = _load_events_for_dates(dates, base)

    category_items: dict[str, list[str]] = {}
    seen: set[tuple[str, str]] = set()

    for event in events:
        by_repo = parse_daily_report_body(str(event.get("description") or ""))
        for repo, items in by_repo.items():
            category = repo_to_category(repo)
            bucket = category_items.setdefault(category, [])
            for item in items:
                key = (category, item)
                if key in seen:
                    continue
                seen.add(key)
                bucket.append(item)

    return {
        category: tuple(abstract_items(items))
        for category, items in sorted(category_items.items())
        if items
    }


def merge_weekly_done(
    auto: dict[str, tuple[str, ...]],
    manual: dict[str, tuple[str, ...]],
) -> dict[str, tuple[str, ...]]:
    """日報由来（抽象化済み）を正とし、YAML の manual は未収載分のみ追加する。"""
    merged: dict[str, list[str]] = {
        category: list(items) for category, items in auto.items()
    }
    seen = {(cat, item) for cat, items in auto.items() for item in items}
    for category, items in manual.items():
        bucket = merged.setdefault(category, [])
        for item in items:
            key = (category, item)
            if key in seen:
                continue
            seen.add(key)
            bucket.append(item)
    return {category: tuple(items) for category, items in sorted(merged.items()) if items}


def apply_weekly_done_from_daily_reports(week: WeekData, root: Path | None = None) -> WeekData:
    from dataclasses import replace

    auto = build_weekly_done_from_reports(
        week.week,
        root,
        through=week.presentation_date,
    )
    merged = merge_weekly_done(auto, week.weekly_done)
    return replace(week, weekly_done=merged)

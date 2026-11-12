"""Unity Catalog の権限を、宣言（誰に・何を・どの権限）から GRANT / REVOKE 文にする。

- 権限の名前と、対象の種類（CATALOG / SCHEMA / TABLE / VOLUME / FUNCTION）の組み合わせを検査する
- 対象と付与先は必ずバッククォートで囲む
- plan_grants で、現在の権限（SHOW GRANTS の結果）との差分だけを出す（余分な権限は REVOKE）
Spark にも Databricks にも依存しない（文を作るだけ。実行は呼び出し側で spark.sql に渡す）。
権限の体系は Databricks の更新で増えるので、新しい権限は PRIVILEGES に追加する。
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable, Mapping, Sequence

# 対象の種類ごとに付与できる権限（主なもの）。ALL PRIVILEGES は広すぎるので、既定では受け付けない
PRIVILEGES: Mapping[str, frozenset[str]] = {
    "CATALOG": frozenset({"USE CATALOG", "USE SCHEMA", "SELECT", "MODIFY", "CREATE SCHEMA", "CREATE TABLE", "CREATE VOLUME", "CREATE FUNCTION", "CREATE MATERIALIZED VIEW", "CREATE MODEL", "EXECUTE", "READ VOLUME", "WRITE VOLUME", "APPLY TAG", "BROWSE", "REFRESH", "MANAGE"}),
    "SCHEMA": frozenset({"USE SCHEMA", "SELECT", "MODIFY", "CREATE TABLE", "CREATE VOLUME", "CREATE FUNCTION", "CREATE MATERIALIZED VIEW", "CREATE MODEL", "EXECUTE", "READ VOLUME", "WRITE VOLUME", "APPLY TAG", "REFRESH", "MANAGE"}),
    "TABLE": frozenset({"SELECT", "MODIFY", "APPLY TAG", "MANAGE"}),
    "VIEW": frozenset({"SELECT", "APPLY TAG", "MANAGE"}),
    "VOLUME": frozenset({"READ VOLUME", "WRITE VOLUME", "APPLY TAG", "MANAGE"}),
    "FUNCTION": frozenset({"EXECUTE", "MANAGE"}),
}
_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
# グループ名・サービスプリンシパルのアプリケーション ID・メールアドレスに使われる文字だけを許可する
_PRINCIPAL = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 _.@+-]{0,254}$")
_DEPTH = {"CATALOG": 1, "SCHEMA": 2, "TABLE": 3, "VIEW": 3, "VOLUME": 3, "FUNCTION": 3}


class GrantError(ValueError):
    """権限の宣言の誤り。"""


@dataclass(frozen=True, order=True)
class Grant:
    securable_type: str
    securable: str  # 'catalog' / 'catalog.schema' / 'catalog.schema.table'
    principal: str
    privilege: str


def _securable(securable_type: str, name: str) -> str:
    parts = [p.strip().strip("`") for p in name.split(".")]
    if len(parts) != _DEPTH[securable_type]:
        raise GrantError(f"{securable_type} の名前は {_DEPTH[securable_type]} 階層で指定してください: {name!r}")
    for p in parts:
        if not _IDENT.match(p):
            raise GrantError(f"名前が不正です: {name!r}")
    return ".".join(parts)


def normalize(grant: Grant, *, allow_all_privileges: bool = False) -> Grant:
    """大文字小文字と空白をそろえ、種類・名前・権限・付与先を検査する。"""
    stype = " ".join(str(grant.securable_type).upper().split())
    if stype not in PRIVILEGES:
        raise GrantError(f"対象の種類が不正です: {grant.securable_type!r}（{' / '.join(PRIVILEGES)}）")
    privilege = " ".join(str(grant.privilege).upper().replace("_", " ").split())
    if privilege == "ALL PRIVILEGES":
        if not allow_all_privileges:
            raise GrantError("ALL PRIVILEGES は使えません（必要な権限を個別に指定する。意図して使う場合は allow_all_privileges=True）")
    elif privilege not in PRIVILEGES[stype]:
        raise GrantError(f"{stype} に {grant.privilege!r} は付与できません（{', '.join(sorted(PRIVILEGES[stype]))}）")
    principal = str(grant.principal).strip()
    if not _PRINCIPAL.match(principal):
        raise GrantError(f"付与先の名前が不正です: {grant.principal!r}")
    return Grant(stype, _securable(stype, grant.securable), principal, privilege)


def _target(g: Grant) -> str:
    # ビューへの権限は GRANT ... ON TABLE で付与する
    keyword = "TABLE" if g.securable_type == "VIEW" else g.securable_type
    return f"{keyword} {'.'.join(f'`{p}`' for p in g.securable.split('.'))}"


def grant_sql(grant: Grant, **kwargs: bool) -> str:
    g = normalize(grant, **kwargs)
    return f"GRANT {g.privilege} ON {_target(g)} TO `{g.principal}`"


def revoke_sql(grant: Grant, **kwargs: bool) -> str:
    g = normalize(grant, **kwargs)
    return f"REVOKE {g.privilege} ON {_target(g)} FROM `{g.principal}`"


def expand(spec: Mapping[str, Mapping[str, Mapping[str, Sequence[str]]]]) -> list[Grant]:
    """宣言 {種類: {対象: {付与先: [権限, ...]}}} を Grant の一覧にする。

    例: {"SCHEMA": {"prod_sales.gold": {"analysts": ["USE SCHEMA", "SELECT"]}}}
    """
    out: list[Grant] = []
    for stype, securables in spec.items():
        for securable, principals in securables.items():
            for principal, privileges in principals.items():
                if isinstance(privileges, str):
                    raise GrantError(f"権限は一覧で指定してください: {securable} / {principal}")
                out.extend(Grant(stype, securable, principal, p) for p in privileges)
    return out


def with_usage(grants: Iterable[Grant]) -> list[Grant]:
    """表・スキーマへの権限に必要な、上位の USE CATALOG / USE SCHEMA を補う（付け忘れると SELECT があっても読めない）。"""
    out: set[Grant] = set()
    for raw in grants:
        g = normalize(raw)
        out.add(g)
        parts = g.securable.split(".")
        if len(parts) >= 2:
            out.add(Grant("CATALOG", parts[0], g.principal, "USE CATALOG"))
        if len(parts) == 3:
            out.add(Grant("SCHEMA", ".".join(parts[:2]), g.principal, "USE SCHEMA"))
    return sorted(out)


def from_show_grants(securable_type: str, securable: str, rows: Iterable[Mapping[str, str]]) -> list[Grant]:
    """SHOW GRANTS ON <種類> <名前> の結果（Principal / ActionType / ObjectType / ObjectKey）を Grant にする。

    上位から継承された権限（ObjectKey が対象と違う行）は除く。権限の表記（USE_CATALOG など）は normalize でそろえる。
    """
    stype = " ".join(securable_type.upper().split())
    name = _securable(stype, securable)
    out = []
    for row in rows:
        key = str(row.get("ObjectKey") or row.get("object_key") or name).strip("`")
        if key.lower() != name.lower():
            continue
        out.append(Grant(stype, name, str(row.get("Principal") or row.get("principal")), str(row.get("ActionType") or row.get("action_type"))))
    return out


@dataclass(frozen=True)
class GrantPlan:
    grants: tuple[Grant, ...]
    revokes: tuple[Grant, ...]

    @property
    def statements(self) -> list[str]:
        """実行する文。REVOKE を先にする（権限を移し替えるとき、一時的に広がらないように）。"""
        return [revoke_sql(g, allow_all_privileges=True) for g in self.revokes] + [grant_sql(g) for g in self.grants]


def plan_grants(desired: Iterable[Grant], current: Iterable[Grant], *, revoke_extra: bool = True, protected_principals: Sequence[str] = ()) -> GrantPlan:
    """宣言と現在の権限の差分を出す。

    revoke_extra=False なら、宣言にない権限を残す（付与だけ行う）。
    protected_principals に入れた付与先（管理者グループなど）の権限は REVOKE しない。
    宣言に出てこない対象（securable）の権限には触れない。
    """
    want = {normalize(g) for g in desired}
    have = {normalize(g, allow_all_privileges=True) for g in current}
    scopes = {(g.securable_type, g.securable.lower()) for g in want}
    key = lambda g: (g.securable_type, g.securable.lower(), g.principal.lower(), g.privilege)  # noqa: E731
    want_keys, have_keys = {key(g) for g in want}, {key(g) for g in have}
    protected = {p.lower() for p in protected_principals}
    grants = sorted(g for g in want if key(g) not in have_keys)
    revokes = sorted(g for g in have if revoke_extra and key(g) not in want_keys and (g.securable_type, g.securable.lower()) in scopes and g.principal.lower() not in protected)
    return GrantPlan(tuple(grants), tuple(revokes))

"""Databricks ジョブの設定（環境ごとのカタログ名・表名の組み立て・パラメーターの取得）。

- 環境（dev / stg / prod）ごとに Unity Catalog のカタログを分け、コードは同じにする
- 表名は必ず検査してバッククォートで囲む（パラメーターを SQL に埋め込むときの事故を防ぐ）
- パラメーターは「ジョブのウィジェット → コマンドライン引数 → 環境変数 → 既定値」の順に探すので、
  ノートブック・Python ホイールのタスク・ローカルのテストのどれでも同じコードで動く
Spark にも Databricks にも依存しない（純粋な Python。3.9 以上）。
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from typing import Any, Mapping, Sequence

_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,254}$")
_PARAM = re.compile(r"^[A-Za-z_][A-Za-z0-9_-]{0,99}$")
LAYERS = ("bronze", "silver", "gold")


class ConfigError(ValueError):
    """設定・パラメーターの誤り。"""


def check_ident(name: str, what: str = "名前") -> str:
    """カタログ・スキーマ・表・列の名前を検査する（英数字とアンダースコアだけ。Unity Catalog の推奨に合わせる）。"""
    if not isinstance(name, str) or not _IDENT.match(name):
        raise ConfigError(f"{what}が不正です（英字かアンダースコアで始まる英数字・アンダースコア、255 文字以内）: {name!r}")
    return name


def quote_ident(name: str) -> str:
    """名前を検査してバッククォートで囲む。"""
    return f"`{check_ident(name)}`"


def full_name(catalog: str | None, schema: str, table: str) -> str:
    """`catalog`.`schema`.`table` を作る。catalog が None なら 2 階層（ローカルのテスト・hive_metastore 用）。"""
    parts = ([catalog] if catalog else []) + [schema, table]
    return ".".join(quote_ident(p) for p in parts)


def parse_full_name(name: str) -> tuple[str | None, str, str]:
    """'catalog.schema.table' または 'schema.table' を分解して検査する（バッククォートつきも可）。"""
    parts = [p.strip().strip("`") for p in name.split(".")]
    if len(parts) not in (2, 3):
        raise ConfigError(f"表名は schema.table か catalog.schema.table で指定してください: {name!r}")
    for p in parts:
        check_ident(p, "表名の一部")
    return (parts[0], parts[1], parts[2]) if len(parts) == 3 else (None, parts[0], parts[1])


@dataclass(frozen=True)
class EnvConfig:
    """環境ごとの配置先。カタログは '<env>_<domain>'（例: prod_sales）、スキーマは層の名前（bronze / silver / gold）。"""

    env: str
    domain: str
    catalog: str | None = None  # 省略時は '<env>_<domain>'。ローカルのテストでは use_catalog=False にする
    use_catalog: bool = True
    schema_prefix: str = ""  # 開発者ごとに分けるとき（例: 'taro_'）
    checkpoint_root: str | None = None  # 例: '/Volumes/prod_sales/ops/checkpoints'
    extra: Mapping[str, str] = field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.env not in ("dev", "stg", "prod"):
            raise ConfigError(f"env は dev / stg / prod のいずれかです: {self.env!r}")
        check_ident(self.domain, "domain")
        if self.catalog is not None:
            check_ident(self.catalog, "catalog")
        if self.schema_prefix and not re.match(r"^[A-Za-z_][A-Za-z0-9_]{0,63}$", self.schema_prefix):
            raise ConfigError(f"schema_prefix が不正です: {self.schema_prefix!r}")
        if self.env == "prod" and self.schema_prefix:
            raise ConfigError("prod では schema_prefix を使えません（個人用のスキーマは dev だけ）")

    @property
    def catalog_name(self) -> str | None:
        if not self.use_catalog:
            return None
        return self.catalog or f"{self.env}_{self.domain}"

    def schema(self, layer: str) -> str:
        if layer not in LAYERS and not _IDENT.match(layer):
            raise ConfigError(f"層の名前が不正です: {layer!r}")
        return check_ident(f"{self.schema_prefix}{layer}", "スキーマ名")

    def table(self, layer: str, name: str) -> str:
        """層と表名から、バッククォートつきの完全な表名を返す。"""
        return full_name(self.catalog_name, self.schema(layer), name)

    def checkpoint(self, name: str) -> str:
        """ストリーミングのチェックポイントの場所（表ごとに 1 つ。使い回さない）。"""
        if not self.checkpoint_root:
            raise ConfigError("checkpoint_root が設定されていません")
        return f"{self.checkpoint_root.rstrip('/')}/{check_ident(name, 'チェックポイント名')}"


def _from_argv(name: str, argv: Sequence[str]) -> str | None:
    for i, arg in enumerate(argv):
        if arg == f"--{name}":
            if i + 1 >= len(argv):
                raise ConfigError(f"--{name} に値がありません")
            return argv[i + 1]
        if arg.startswith(f"--{name}="):
            return arg.split("=", 1)[1]
    return None


_MISSING: Any = object()


def get_param(name: str, default: Any = _MISSING, *, dbutils: Any = None, argv: Sequence[str] | None = None, env: Mapping[str, str] | None = None) -> str:
    """パラメーターを「ウィジェット → 引数（--name value / --name=value）→ 環境変数（NAME）→ 既定値」の順に探す。

    空文字は「未指定」とみなす（ジョブのパラメーターを空欄にした場合に、既定値を使えるようにするため）。
    見つからず既定値もなければ ConfigError。
    """
    if not _PARAM.match(name):
        raise ConfigError(f"パラメーター名が不正です: {name!r}")
    if dbutils is not None:
        try:
            value = dbutils.widgets.get(name)
        except Exception:  # ウィジェットが定義されていない（Py4JJavaError など）
            value = None
        if value not in (None, ""):
            return str(value)
    value = _from_argv(name, argv if argv is not None else [])
    if value not in (None, ""):
        return str(value)
    value = (env if env is not None else os.environ).get(name.upper().replace("-", "_"))
    if value not in (None, ""):
        return str(value)
    if default is _MISSING:
        raise ConfigError(f"パラメーター {name} が指定されていません")
    return default


def get_date_param(name: str, default: Any = _MISSING, **kwargs: Any) -> str:
    """YYYY-MM-DD の日付パラメーターを取得して検査する（処理対象日など）。"""
    import datetime

    value = get_param(name, default, **kwargs)
    try:
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", value):
            raise ValueError
        datetime.date.fromisoformat(value)
    except (ValueError, TypeError):
        raise ConfigError(f"パラメーター {name} は YYYY-MM-DD の実在する日付にしてください: {value!r}") from None
    return value


def load_env_config(*, dbutils: Any = None, argv: Sequence[str] | None = None, env: Mapping[str, str] | None = None, domain: str | None = None) -> EnvConfig:
    """パラメーター env / domain / catalog / schema_prefix / checkpoint_root から EnvConfig を作る。"""
    kw = {"dbutils": dbutils, "argv": argv, "env": env}
    return EnvConfig(
        env=get_param("env", **kw),
        domain=domain or get_param("domain", **kw),
        catalog=get_param("catalog", None, **kw),
        schema_prefix=get_param("schema_prefix", "", **kw),
        checkpoint_root=get_param("checkpoint_root", None, **kw),
    )

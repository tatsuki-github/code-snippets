import pytest

from dbx_config import ConfigError, EnvConfig, check_ident, full_name, get_date_param, get_param, load_env_config, parse_full_name, quote_ident


class FakeWidgets:
    def __init__(self, values):
        self.values = values

    def get(self, name):
        if name not in self.values:
            raise RuntimeError("InputWidgetNotDefined")
        return self.values[name]


class FakeDbutils:
    def __init__(self, values):
        self.widgets = FakeWidgets(values)


def test_identifiers_are_validated_and_quoted():
    assert quote_ident("orders_2026") == "`orders_2026`"
    assert full_name("prod_sales", "silver", "orders") == "`prod_sales`.`silver`.`orders`"
    assert full_name(None, "silver", "orders") == "`silver`.`orders`"
    for bad in ["", "1abc", "a-b", "a b", "a`; DROP TABLE x; --", "a.b", "日本語", "a" * 256, None, 1]:
        with pytest.raises(ConfigError):
            check_ident(bad)
    assert parse_full_name("`c`.`s`.`t`") == ("c", "s", "t")
    assert parse_full_name("s.t") == (None, "s", "t")
    for bad in ["t", "a.b.c.d", "s.t; DROP", "s.", ""]:
        with pytest.raises(ConfigError):
            parse_full_name(bad)


def test_env_config_builds_names_per_environment():
    prod = EnvConfig(env="prod", domain="sales", checkpoint_root="/Volumes/prod_sales/ops/checkpoints/")
    assert prod.table("silver", "orders") == "`prod_sales`.`silver`.`orders`"
    assert prod.checkpoint("bronze_orders") == "/Volumes/prod_sales/ops/checkpoints/bronze_orders"
    dev = EnvConfig(env="dev", domain="sales", schema_prefix="taro_")
    assert dev.table("bronze", "orders") == "`dev_sales`.`taro_bronze`.`orders`"
    assert EnvConfig(env="stg", domain="sales", catalog="shared").table("gold", "kpi") == "`shared`.`gold`.`kpi`"
    assert EnvConfig(env="dev", domain="sales", use_catalog=False).table("gold", "kpi") == "`gold`.`kpi`"
    for kwargs in [{"env": "production", "domain": "sales"}, {"env": "dev", "domain": "sa-les"}, {"env": "prod", "domain": "sales", "schema_prefix": "taro_"}, {"env": "dev", "domain": "sales", "schema_prefix": "x;"}, {"env": "dev", "domain": "sales", "catalog": "a.b"}]:
        with pytest.raises(ConfigError):
            EnvConfig(**kwargs)
    with pytest.raises(ConfigError):
        dev.checkpoint("x")
    with pytest.raises(ConfigError):
        prod.checkpoint("../x")
    with pytest.raises(ConfigError):
        prod.table("silver", "orders; DROP")


def test_get_param_precedence_widget_argv_env_default():
    dbutils = FakeDbutils({"env": "prod", "empty": ""})
    argv = ["--env", "stg", "--limit=10", "--empty", "", "--flag"]
    env = {"ENV": "dev", "TARGET_DATE": "2026-04-01", "EMPTY": ""}
    assert get_param("env", dbutils=dbutils, argv=argv, env=env) == "prod"
    assert get_param("env", argv=argv, env=env) == "stg"
    assert get_param("env", argv=[], env=env) == "dev"
    assert get_param("limit", argv=argv, env={}) == "10"
    assert get_param("target-date", argv=[], env=env) == "2026-04-01"
    assert get_param("empty", "fallback", dbutils=dbutils, argv=argv, env=env) == "fallback"  # 空欄は未指定
    assert get_param("missing", None, argv=[], env={}) is None
    with pytest.raises(ConfigError, match="指定されていません"):
        get_param("missing", argv=[], env={})
    with pytest.raises(ConfigError, match="値がありません"):
        get_param("flag", argv=argv, env={})
    with pytest.raises(ConfigError):
        get_param("bad name", "x")


def test_date_param_and_load_env_config():
    assert get_date_param("d", argv=["--d", "2024-02-29"], env={}) == "2024-02-29"
    for bad in ["2026-02-30", "2026/04/01", "20260401", "2026-4-1", "today", "2026-04-01; DROP"]:
        with pytest.raises(ConfigError):
            get_date_param("d", argv=["--d", bad], env={})
    cfg = load_env_config(argv=["--env", "dev", "--schema_prefix", "taro_", "--checkpoint_root", "/Volumes/x/y"], env={}, domain="sales")
    assert cfg == EnvConfig(env="dev", domain="sales", schema_prefix="taro_", checkpoint_root="/Volumes/x/y")
    with pytest.raises(ConfigError):
        load_env_config(argv=[], env={}, domain="sales")

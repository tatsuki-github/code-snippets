"""uc_setup.sql の静的な検査。"""
import pathlib
import re

import pytest

HERE = pathlib.Path(__file__).parent


def test_uc_setup_sql_is_rerunnable_and_grants_to_groups():
    sql = (HERE / "uc_setup.sql").read_text(encoding="utf-8")
    statements = [s.strip() for s in re.sub(r"--[^\n]*", "", sql).split(";") if s.strip()]
    assert len(statements) >= 20
    for s in statements:
        head = " ".join(s.split()[:3]).upper()
        assert head.startswith(("CREATE CATALOG IF", "CREATE SCHEMA IF", "CREATE VOLUME IF", "CREATE OR REPLACE", "GRANT ", "SHOW GRANTS")), s[:60]
        assert s.count("(") == s.count(")") and s.count("'") % 2 == 0, s[:60]
    grants = [s for s in statements if s.upper().startswith("GRANT")]
    assert all(re.search(r" TO `[a-z-]+`$", g) for g in grants)  # 付与先はグループ（バッククォートつき）
    assert not any("ALL PRIVILEGES" in g.upper() for g in grants)
    analysts = [g for g in grants if "`analysts`" in g]
    assert all("MODIFY" not in g and ("prod_sales.gold" in g or "ON CATALOG" in g) for g in analysts)  # アナリストは gold の参照だけ
    # 作るスキーマと、権限を付与するスキーマが対応している
    created = set(re.findall(r"CREATE SCHEMA IF NOT EXISTS (\S+)", sql))
    assert set(re.findall(r"ON SCHEMA (\S+) TO", sql)) <= created


def test_privileges_are_grantable_on_each_securable_type():
    """uc_grants（同じカタログの部品）が同じフォルダーにあれば、その権限表と矛盾しないことを確かめる。"""
    privileges = pytest.importorskip("uc_grants").PRIVILEGES
    sql = (HERE / "uc_setup.sql").read_text(encoding="utf-8")
    grants = [s.strip() for s in re.sub(r"--[^\n]*", "", sql).split(";") if s.strip().upper().startswith("GRANT")]
    for g in grants:
        m = re.match(r"GRANT (.+?) ON (CATALOG|SCHEMA|VOLUME) ", g)
        for privilege in m.group(1).split(", "):
            assert privilege in privileges[m.group(2)], g

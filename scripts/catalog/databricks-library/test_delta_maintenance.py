import pytest

from delta_maintenance import MaintenanceError, MaintenancePolicy, check_table_name, plan_maintenance, run_for_tables, run_maintenance

MB = 1024 * 1024


def test_plan_decides_from_file_statistics():
    small = plan_maintenance("c.s.t", {"format": "delta", "numFiles": 200, "sizeInBytes": 200 * MB})
    assert small.optimize and small.statements == ("OPTIMIZE c.s.t", "VACUUM c.s.t RETAIN 168 HOURS")
    assert "平均 1.0 MB のファイルが 200 個" in small.reasons[0]
    healthy = plan_maintenance("c.s.t", {"format": "delta", "numFiles": 50, "sizeInBytes": 50 * 128 * MB})
    assert not healthy.optimize and healthy.statements == ("VACUUM c.s.t RETAIN 168 HOURS",)
    tiny = plan_maintenance("s.t", {"numFiles": 3, "sizeInBytes": 1000}, MaintenancePolicy(vacuum=False))
    assert not tiny.optimize and tiny.statements == ()
    z = plan_maintenance("`c`.`s`.`t`", {"numFiles": 100, "sizeInBytes": MB}, MaintenancePolicy(zorder_by=("customer_id", "order_date"), retention_hours=336))
    assert z.statements == ("OPTIMIZE `c`.`s`.`t` ZORDER BY (`customer_id`, `order_date`)", "VACUUM `c`.`s`.`t` RETAIN 336 HOURS")
    assert plan_maintenance("s.t", {"numFiles": 0, "sizeInBytes": 0}).optimize is False


def test_invalid_settings_are_rejected():
    for kwargs in [{"retention_hours": 0}, {"retention_hours": 167}, {"small_file_mb": 0}, {"min_files": 0}, {"zorder_by": ("a; DROP",)}]:
        with pytest.raises(MaintenanceError):
            MaintenancePolicy(**kwargs)
    for bad in ["t", "a.b.c.d", "s.t; DROP TABLE x", "s.t RETAIN 0 HOURS", "", None, "s .t"]:
        with pytest.raises(MaintenanceError):
            check_table_name(bad)
    with pytest.raises(MaintenanceError, match="Delta の表ではありません"):
        plan_maintenance("s.t", {"format": "parquet", "numFiles": 100, "sizeInBytes": 1})
    with pytest.raises(MaintenanceError, match="リキッドクラスタリング"):
        plan_maintenance("s.t", {"numFiles": 100, "sizeInBytes": 1, "clusteringColumns": ["id"]}, MaintenancePolicy(zorder_by=("id",)))


def test_run_compacts_small_files_and_keeps_data(spark, schema):
    pytest.importorskip("delta")
    table = f"{schema}.events"
    spark.range(0, 3000).repartition(30).write.format("delta").saveAsTable(table)
    dry = run_maintenance(spark, table, dry_run=True)
    assert dry["files_before"] == 30 and not dry["executed"] and dry["statements"][0] == f"OPTIMIZE {table}"
    done = run_maintenance(spark, table)
    assert done["executed"] and done["files_after"] == 1
    assert spark.table(table).count() == 3000
    assert spark.read.option("versionAsOf", 0).table(table).count() == 3000  # 保持期間内なので、前の版も読める
    again = run_maintenance(spark, table)  # 2 回目は統合しない
    assert again["statements"] == [f"VACUUM {table} RETAIN 168 HOURS"]
    results = run_for_tables(spark, [table, f"{schema}.missing", "bad name"])
    assert results[0]["executed"] and "error" in results[1] and "MaintenanceError" in results[2]["error"]

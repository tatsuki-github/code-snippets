"""uc_grants の使用例: 権限を宣言で管理し、差分だけを適用する。"""
from uc_grants import expand, from_show_grants, plan_grants, with_usage

SPEC = {
    "SCHEMA": {
        "prod_sales.gold": {"analysts": ["SELECT"], "bi-service-principal": ["SELECT"]},
        "prod_sales.silver": {"data-engineers": ["SELECT", "MODIFY", "CREATE TABLE"]},
    },
    "TABLE": {"prod_sales.silver.customers": {"support-team": ["SELECT"]}},  # 個人情報を含む表は、表の単位で付与する
}
desired = with_usage(expand(SPEC))  # USE CATALOG / USE SCHEMA を補う

# 現在の権限を読み、差分を出す（Databricks 上で実行する部分）
# current = []
# for stype, name in {(g.securable_type, g.securable) for g in desired}:
#     rows = [r.asDict() for r in spark.sql(f"SHOW GRANTS ON {stype} {name}").collect()]
#     current += from_show_grants(stype, name, rows)
current = from_show_grants("SCHEMA", "prod_sales.gold", [{"Principal": "analysts", "ActionType": "SELECT", "ObjectType": "SCHEMA", "ObjectKey": "prod_sales.gold"}, {"Principal": "interns", "ActionType": "SELECT", "ObjectType": "SCHEMA", "ObjectKey": "prod_sales.gold"}])

plan = plan_grants(desired, current, protected_principals=["account-admins"])
for statement in plan.statements:  # まず表示してレビューし、問題なければ spark.sql(statement) で実行する
    print(statement)

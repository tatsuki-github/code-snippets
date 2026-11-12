import pytest

from uc_grants import Grant, GrantError, expand, from_show_grants, grant_sql, normalize, plan_grants, revoke_sql, with_usage


def test_grant_and_revoke_statements_are_quoted():
    assert grant_sql(Grant("schema", "prod_sales.gold", "analysts", "select")) == "GRANT SELECT ON SCHEMA `prod_sales`.`gold` TO `analysts`"
    assert grant_sql(Grant("TABLE", "`c`.`s`.`t`", "user@example.com", "MODIFY")) == "GRANT MODIFY ON TABLE `c`.`s`.`t` TO `user@example.com`"
    assert grant_sql(Grant("CATALOG", "c", "6f2c3b1e-0000-4000-8000-123456789abc", "use_catalog")) == "GRANT USE CATALOG ON CATALOG `c` TO `6f2c3b1e-0000-4000-8000-123456789abc`"
    assert grant_sql(Grant("VIEW", "c.s.v", "g", "SELECT")) == "GRANT SELECT ON TABLE `c`.`s`.`v` TO `g`"
    assert grant_sql(Grant("VOLUME", "c.s.landing", "ingest job", "READ  VOLUME")) == "GRANT READ VOLUME ON VOLUME `c`.`s`.`landing` TO `ingest job`"
    assert revoke_sql(Grant("FUNCTION", "c.s.mask_email", "g", "EXECUTE")) == "REVOKE EXECUTE ON FUNCTION `c`.`s`.`mask_email` FROM `g`"


@pytest.mark.parametrize(
    "grant",
    [
        Grant("DATABASE", "c.s", "g", "SELECT"),
        Grant("TABLE", "c.s", "g", "SELECT"),  # 階層が足りない
        Grant("SCHEMA", "c.s.t", "g", "SELECT"),
        Grant("TABLE", "c.s.t", "g", "CREATE TABLE"),  # 表には付与できない
        Grant("TABLE", "c.s.t", "g", "DROP"),
        Grant("TABLE", "c.s.t`; DROP TABLE x; --", "g", "SELECT"),
        Grant("TABLE", "c.s.t", "g`; GRANT ALL PRIVILEGES ON CATALOG c TO `x", "SELECT"),
        Grant("TABLE", "c.s.t", "", "SELECT"),
        Grant("TABLE", "c.s.t", "g", "SELECT; DROP"),
        Grant("CATALOG", "c", "g", "ALL PRIVILEGES"),
    ],
)
def test_invalid_grants_are_rejected(grant):
    with pytest.raises(GrantError):
        grant_sql(grant)


def test_all_privileges_requires_opt_in():
    assert grant_sql(Grant("SCHEMA", "c.s", "admins", "all privileges"), allow_all_privileges=True) == "GRANT ALL PRIVILEGES ON SCHEMA `c`.`s` TO `admins`"


def test_expand_and_with_usage_add_parent_privileges():
    grants = with_usage(expand({"TABLE": {"c.s.t": {"g": ["SELECT"]}}, "SCHEMA": {"c.gold": {"g": ["SELECT"], "h": ["SELECT", "MODIFY"]}}}))
    assert [grant_sql(g) for g in grants] == [
        "GRANT USE CATALOG ON CATALOG `c` TO `g`",
        "GRANT USE CATALOG ON CATALOG `c` TO `h`",
        "GRANT SELECT ON SCHEMA `c`.`gold` TO `g`",
        "GRANT MODIFY ON SCHEMA `c`.`gold` TO `h`",
        "GRANT SELECT ON SCHEMA `c`.`gold` TO `h`",
        "GRANT USE SCHEMA ON SCHEMA `c`.`s` TO `g`",
        "GRANT SELECT ON TABLE `c`.`s`.`t` TO `g`",
    ]
    with pytest.raises(GrantError, match="一覧"):
        expand({"SCHEMA": {"c.s": {"g": "SELECT"}}})


def test_plan_is_a_minimal_diff_and_idempotent():
    desired = expand({"SCHEMA": {"c.gold": {"analysts": ["USE SCHEMA", "SELECT"], "bi": ["SELECT"]}}})
    current = from_show_grants(
        "schema",
        "c.gold",
        [
            {"Principal": "analysts", "ActionType": "SELECT", "ObjectType": "SCHEMA", "ObjectKey": "c.gold"},
            {"Principal": "Analysts", "ActionType": "USE_SCHEMA", "ObjectType": "SCHEMA", "ObjectKey": "C.Gold"},  # 表記ゆれ
            {"Principal": "interns", "ActionType": "MODIFY", "ObjectType": "SCHEMA", "ObjectKey": "c.gold"},
            {"Principal": "admins", "ActionType": "ALL PRIVILEGES", "ObjectType": "SCHEMA", "ObjectKey": "c.gold"},
            {"Principal": "everyone", "ActionType": "SELECT", "ObjectType": "CATALOG", "ObjectKey": "c"},  # 継承分は対象外
        ],
    )
    plan = plan_grants(desired, current, protected_principals=["Admins"])
    assert plan.statements == ["REVOKE MODIFY ON SCHEMA `c`.`gold` FROM `interns`", "GRANT SELECT ON SCHEMA `c`.`gold` TO `bi`"]
    assert plan_grants(desired, current, revoke_extra=False).statements == ["GRANT SELECT ON SCHEMA `c`.`gold` TO `bi`"]
    applied = [g for g in current if g.principal != "interns"] + [Grant("SCHEMA", "c.gold", "bi", "SELECT")]
    assert plan_grants(desired, applied, protected_principals=["admins"]).statements == []


def test_plan_does_not_touch_securables_outside_the_declaration():
    desired = [Grant("SCHEMA", "c.gold", "g", "SELECT")]
    current = [Grant("SCHEMA", "c.silver", "someone", "SELECT"), Grant("SCHEMA", "c.gold", "g", "SELECT")]
    assert plan_grants(desired, current).statements == []
    assert normalize(Grant("schema", " c . gold ", " g ", "use  schema")) == Grant("SCHEMA", "c.gold", "g", "USE SCHEMA")

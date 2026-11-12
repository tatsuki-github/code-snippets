"""ci-databricks.yml の静的な検査。"""
import pathlib
import re

import pytest

yaml = pytest.importorskip("yaml")
HERE = pathlib.Path(__file__).parent

SECRET = r"dapi[0-9a-f]{32}|-----BEGIN [A-Z ]*PRIVATE KEY|client_secret\s*[:=]\s*['\"]?[A-Za-z0-9]{20,}"

def test_ci_workflow_tests_before_deploy_and_uses_secrets():
    ci = yaml.safe_load((HERE / "ci-databricks.yml").read_text(encoding="utf-8"))
    triggers = ci.get("on") or ci.get(True)  # YAML 1.1 では on が真偽値として読まれる
    assert set(triggers) == {"pull_request", "push"} and triggers["push"]["branches"] == ["main"]
    assert ci["permissions"] == {"contents": "read"}
    jobs = ci["jobs"]
    assert jobs["validate"]["needs"] == "test" and jobs["deploy-prod"]["needs"] == "test"
    assert "refs/heads/main" in jobs["deploy-prod"]["if"] and jobs["deploy-prod"]["environment"] == "prod"
    for name in ("validate", "deploy-prod"):
        assert jobs[name]["env"]["DATABRICKS_CLIENT_SECRET"].startswith("${{ secrets.")
        assert all("timeout-minutes" in j for j in jobs.values())
    commands = [s.get("run", "") for s in jobs["deploy-prod"]["steps"]]
    assert commands.index("databricks bundle validate -t prod") < commands.index("databricks bundle deploy -t prod")
    assert not re.search(SECRET, (HERE / "ci-databricks.yml").read_text(encoding="utf-8"))

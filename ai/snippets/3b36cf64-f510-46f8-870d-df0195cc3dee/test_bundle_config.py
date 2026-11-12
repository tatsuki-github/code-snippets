"""databricks.yml の静的な検査（公式の databricks-bundles があれば、その型でも検査する）。"""
import pathlib
import re

import pytest

yaml = pytest.importorskip("yaml")
HERE = pathlib.Path(__file__).parent

SECRET = r"dapi[0-9a-f]{32}|-----BEGIN [A-Z ]*PRIVATE KEY|client_secret\s*[:=]\s*['\"]?[A-Za-z0-9]{20,}"

@pytest.fixture(scope="module")
def bundle():
    return yaml.safe_load((HERE / "databricks.yml").read_text(encoding="utf-8"))


def test_bundle_structure_and_references(bundle):
    assert set(bundle) == {"bundle", "variables", "resources", "targets"}
    text = (HERE / "databricks.yml").read_text(encoding="utf-8")
    # ${var.x} で参照している変数は、すべて定義されている
    assert {m for m in re.findall(r"\$\{var\.(\w+)\}", text)} <= set(bundle["variables"])
    # ${resources.<種類>.<名前>...} の参照先がある
    for kind, name in re.findall(r"\$\{resources\.(\w+)\.(\w+)\.", text):
        assert name in bundle["resources"][kind], f"{kind}.{name}"
    # 既定値のない変数は、すべての target で値が与えられる
    required = [k for k, v in bundle["variables"].items() if "default" not in v]
    for target, spec in bundle["targets"].items():
        for name in required:
            assert name in spec.get("variables", {}), f"{target}: {name}"
    assert [t for t, s in bundle["targets"].items() if s.get("default")] == ["dev"]
    assert bundle["targets"]["dev"]["mode"] == "development" and bundle["targets"]["prod"]["mode"] == "production"
    assert "service_principal_name" in bundle["targets"]["prod"]["run_as"]  # 本番は個人のアカウントで動かさない


def test_job_graph_is_consistent(bundle):
    job = bundle["resources"]["jobs"]["daily_sales"]
    keys = [t["task_key"] for t in job["tasks"]]
    assert len(set(keys)) == len(keys)
    environments = {e["environment_key"] for e in job["environments"]}
    for i, task in enumerate(job["tasks"]):
        for dep in task.get("depends_on", []):
            assert dep["task_key"] in keys[:i], f"{task['task_key']} は、先に定義されたタスクだけに依存する（循環を作らない）"
        if "environment_key" in task:
            assert task["environment_key"] in environments
        assert sum(k.endswith("_task") for k in task) == 1, f"{task['task_key']}: タスクの種類は 1 つ"
    assert job["max_concurrent_runs"] == 1
    assert job["schedule"]["pause_status"] == "PAUSED" and bundle["targets"]["prod"]["resources"]["jobs"]["daily_sales"]["schedule"]["pause_status"] == "UNPAUSED"
    fields = job["schedule"]["quartz_cron_expression"].split()
    assert len(fields) == 6 and (fields[3] == "?") != (fields[5] == "?")  # Quartz: 秒 分 時 日 月 曜日。日と曜日の片方だけが ?
    names = {p["name"] for p in job["parameters"]}
    assert set(re.findall(r"\{\{job\.parameters\.(\w+)\}\}", str(job))) <= names


def test_resources_match_the_official_bundle_types(bundle):
    """公式の databricks-bundles の型で検査する（未知のフィールド・型の誤りを検出する）。"""
    jobs = pytest.importorskip("databricks.bundles.jobs")
    pipelines = pytest.importorskip("databricks.bundles.pipelines")
    schemas = pytest.importorskip("databricks.bundles.schemas")
    resources = bundle["resources"]
    for job in resources["jobs"].values():
        parsed = jobs.Job.from_dict(job)
        assert len(parsed.tasks) == len(job["tasks"])
    for pipeline in resources["pipelines"].values():
        assert pipelines.Pipeline.from_dict(pipeline).serverless is True
    for schema in resources["schemas"].values():
        schemas.Schema.from_dict(schema)
    # 本番で上書きする部分も、ジョブの型として正しい
    jobs.Job.from_dict(bundle["targets"]["prod"]["resources"]["jobs"]["daily_sales"])
    with pytest.raises(ValueError):
        jobs.Job.from_dict({**resources["jobs"]["daily_sales"], "scheduel": {}})  # 検査が効いていることの確認


def test_no_secrets_or_personal_hosts(bundle):
    text = (HERE / "databricks.yml").read_text(encoding="utf-8")
    assert not re.search(SECRET, text)
    hosts = [s["workspace"]["host"] for s in bundle["targets"].values()]
    assert all(re.match(r"^https://adb-[01]{16}\.\d\.azuredatabricks\.net$", h) for h in hosts)  # 置き換え用の値だけ

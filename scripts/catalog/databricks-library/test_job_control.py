import datetime
import threading

import pytest

from job_control import JobControlError, LeaseHeld, acquire_lease, is_retryable_conflict, lease, ledger_status, plan_backfill, release_lease, retry_on_conflict, run_backfill, unit_id

D = datetime.date
T = datetime.datetime


class ConcurrentAppendException(Exception):
    pass


def test_retry_only_on_delta_conflicts_with_backoff():
    calls, sleeps, notes = [], [], []

    def flaky():
        calls.append(1)
        if len(calls) < 3:
            raise ConcurrentAppendException("Files were added by a concurrent update")
        return "ok"

    assert retry_on_conflict(flaky, sleep=sleeps.append, rand=lambda: 1.0, on_retry=lambda n, e, d: notes.append((n, type(e).__name__, d))) == "ok"
    assert sleeps == [1.0, 2.0] and notes == [(1, "ConcurrentAppendException", 1.0), (2, "ConcurrentAppendException", 2.0)]
    assert retry_on_conflict(lambda: 1, attempts=1) == 1
    # 待ち時間には上限とばらつきがある
    sleeps.clear()
    with pytest.raises(ConcurrentAppendException):
        retry_on_conflict(lambda: (_ for _ in ()).throw(ConcurrentAppendException()), attempts=6, base_delay=4, max_delay=10, sleep=sleeps.append, rand=lambda: 0.0)
    assert sleeps == [2.0, 4.0, 5.0, 5.0, 5.0]
    # 競合以外は再試行しない
    calls.clear()
    with pytest.raises(ValueError):
        retry_on_conflict(lambda: calls.append(1) or (_ for _ in ()).throw(ValueError("bad input")), sleep=sleeps.append)
    assert len(calls) == 1
    for kwargs in [dict(attempts=0), dict(base_delay=-1), dict(base_delay=5, max_delay=1)]:
        with pytest.raises(JobControlError):
            retry_on_conflict(lambda: 1, **kwargs)


def test_conflict_detection_by_class_message_and_cause():
    assert is_retryable_conflict(ConcurrentAppendException())
    assert is_retryable_conflict(Exception("[DELTA_CONCURRENT_APPEND] Transaction conflict detected"))
    assert is_retryable_conflict(Exception("io.delta.exceptions.ConcurrentDeleteReadException: ..."))
    wrapped = RuntimeError("stage failed")
    wrapped.__cause__ = Exception("DELTA_CONCURRENT_DELETE_DELETE")
    assert is_retryable_conflict(wrapped)
    for other in [ValueError("x"), Exception("[DELTA_PROTOCOL_CHANGED]"), Exception("TABLE_OR_VIEW_NOT_FOUND"), KeyError("ConcurrentModification")]:
        assert not is_retryable_conflict(other)


def test_plan_backfill_splits_ranges():
    assert plan_backfill("2026-04-01", "2026-04-03") == [(D(2026, 4, 1), D(2026, 4, 1)), (D(2026, 4, 2), D(2026, 4, 2)), (D(2026, 4, 3), D(2026, 4, 3))]
    weekly = plan_backfill(D(2026, 2, 20), D(2026, 3, 5), chunk_days=7)
    assert weekly == [(D(2026, 2, 20), D(2026, 2, 26)), (D(2026, 2, 27), D(2026, 3, 5))]  # 月をまたぐ
    partial = plan_backfill("2024-02-27", "2024-03-02", chunk_days=3, newest_first=True)
    assert [unit_id(u) for u in partial] == ["2024-03-01..2024-03-02", "2024-02-27..2024-02-29"]  # うるう年、最後は端数
    assert plan_backfill("2026-04-01", "2026-04-01") == [(D(2026, 4, 1), D(2026, 4, 1))]
    for args in [("2026-04-02", "2026-04-01"), ("2026/04/01", "2026-04-02"), ("2026-02-30", "2026-03-01")]:
        with pytest.raises(JobControlError):
            plan_backfill(*args)
    for chunk in [0, -1, 1.5]:
        with pytest.raises(JobControlError):
            plan_backfill("2026-04-01", "2026-04-02", chunk_days=chunk)


def test_backfill_records_progress_and_resumes(spark, schema):
    pytest.importorskip("delta")
    ledger = f"{schema}.ledger"
    units = plan_backfill("2026-04-01", "2026-04-05")
    done, broken = [], {"2026-04-03"}

    def process(start, end):
        if start.isoformat() in broken:
            raise RuntimeError("source not ready")
        done.append(start.isoformat())

    plan = run_backfill(spark, ledger, "daily", units, process, dry_run=True)
    assert plan["remaining"] == ["2026-04-01", "2026-04-02", "2026-04-03", "2026-04-04", "2026-04-05"] and done == []
    first = run_backfill(spark, ledger, "daily", units, process)
    assert first == {"succeeded": ["2026-04-01", "2026-04-02"], "failed": ["2026-04-03"], "skipped": [], "remaining": ["2026-04-04", "2026-04-05"], "errors": {"2026-04-03": "RuntimeError: source not ready"}}
    status = ledger_status(spark, ledger, "daily")
    assert {k: (v["status"], v["attempts"]) for k, v in status.items()} == {"2026-04-01": ("succeeded", 1), "2026-04-02": ("succeeded", 1), "2026-04-03": ("failed", 1)}
    assert status["2026-04-03"]["error"] == "RuntimeError: source not ready" and status["2026-04-01"]["finished_at"] is not None
    # 原因を直して再実行 → 終わった区間は飛ばし、失敗した区間から続ける
    broken.clear()
    second = run_backfill(spark, ledger, "daily", units, process)
    assert second["skipped"] == ["2026-04-01", "2026-04-02"] and second["succeeded"] == ["2026-04-03", "2026-04-04", "2026-04-05"] and second["failed"] == []
    assert done == ["2026-04-01", "2026-04-02", "2026-04-03", "2026-04-04", "2026-04-05"]
    assert ledger_status(spark, ledger, "daily")["2026-04-03"] == {**ledger_status(spark, ledger, "daily")["2026-04-03"], "status": "succeeded", "attempts": 2, "error": None}
    assert run_backfill(spark, ledger, "daily", units, process)["skipped"] == [unit_id(u) for u in units]
    assert len(run_backfill(spark, ledger, "daily", units[:1], process, rerun_succeeded=True)["succeeded"]) == 1
    assert run_backfill(spark, ledger, "other_job", units[:1], process)["succeeded"] == ["2026-04-01"]  # ジョブごとに別の台帳


def test_backfill_failure_budget_and_stale_running_units(spark, schema):
    pytest.importorskip("delta")
    ledger = f"{schema}.ledger"
    units = plan_backfill("2026-04-01", "2026-04-04")
    always_fail = lambda s, e: (_ for _ in ()).throw(RuntimeError("x"))  # noqa: E731
    r = run_backfill(spark, ledger, "j", units, always_fail, max_failures=2)
    assert r["failed"] == ["2026-04-01", "2026-04-02"] and r["remaining"] == ["2026-04-03", "2026-04-04"]
    # 落ちた実行が 'running' のまま残した区間
    clock = {"now": T(2026, 4, 10, 0, 0)}
    crashed = []

    def crash(start, end):
        crashed.append(start)
        raise KeyboardInterrupt  # 記録する前にプロセスが止まった場合を再現する

    with pytest.raises(KeyboardInterrupt):
        run_backfill(spark, ledger, "k", units[:1], crash, now=lambda: clock["now"])
    assert ledger_status(spark, ledger, "k")["2026-04-01"]["status"] == "running"
    ok = lambda s, e: None  # noqa: E731
    clock["now"] = T(2026, 4, 10, 1, 0)  # 1 時間後: まだ処理中かもしれないので飛ばす
    assert run_backfill(spark, ledger, "k", units[:1], ok, now=lambda: clock["now"])["skipped"] == ["2026-04-01"]
    clock["now"] = T(2026, 4, 10, 7, 0)  # 7 時間後: 落ちたとみなして処理する
    assert run_backfill(spark, ledger, "k", units[:1], ok, now=lambda: clock["now"])["succeeded"] == ["2026-04-01"]
    assert ledger_status(spark, ledger, "k")["2026-04-01"]["attempts"] == 2
    with pytest.raises(JobControlError):
        run_backfill(spark, ledger, "bad name!", units, ok)
    with pytest.raises(JobControlError, match="重複"):
        run_backfill(spark, ledger, "j2", [units[0], units[0]], ok)
    with pytest.raises(JobControlError):
        run_backfill(spark, ledger, "j2", units, ok, max_failures=0)


def test_lease_is_exclusive_renewable_and_expires(spark, schema):
    pytest.importorskip("delta")
    locks = f"{schema}.locks"
    t0 = T(2026, 4, 1, 0, 0)
    assert acquire_lease(spark, locks, "job:a", "run-1", ttl_seconds=600, now=t0) is True
    assert acquire_lease(spark, locks, "job:a", "run-2", ttl_seconds=600, now=t0 + datetime.timedelta(seconds=599)) is False
    assert acquire_lease(spark, locks, "job:b", "run-2", ttl_seconds=600, now=t0) is True  # 別の名前は別の排他
    assert acquire_lease(spark, locks, "job:a", "run-1", ttl_seconds=600, now=t0 + datetime.timedelta(seconds=300)) is True  # 更新
    assert acquire_lease(spark, locks, "job:a", "run-2", ttl_seconds=600, now=t0 + datetime.timedelta(seconds=700)) is False  # 延びている
    assert acquire_lease(spark, locks, "job:a", "run-2", ttl_seconds=600, now=t0 + datetime.timedelta(seconds=900)) is True  # 期限切れを引き継ぐ
    release_lease(spark, locks, "job:a", "run-1")  # もう持っていない owner が返しても、何も起きない
    assert acquire_lease(spark, locks, "job:a", "run-3", now=t0 + datetime.timedelta(seconds=901)) is False
    release_lease(spark, locks, "job:a", "run-2")
    assert acquire_lease(spark, locks, "job:a", "run-3", now=t0 + datetime.timedelta(seconds=902)) is True
    for kwargs in [dict(name="a b", owner="x"), dict(name="a", owner=""), dict(name="a", owner="x", ttl_seconds=0)]:
        with pytest.raises(JobControlError):
            acquire_lease(spark, locks, **kwargs)


def test_lease_context_manager_and_concurrent_acquire(spark, schema):
    pytest.importorskip("delta")
    locks = f"{schema}.locks"
    with lease(spark, locks, "job:x") as me:
        with pytest.raises(LeaseHeld):
            with lease(spark, locks, "job:x"):
                pass
        assert spark.table(locks).filter("name = 'job:x'").collect()[0]["owner"] == me
    with pytest.raises(RuntimeError):
        with lease(spark, locks, "job:x"):
            raise RuntimeError("fail inside")
    with lease(spark, locks, "job:x"):  # 失敗しても返されている
        pass
    # 同時に取りに行っても、取れるのは 1 つだけ
    results, barrier = {}, threading.Barrier(4)

    def worker(i):
        barrier.wait()
        try:
            results[i] = acquire_lease(spark, locks, "job:race", f"run-{i}", ttl_seconds=600)
        except Exception as error:  # noqa: BLE001
            results[i] = error

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(4)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(str(v) for v in results.values()) == ["False", "False", "False", "True"], results
    assert spark.table(locks).filter("name = 'job:race'").count() == 1

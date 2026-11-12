"""ジョブの制御（PySpark + Delta Lake）: 書き込みの競合の再試行、表を使った排他（リース）、実行台帳つきのバックフィル。

- retry_on_conflict: 同じ表への同時書き込みで起きる Delta の競合エラーだけを、間隔を空けて再試行する
- lease: 「この処理は同時に 1 つだけ」を、Delta の表で保証する（期限つき。落ちたジョブの排他は期限で外れる）
- plan_backfill / run_backfill: 期間を区切って順に処理し、どこまで終わったかを台帳に残す。
  途中で止まっても、終わった区間を飛ばして再開できる
Databricks のジョブの設定（max_concurrent_runs = 1）は、同じジョブの重複は防ぐが、別のジョブや手動の実行とは排他にならない。
Databricks（DBR 13 以上）と、ローカルの PySpark 3.5 以上 + delta-spark で動く。
"""
from __future__ import annotations

import datetime
import random
import re
import time
import uuid
from contextlib import contextmanager
from typing import Any, Callable, Iterator, Sequence, TypeVar

from delta.tables import DeltaTable
from pyspark.sql import SparkSession
from pyspark.sql import functions as F

T = TypeVar("T")
_NAME = re.compile(r"^[A-Za-z0-9_.:-]{1,200}$")
# 再試行すれば通る見込みのある競合（同時に別の書き込みが先に確定した）
RETRYABLE = (
    "ConcurrentAppendException", "ConcurrentDeleteReadException", "ConcurrentDeleteDeleteException", "ConcurrentWriteException", "MetadataChangedException",
    "DELTA_CONCURRENT_APPEND", "DELTA_CONCURRENT_DELETE_READ", "DELTA_CONCURRENT_DELETE_DELETE", "DELTA_CONCURRENT_WRITE", "DELTA_METADATA_CHANGED",
)


class JobControlError(ValueError):
    """設定の誤り。"""


class LeaseHeld(Exception):
    """他の実行がリースを持っている。"""


def is_retryable_conflict(error: BaseException) -> bool:
    """Delta の同時書き込みの競合かどうか（例外のクラス名と、メッセージ中のエラー名で判定する）。"""
    seen: set[int] = set()
    current: BaseException | None = error
    while current is not None and id(current) not in seen:
        seen.add(id(current))
        text = f"{type(current).__name__} {current}"
        if any(name in text for name in RETRYABLE):
            return True
        current = current.__cause__ or current.__context__
    return False


def retry_on_conflict(
    fn: Callable[[], T],
    *,
    attempts: int = 5,
    base_delay: float = 1.0,
    max_delay: float = 30.0,
    sleep: Callable[[float], None] = time.sleep,
    rand: Callable[[], float] = random.random,
    on_retry: Callable[[int, BaseException, float], None] | None = None,
) -> T:
    """fn を実行し、Delta の競合エラーのときだけ再試行する（待ち時間は倍々に延ばし、ばらつきを付ける）。

    fn は「読んでから書く」までを含めること（再試行では、最新の状態を読み直す必要がある）。
    追記のように再実行で重複する処理は、冪等にしてから包む（MERGE・replaceWhere・txnAppId）。
    競合以外の例外と、attempts 回目の失敗は、そのまま投げる。
    """
    if attempts < 1 or base_delay < 0 or max_delay < base_delay:
        raise JobControlError("attempts は 1 以上、0 <= base_delay <= max_delay にしてください")
    for attempt in range(1, attempts + 1):
        try:
            return fn()
        except Exception as error:  # noqa: BLE001
            if attempt == attempts or not is_retryable_conflict(error):
                raise
            delay = min(max_delay, base_delay * 2 ** (attempt - 1)) * (0.5 + rand() / 2)
            if on_retry:
                on_retry(attempt, error, delay)
            sleep(delay)
    raise AssertionError("unreachable")


# ---- リース（排他）

def _now(now: datetime.datetime | None) -> datetime.datetime:
    return now if now is not None else datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)


def _ensure(spark: SparkSession, table: str, ddl: str) -> None:
    spark.sql(f"CREATE TABLE IF NOT EXISTS {table} ({ddl}) USING delta")


def acquire_lease(spark: SparkSession, lock_table: str, name: str, owner: str, *, ttl_seconds: int = 3600, now: datetime.datetime | None = None) -> bool:
    """リースを取る。取れたら True。他の実行が期限内のリースを持っていれば False。

    同じ owner がもう一度呼ぶと、期限を延ばす（更新）。期限が切れたリースは、誰でも取れる。
    ttl_seconds は、処理にかかる時間より十分長くする（処理中に切れると、他の実行が始まってしまう）。
    """
    for value, what in ((name, "name"), (owner, "owner")):
        if not _NAME.match(value):
            raise JobControlError(f"{what} が不正です: {value!r}")
    if ttl_seconds < 1:
        raise JobControlError("ttl_seconds は 1 以上にしてください")
    at = _now(now)
    _ensure(spark, lock_table, "name STRING, owner STRING, acquired_at TIMESTAMP, expires_at TIMESTAMP")
    row = spark.createDataFrame([(name, owner, at, at + datetime.timedelta(seconds=ttl_seconds))], "name string, owner string, acquired_at timestamp, expires_at timestamp")
    try:
        (
            DeltaTable.forName(spark, lock_table).alias("t")
            .merge(row.alias("s"), "t.name = s.name")
            .whenMatchedUpdate(condition="t.owner = s.owner OR t.expires_at <= s.acquired_at", set={"owner": "s.owner", "acquired_at": "s.acquired_at", "expires_at": "s.expires_at"})
            .whenNotMatchedInsertAll()
            .execute()
        )
    except Exception as error:  # noqa: BLE001
        if not is_retryable_conflict(error):
            raise
        # 同時に取りに来た別の実行が先に確定した。下で、誰が持っているかを読んで判定する
    holder = spark.table(lock_table).filter(F.col("name") == name).select("owner", "expires_at").collect()
    return len(holder) == 1 and holder[0]["owner"] == owner and holder[0]["expires_at"] > at


def release_lease(spark: SparkSession, lock_table: str, name: str, owner: str) -> None:
    """自分が持っているリースを返す（他の owner のリースには触れない）。"""
    if not spark.catalog.tableExists(lock_table):
        return
    retry_on_conflict(lambda: DeltaTable.forName(spark, lock_table).delete((F.col("name") == name) & (F.col("owner") == owner)), base_delay=0.2)


@contextmanager
def lease(spark: SparkSession, lock_table: str, name: str, *, owner: str | None = None, ttl_seconds: int = 3600) -> Iterator[str]:
    """with の間、リースを持つ。取れなければ LeaseHeld。終わったら（失敗しても）返す。"""
    me = owner or f"run-{uuid.uuid4().hex[:12]}"
    if not acquire_lease(spark, lock_table, name, me, ttl_seconds=ttl_seconds):
        raise LeaseHeld(f"{name} は他の実行が処理中です")
    try:
        yield me
    finally:
        release_lease(spark, lock_table, name, me)


# ---- バックフィル

def plan_backfill(start: "datetime.date | str", end: "datetime.date | str", *, chunk_days: int = 1, newest_first: bool = False) -> list[tuple[datetime.date, datetime.date]]:
    """start から end（両端を含む）を、chunk_days 日ごとの区間に分ける。戻り値は (開始日, 終了日) の一覧。

    newest_first=True: 新しい日付から処理する（直近のデータを先に使えるようにする）。
    """
    as_date = lambda v: v if isinstance(v, datetime.date) and not isinstance(v, datetime.datetime) else datetime.date.fromisoformat(str(v))  # noqa: E731
    try:
        s, e = as_date(start), as_date(end)
    except ValueError as error:
        raise JobControlError(f"日付は YYYY-MM-DD で指定してください: {error}") from error
    if s > e:
        raise JobControlError(f"開始日（{s}）が終了日（{e}）より後です")
    if not isinstance(chunk_days, int) or chunk_days < 1:
        raise JobControlError("chunk_days は 1 以上の整数にしてください")
    units = []
    cursor = s
    while cursor <= e:
        last = min(e, cursor + datetime.timedelta(days=chunk_days - 1))
        units.append((cursor, last))
        cursor = last + datetime.timedelta(days=1)
    return units[::-1] if newest_first else units


def unit_id(unit: tuple[datetime.date, datetime.date]) -> str:
    return unit[0].isoformat() if unit[0] == unit[1] else f"{unit[0].isoformat()}..{unit[1].isoformat()}"


LEDGER_DDL = "job STRING, unit STRING, status STRING, attempts INT, started_at TIMESTAMP, finished_at TIMESTAMP, error STRING"


def _mark(spark: SparkSession, ledger: str, job: str, unit: str, status: str, at: datetime.datetime, error: str | None = None) -> None:
    row = spark.createDataFrame([(job, unit, status, at, error)], "job string, unit string, status string, at timestamp, error string")
    started = status == "running"

    def write() -> None:
        (
            DeltaTable.forName(spark, ledger).alias("t")
            .merge(row.alias("s"), "t.job = s.job AND t.unit = s.unit")
            .whenMatchedUpdate(set={"status": "s.status", "attempts": "t.attempts + 1" if started else "t.attempts", "started_at": "s.at" if started else "t.started_at", "finished_at": "CAST(NULL AS TIMESTAMP)" if started else "s.at", "error": "s.error"})
            .whenNotMatchedInsert(values={"job": "s.job", "unit": "s.unit", "status": "s.status", "attempts": "1", "started_at": "s.at", "finished_at": "CAST(NULL AS TIMESTAMP)", "error": "s.error"})
            .execute()
        )

    retry_on_conflict(write, base_delay=0.2)


def ledger_status(spark: SparkSession, ledger: str, job: str) -> dict[str, dict[str, Any]]:
    """台帳の内容を {区間: {'status', 'attempts', 'started_at', 'finished_at', 'error'}} で返す。"""
    if not spark.catalog.tableExists(ledger):
        return {}
    return {r["unit"]: {"status": r["status"], "attempts": r["attempts"], "started_at": r["started_at"], "finished_at": r["finished_at"], "error": r["error"]} for r in spark.table(ledger).filter(F.col("job") == job).collect()}


def run_backfill(
    spark: SparkSession,
    ledger: str,
    job: str,
    units: Sequence[tuple[datetime.date, datetime.date]],
    process: Callable[[datetime.date, datetime.date], Any],
    *,
    max_failures: int = 1,
    rerun_succeeded: bool = False,
    stale_after_seconds: int = 6 * 3600,
    dry_run: bool = False,
    now: Callable[[], datetime.datetime] | None = None,
) -> dict[str, Any]:
    """区間を順に処理し、結果を台帳に残す。

    - 台帳で成功になっている区間は飛ばす（rerun_succeeded=True で作り直す）
    - 'running' のままの区間は、stale_after_seconds を過ぎていれば「落ちた実行の残り」とみなして処理する。
      それより新しければ、他の実行が処理中とみなして飛ばす
    - 失敗が max_failures 件に達したら、残りを処理せずに止める（同じ原因で全区間が失敗し続けるのを避ける）
    process(開始日, 終了日) は、同じ区間で再実行しても結果が変わらないように作る。
    戻り値: {'succeeded', 'failed', 'skipped', 'remaining', 'errors'}（区間の ID の一覧）。dry_run では処理せず、予定だけを返す。
    """
    if not _NAME.match(job):
        raise JobControlError(f"job の名前が不正です: {job!r}")
    if max_failures < 1:
        raise JobControlError("max_failures は 1 以上にしてください")
    clock = now or (lambda: _now(None))
    _ensure(spark, ledger, LEDGER_DDL)
    known = ledger_status(spark, ledger, job)
    result: dict[str, Any] = {"succeeded": [], "failed": [], "skipped": [], "remaining": [], "errors": {}}
    ids = [unit_id(u) for u in units]
    if len(set(ids)) != len(ids):
        raise JobControlError("区間が重複しています")
    for index, unit in enumerate(units):
        uid = ids[index]
        state = known.get(uid)
        if state and state["status"] == "succeeded" and not rerun_succeeded:
            result["skipped"].append(uid)
            continue
        if state and state["status"] == "running" and (clock() - state["started_at"]).total_seconds() < stale_after_seconds:
            result["skipped"].append(uid)  # 他の実行が処理中
            continue
        if dry_run:
            result["remaining"].append(uid)
            continue
        if len(result["failed"]) >= max_failures:
            result["remaining"] += ids[index:]
            break
        _mark(spark, ledger, job, uid, "running", clock())
        try:
            process(unit[0], unit[1])
        except Exception as error:  # noqa: BLE001 - 区間ごとの失敗を記録して、続けるか止めるかを決める
            message = f"{type(error).__name__}: {error}"[:2000]
            _mark(spark, ledger, job, uid, "failed", clock(), message)
            result["failed"].append(uid)
            result["errors"][uid] = message
        else:
            _mark(spark, ledger, job, uid, "succeeded", clock())
            result["succeeded"].append(uid)
    return result

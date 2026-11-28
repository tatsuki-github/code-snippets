"""使用例: ECS タスクなど常駐プロセスでの送信と受信ループ。

IAM ロールに sqs:SendMessage / ReceiveMessage / DeleteMessage / ChangeMessageVisibility を付ける。
"""
import json
import os
import signal
import threading

from aws_sqs_queue import OutgoingMessage, create_sqs_client, run_consumer, send_messages

sqs = create_sqs_client()
queue_url = os.environ.get("QUEUE_URL", "https://sqs.ap-northeast-1.amazonaws.com/123456789012/jobs.fifo")

result = send_messages(sqs, queue_url, [
    OutgoingMessage(json.dumps({"type": "invoice.created", "id": "inv-1"}), group_id="tenant-1", deduplication_id="invoice.created:inv-1"),
    OutgoingMessage(json.dumps({"type": "invoice.paid", "id": "inv-1"}), group_id="tenant-1", deduplication_id="invoice.paid:inv-1"),
])
print(f"送信 {result.sent} 件、失敗 {len(result.failed)} 件")

# SIGTERM（ECS の停止・デプロイ）で受信をやめ、処理中の分を終えてから抜ける（最大 20 秒のロングポーリング分は待つ）
stop = threading.Event()
signal.signal(signal.SIGTERM, lambda *_: stop.set())


def handle(message):
    job = json.loads(message["Body"])
    print("処理", job["type"], job["id"], "受信回数", message.get("Attributes", {}).get("ApproximateReceiveCount"))
    # ここで業務処理（冪等に）。例外を投げると削除されず、可視性タイムアウト後に再配信される


run_consumer(sqs, queue_url, handle, stop, visibility_timeout=60)

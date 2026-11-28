"""Service Bus キューへバッチ送信し、PEEK_LOCK で処理する例（マネージド ID / az login、接続文字列なし）。

前提: 送信側に「Azure Service Bus データ送信者」、受信側に「Azure Service Bus データ受信者」を割り当てる。
環境変数: SERVICEBUS_NAMESPACE（my-ns または my-ns.servicebus.windows.net）、SERVICEBUS_QUEUE。
"""
import os

from azure.identity import DefaultAzureCredential

from azure_service_bus import (
    OutgoingMessage,
    PermanentMessageError,
    body_json,
    create_service_bus_client,
    drain_queue,
    send_to_queue,
)

queue = os.environ["SERVICEBUS_QUEUE"]
credential = DefaultAzureCredential()

with create_service_bus_client(os.environ["SERVICEBUS_NAMESPACE"], credential) as client:
    orders = [{"orderId": f"o-{i}", "amount": i * 100} for i in range(500)]
    # message_id に業務キーを入れておくと、キューの重複検出で二重送信を捨てられる
    sent = send_to_queue(client, queue, (OutgoingMessage(o, message_id=o["orderId"], subject="order.created") for o in orders))
    print("sent", sent)

    def handle(message):
        order = body_json(message)  # 壊れた JSON は PermanentMessageError → デッドレター
        if "amount" not in order:
            raise PermanentMessageError("amount がありません")
        # ここで DB 更新など。再配信されても大丈夫なように冪等にする（orderId で upsert など）。

    stats = drain_queue(client, queue, handle, max_wait_time=5)
    print(stats)

credential.close()

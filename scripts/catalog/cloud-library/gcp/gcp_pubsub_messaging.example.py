"""gcp_pubsub_messaging の使用例（ADC）。"""
import os
import signal
import threading

from google.cloud import pubsub_v1

from gcp_pubsub_messaging import JsonPublisher, PoisonMessageError, decode_json, make_publisher, run_until_stopped, subscribe

project = os.environ["GOOGLE_CLOUD_PROJECT"]

# --- 公開 ---
publisher_client = make_publisher(enable_message_ordering=True, max_latency=0.05, api_endpoint="asia-northeast1-pubsub.googleapis.com:443")
publisher = JsonPublisher(publisher_client, publisher_client.topic_path(project, os.environ.get("PUBSUB_TOPIC", "orders")))
message_id = publisher.publish({"orderId": "o-1001", "status": "paid"}, ordering_key="customer-c-1", attributes={"eventType": "order.paid"})
print("公開しました", message_id)
publisher.close()

# --- 受信（Cloud Run のワーカーなど常駐プロセス） ---
def handle(message) -> None:
    event = decode_json(message)
    if not isinstance(event, dict) or "orderId" not in event:
        raise PoisonMessageError(f"メッセージ {message.message_id} に orderId がありません")
    print("処理", event["orderId"], message.delivery_attempt)


stop = threading.Event()
signal.signal(signal.SIGTERM, lambda *_: stop.set())  # Cloud Run は SIGTERM から 10 秒で強制終了する

with pubsub_v1.SubscriberClient() as subscriber:
    path = subscriber.subscription_path(project, os.environ.get("PUBSUB_SUBSCRIPTION", "orders-worker"))
    future = subscribe(subscriber, path, handle, max_messages=20)
    run_until_stopped(future, stop)

"""main.py の例（Cloud Run functions。エントリーポイント名 = 関数名）。

デプロイ例:
  gcloud functions deploy create_user --gen2 --runtime=python312 --trigger-http --entry-point=create_user \
    --service-account=fn-runtime@PROJECT.iam.gserviceaccount.com --no-allow-unauthenticated
  gcloud functions deploy on_order_published --gen2 --runtime=python312 --trigger-topic=orders --entry-point=on_order_published --retry
  gcloud functions deploy on_upload --gen2 --runtime=python312 --entry-point=on_upload \
    --trigger-event-filters="type=google.cloud.storage.object.v1.finalized" --trigger-event-filters="bucket=my-uploads"
"""
import datetime as dt
import logging
from typing import Any

import flask
import functions_framework
from cloudevents.http import CloudEvent

from gcp_cloud_functions_handlers import (
    EventGuards,
    HttpError,
    PubSubMessage,
    StorageObject,
    decode_json_message,
    handle_json_request,
    handle_pubsub_event,
    storage_entrypoint,
)

logging.basicConfig(level=logging.INFO)


def parse_create_user(body: Any) -> dict[str, str]:
    email = body.get("email") if isinstance(body, dict) else None
    if not isinstance(email, str) or "@" not in email:
        raise HttpError(400, "invalid_argument", "email が不正です")
    return {"email": email}


def create_user_body(u: dict[str, str]) -> dict[str, str]:
    return {"id": "u-" + u["email"].split("@")[0]}


@functions_framework.http
def create_user(request: flask.Request):
    return handle_json_request(request, parse_create_user, create_user_body, success_status=201)


def process_order(message: PubSubMessage) -> None:
    order = decode_json_message(message)
    logging.info("注文を受信 %s (messageId=%s)", order.get("orderId"), message.message_id)


@functions_framework.cloud_event
def on_order_published(cloud_event: CloudEvent) -> None:
    handle_pubsub_event(cloud_event, process_order, EventGuards(max_event_age=dt.timedelta(minutes=30)))


def process_upload(obj: StorageObject) -> None:
    logging.info("アップロードを検知 gs://%s/%s (%d バイト)", obj.bucket, obj.name, obj.size)


# デコレーターを書く代わりに生成してもよい（変数名とエントリーポイント名を揃える）
on_upload = storage_entrypoint("on_upload", process_upload, prefix="incoming/", max_size_bytes=100 * 1024 * 1024)

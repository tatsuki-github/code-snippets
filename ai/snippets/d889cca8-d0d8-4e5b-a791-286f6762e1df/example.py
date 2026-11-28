"""使用例: 1 つのファイルから 4 種類のハンドラーを公開し、それぞれ別の Lambda 関数（handler: app.create_item 等）に割り当てる。"""
from aws_lambda_handlers import HttpError, http_handler, parse_json_body, s3_handler, scheduled_handler, sqs_handler


def validate_new_item(v):
    if not isinstance(v, dict) or not isinstance(v.get("name"), str) or not isinstance(v.get("price"), (int, float)) or v["price"] < 0:
        raise ValueError("name（文字列）と price（0 以上の数）が必要です")
    return {"name": v["name"], "price": v["price"]}


# POST /tenants/{tenantId}/items（HTTP API・ペイロード v2）
@http_handler
def create_item(event, context):
    tenant_id = (event.get("pathParameters") or {}).get("tenantId")
    if not tenant_id:
        raise HttpError(400, "missing_tenant", "tenantId が必要です")
    item = parse_json_body(event, validate_new_item)
    # repo.create({"tenantId": tenant_id, **item}) など
    return 201, {"tenantId": tenant_id, **item}


# s3:ObjectCreated:* の通知（日本語や空白を含むキーもデコード済みで届く）
@s3_handler
def on_upload(obj, context):
    print(f"s3://{obj.bucket}/{obj.key} ({obj.size} バイト) を処理")


# EventBridge Scheduler / ルールの cron(0 15 * * ? *)（日本時間 0 時）
@scheduled_handler
def nightly(info, context):
    day = info.scheduled_at.date().isoformat()  # 冪等キー（同じ予定時刻の再実行で二重に集計しない）
    print("日次集計", day, "残り", info.remaining_ms(), "ms")


# SQS（イベントソースマッピングで FunctionResponseTypes: ["ReportBatchItemFailures"] を設定）
@sqs_handler
def on_job(job, record, context):
    print("ジョブ", job["type"], job["id"], record["messageId"])

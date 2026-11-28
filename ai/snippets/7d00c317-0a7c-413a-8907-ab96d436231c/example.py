"""gcp_cloud_storage の使用例（Cloud Run / ローカルの ADC）。"""
import datetime as dt
import os

from google.cloud import storage

from gcp_cloud_storage import (
    GcsPreconditionError,
    delete_object,
    download_object,
    generate_signed_url,
    iter_objects,
    list_objects,
    signing_identity_from_adc,
    upload_object,
)

client = storage.Client(project=os.environ.get("GOOGLE_CLOUD_PROJECT"))  # ADC
bucket_name = os.environ.get("GCS_BUCKET", "my-app-uploads")
bucket = client.bucket(bucket_name)

try:
    gen = upload_object(bucket, "reports/2026-11.json", '{"ok": true}', content_type="application/json")
    print("作成しました", gen)
except GcsPreconditionError:
    print("既に存在します")

body = download_object(bucket, "reports/2026-11.json")
print(body.decode() if body is not None else "見つかりません")

page = list_objects(client, bucket_name, prefix="reports/", page_size=50)
print([o.name for o in page.items], page.next_page_token)
for obj in iter_objects(client, bucket_name, "reports/"):
    print(obj.name, obj.size)

# Cloud Run では鍵がないので、サービスアカウントのメールとアクセストークンで IAM に署名させる
email, token = signing_identity_from_adc()
url = generate_signed_url(bucket, "uploads/avatar.png", method="PUT", content_type="image/png", expires_in=dt.timedelta(minutes=15), service_account_email=email, access_token=token)
print("PUT 先", url.split("?")[0])  # 署名部分はログに出さない

delete_object(bucket, "reports/2026-11.json")

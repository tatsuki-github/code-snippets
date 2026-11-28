"""使用例: Lambda / ECS などの IAM ロールで動かす（キーは書かない）。

必要な権限: s3:PutObject / GetObject / ListBucket / DeleteObject。
"""
import json
import os

from aws_s3_storage import S3ObjectExistsError, S3Storage, create_s3_client

storage = S3Storage(create_s3_client(), os.environ.get("BUCKET_NAME", "my-app-bucket"))

# 作成のみ（同じキーがあればスキップ）
try:
    storage.put("reports/2026-11.json", json.dumps({"total": 42}), content_type="application/json", overwrite=False)
except S3ObjectExistsError:
    print("既に作成済みなのでスキップ")

report = storage.get("reports/2026-11.json")
print(json.loads(report.body) if report else "無し")

for obj in storage.list("reports/"):
    print(obj.key, obj.size)

# ブラウザへ渡す URL（15 分）。PUT は同じ Content-Type で送ってもらう。
print(storage.presign_get("reports/2026-11.json", 900, download_name="11月レポート.json"))
print(storage.presign_put("uploads/avatar.png", "image/png", 300))

storage.delete("reports/2026-11.json")

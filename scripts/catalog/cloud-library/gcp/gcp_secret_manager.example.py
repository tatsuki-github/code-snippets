"""gcp_secret_manager の使用例（ADC。実行サービスアカウントに roles/secretmanager.secretAccessor を付与）。"""
import os

import google.auth
from google.cloud import secretmanager

from gcp_secret_manager import SecretCache, SecretNotFoundError

client = secretmanager.SecretManagerServiceClient()
project_id = os.environ.get("GOOGLE_CLOUD_PROJECT") or google.auth.default()[1]
secrets = SecretCache(client, project_id, ttl_seconds=300)

api_key = secrets.get_str("stripe-api-key")  # 5 分キャッシュ。ローテーション後は最大 5 分で新しい版へ
print("API キーの長さ", len(api_key))  # 値そのものはログに出さない

data, version_name = secrets.get_with_version("db-config", "3")  # 版を固定（ロールバック用など）
print("使った版", version_name)
db_config = secrets.get_json("db-config", "3")
print("接続先", db_config["host"])

try:
    secrets.get_str("does-not-exist")
except SecretNotFoundError as e:
    print(e)

secrets.invalidate("stripe-api-key")  # 外部 API が 401 を返したら取り直す

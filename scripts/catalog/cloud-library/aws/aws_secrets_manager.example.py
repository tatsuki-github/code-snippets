"""使用例: Lambda で RDS の資格情報（Secrets Manager の JSON）を読む。

IAM ロールに secretsmanager:GetSecretValue（カスタマー管理の KMS キーなら kms:Decrypt も）を付ける。
"""
import os

from aws_secrets_manager import SecretCache, create_secrets_manager_client

# モジュールの読み込み時に作り、ウォームスタートで使い回す（スレッド間で共有してよい）
secrets = SecretCache(create_secrets_manager_client(), ttl_seconds=300, stale_if_error=True)
SECRET_ID = os.environ.get("DB_SECRET_ARN", "prod/app/db")


def connect_db():
    db = secrets.get_json(SECRET_ID)
    try:
        print(f"DB に接続: {db['username']}@{db['host']}:{db['port']}/{db['dbname']}")  # password はログに出さない
        # psycopg.connect(user=db["username"], password=db["password"], ...)
    except Exception:
        # 認証エラーならローテーション直後の可能性があるので、次の呼び出しで取り直す
        secrets.invalidate(SECRET_ID)
        raise


def handler(event, context):
    connect_db()
    api_key = secrets.get_field("prod/app/external-api", "apiKey")
    return {"ok": bool(api_key)}

"""Key Vault のシークレットをキャッシュつきで読む例（マネージド ID / az login）。

前提: RBAC モードのキー コンテナーで、実行する ID に「Key Vault シークレット ユーザー」を割り当てる。
環境変数: KEY_VAULT_NAME。Functions / App Service なら Key Vault 参照（@Microsoft.KeyVault(...)）で
アプリ設定に入れる方法もある。コードで読むのは、ローテーションに再起動なしで追従したいとき。
"""
import os

from azure.identity import DefaultAzureCredential

from azure_keyvault_secrets import CachedSecrets, SecretNotFoundError, create_secret_client

credential = DefaultAzureCredential()
client = create_secret_client(os.environ["KEY_VAULT_NAME"], credential)
secrets = CachedSecrets(client, ttl_seconds=300)  # プロセスで 1 つ（モジュールの変数などに置く）

try:
    api_key = secrets.get("partner-api-key")  # 5 分以内の 2 回目以降は Key Vault を呼ばない
    print("loaded partner-api-key")  # 値や長さはログに出さない
except SecretNotFoundError:
    print("partner-api-key がありません")

feature_flag = secrets.get_optional("feature-x-enabled", default="false")
print("feature-x-enabled:", feature_flag)

# 相手先から 401 が返った（ローテーション済みかもしれない）ときは、キャッシュを捨てて取り直す
secrets.invalidate("partner-api-key")

client.close()
credential.close()

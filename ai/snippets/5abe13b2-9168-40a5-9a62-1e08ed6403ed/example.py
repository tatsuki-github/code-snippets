"""資格情報を 1 つ作って各 SDK クライアントに渡す例（接続文字列・キーは使わない）。

ローカル: `az login` してから実行。Azure 上: マネージド ID を有効にし、必要なロールを割り当てる。
ユーザー割り当て ID なら App 設定に AZURE_CLIENT_ID（クライアント ID）を入れる。
"""
import os

from azure_credential import SCOPES, close_credential, detect_credential_kind, get_access_token, get_credential

print("credential kind:", detect_credential_kind())
credential = get_credential()  # プロセスで 1 つ。全クライアントで共有する

# SDK のクライアントには資格情報をそのまま渡す（トークンはクライアントが自分で取る）。
# from azure.storage.blob import BlobServiceClient
# blobs = BlobServiceClient(f"https://{os.environ['STORAGE_ACCOUNT']}.blob.core.windows.net", credential=credential)

if os.environ.get("RUN_TOKEN_DEMO") == "1":
    # REST を直接呼ぶときだけトークンを取る。トークンの値は表示しない。
    info = get_access_token(credential, SCOPES["arm"])
    print("token acquired, expires_on:", info.expires_on)

close_credential()  # シャットダウン時

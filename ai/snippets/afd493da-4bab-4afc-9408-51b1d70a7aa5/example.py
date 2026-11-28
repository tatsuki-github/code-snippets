"""function_app.py の例: Blueprint を登録する（Python v2 プログラミングモデル）。

構成:
  function_app.py          ← このファイル（エントリポイント。ファイル名は function_app.py のまま）
  azure_function_http.py   ← Blueprint（bp）
  host.json / requirements.txt（azure-functions）

ローカル実行: func start → GET http://localhost:7071/api/health
            POST http://localhost:7071/api/orders?code=<関数キー>（ローカルではキー不要）
"""
import azure.functions as func

from azure_function_http import bp

# 既定の auth_level は FUNCTION。Blueprint 側で関数ごとに指定したものが優先される。
app = func.FunctionApp(http_auth_level=func.AuthLevel.FUNCTION)
app.register_functions(bp)

# 保存先を差し替える例（Cosmos DB のリポジトリなどをラップして渡す）:
# from azure_function_http import set_order_store
# set_order_store(CosmosOrderStore(...))

if __name__ == "__main__":
    # ローカルで登録内容だけ確かめる（Functions ホストなしで動く）
    for f in app.get_functions():
        print(f.get_function_name(), f.get_function_json())

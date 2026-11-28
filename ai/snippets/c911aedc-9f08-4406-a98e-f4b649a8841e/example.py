"""function_app.py の例: 承認待ちと監視のオーケストレーションを登録する。

承認の流れ:
  1) POST /api/approvals?code=<関数キー>  {"requestId": "r-1", "approver": "boss@example.com", "timeoutHours": 72}
     → 202（id が instanceId）。send_approval_request が承認者へリンクを送る。
  2) 承認者がサインインして POST /api/approvals/<instanceId>/decision  {"approved": true}
     → App Service 認証（Easy Auth）を有効にし、未認証の要求はログインへリダイレクト／401 にする設定にしておく。
  3) 72 時間以内に応答がなければ escalate。
監視: POST /api/monitors?code=<関数キー>  {"jobId": "export-123", "pollSeconds": 60, "maxHours": 6}
     → 同じ jobId が監視中なら 409。
"""
import azure.durable_functions as df
import azure.functions as func

from azure_durable_human_interaction import bp

app = df.DFApp(http_auth_level=func.AuthLevel.FUNCTION)
app.register_functions(bp)

if __name__ == "__main__":
    for f in app.get_functions():
        print(f.get_function_name())

# Azure Functions の HTTP API（Python v2 プログラミングモデル・Blueprint：JSON の検証・problem+json のエラー・ルートパラメーター・auth_level・ヘルスチェック）

ID: afd493da-4bab-4afc-9408-51b1d70a7aa5
Revision: 2
Fingerprint: ade98aeb748055f4be111510eca3cc9e583b758c3dacc711d156fe1c258ae9d9

## 用途
func.Blueprint に HTTP 関数を定義し、function_app.py で app.register_functions(bp) する。Content-Type・サイズ・JSON 構文・項目の検証、RFC 9457 の application/problem+json でのエラー（422 は項目ごと）、ルートパラメーターの検証、ANONYMOUS のヘルスチェックと FUNCTION の業務 API、想定外の例外の 500 化を含む。
- Azure の Azure Functions を Python から公式 SDK で使う案件の実装で。
- func.Blueprint に HTTP 関数を定義し、function_app.py で app.register_functions(bp) する。Content-Type・サイズ・JSON 構文・項目の検証、RFC 9457 の application/problem+json でのエラー（422 は項目ごと）、ルートパラメーターの検証、ANONYMOUS のヘルスチェックと FUNCTION の業務 API、想定外の例外の 500 化を含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- uuid: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.functions: >=1.21.0 (runtime) pip install azure-functions。pip install azure-functions。Python v2 プログラミングモデル（Blueprint）。2.4 で検証。
- Python 3.10 以上。pip install azure-functions。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_function_http.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_function_http.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_function_http.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
5. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.py

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- このファイルでは from __future__ import annotations を使わない（ワーカーが型注釈を実体で検査する）。関数キー（FUNCTION）はアクセス制御として弱いので、本番は Easy Auth や API Management の背後に置く。保存先は既定でメモリ上（サンプル）なので set_order_store で差し替える。
- 同梱テスト（func.HttpRequest を作り、デコレーター後の関数をそのまま呼ぶ）で 201 と Location・415・400・413・422 の項目別エラー・404・ルートパラメーターの検証・500 で詳細を出さないこと、FunctionApp に登録した関数の route / authLevel を確認。Functions ホストでの実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_function_http.py）を実行する（pip install azure-functions pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（7 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_function_http.py",
    "commit": null,
    "sha256": "b601c73d23cf5ba563619f034739a0c19064837599e9a257a2577e1ae013fa43",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_function_http.py",
      "path": "scripts/catalog/cloud-library/azure/azure_function_http.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

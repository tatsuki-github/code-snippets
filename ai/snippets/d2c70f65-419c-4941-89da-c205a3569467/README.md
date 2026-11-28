# FastAPI アプリの土台（FastAPI 0.165・create_app ファクトリー：pydantic-settings の設定と SecretStr・lifespan での接続の準備と後片付け・CORS・リクエスト ID・problem+json のエラー・本文サイズの上限・/healthz）

ID: d2c70f65-419c-4941-89da-c205a3569467
Revision: 1
Fingerprint: f1b0c1e000600b14fa823785d9c684973fe0c1b2962192f0cbf8266609afeb21

## 用途
create_app() で FastAPI アプリを組み立てる土台。環境変数と .env から読む Settings（秘密は SecretStr、本番で CORS の * を拒否）、lifespan での共有 httpx クライアントと追加資源の準備・後片付け（AsyncExitStack）、X-Request-ID のミドルウェアとログ用フィルター、HTTPException・検証エラー・想定外の例外をすべて application/problem+json で返すハンドラー、本文サイズの上限（413）、/healthz、ルーターの登録と OpenAPI のタイトル・版をまとめる。
- FastAPIを新しい案件に組み込むときの土台として。
- create_app() で FastAPI アプリを組み立てる土台。環境変数と .env から読む Settings（秘密は SecretStr、本番で CORS の * を拒否）、lifespan での共有 httpx クライアントと追加資源の準備・後片付け（AsyncExitStack）、X-Request-ID のミドルウェアとログ用フィルター、HTTPException・検証エラー・想定外の例外をすべて application/problem+json で返すハンドラー、本文サイズの上限（413）、/healthz、ルーターの登録と OpenAPI のタイトル・版をまとめる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- uuid: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- contextlib: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- contextvars: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- functools: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- http: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- httpx: >=0.28 (runtime) pip install httpx。外部 API 用の共有 AsyncClient。TestClient も httpx を使う。
- fastapi: >=0.165 (runtime) pip install fastapi。Web フレームワーク。0.165 で確認（strict_content_type が既定で有効）。
- fastapi.encoders: >=0.165 (runtime) pip install fastapi。Web フレームワーク。0.165 で確認（strict_content_type が既定で有効）。
- fastapi.exceptions: >=0.165 (runtime) pip install fastapi。Web フレームワーク。0.165 で確認（strict_content_type が既定で有効）。
- fastapi.middleware.cors: >=0.165 (runtime) pip install fastapi。Web フレームワーク。0.165 で確認（strict_content_type が既定で有効）。
- fastapi.responses: >=0.165 (runtime) pip install fastapi。Web フレームワーク。0.165 で確認（strict_content_type が既定で有効）。
- pydantic: >=2.10 (runtime) pip install pydantic。fastapi に同梱（Field・SecretStr・検証）。
- pydantic_settings: >=2.7 (runtime) pip install pydantic-settings。環境変数・.env からの設定（NoDecode でカンマ区切りの一覧を読む）。
- starlette.datastructures: >=1.0 (runtime) pip install starlette。fastapi に同梱（HTTPException の基底・ASGI の型・Headers）。
- starlette.exceptions: >=1.0 (runtime) pip install starlette。fastapi に同梱（HTTPException の基底・ASGI の型・Headers）。
- starlette.types: >=1.0 (runtime) pip install starlette。fastapi に同梱（HTTPException の基底・ASGI の型・Headers）。
- Python 3.10 以上。pip install fastapi starlette pydantic pydantic-settings httpx。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- fastapi_app.py

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. fastapi_app.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_fastapi_app.py）を同じフォルダーに置き、pytest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.py

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- 本文サイズの上限は自前の ASGI ミドルウェアで行う（FastAPI 0.165 の max_body_size 引数は例外ハンドラーより外側で text/plain の 413 を返すため使わない）。500 の応答は最外層の ServerErrorMiddleware が返すので CORS ヘッダーが付かない。X-Request-ID は形式が安全なものだけ受け取る（信頼できないクライアントから直接受けるなら trust_request_id_header=False）。本番では /docs と /openapi.json を閉じる。FastAPI 0.165 のネイティブの OpenTelemetry 計装は既定でグローバルのプロバイダーに送るため、ログの送り先を設定すると例外メッセージも送られる。Starlette 1.x の TestClient は httpx を使うと非推奨の警告（httpx2 を勧める）が出る。
- 同梱テスト（fastapi.testclient の TestClient・httpx）で lifespan の準備と後片付け、共有クライアントとルーターの接頭辞、OpenAPI のタイトル・版と本番での非公開、リクエスト ID の受け取りと生成、404 / 405 / 409 / 402 / 422 / 413（Content-Length と chunked）/ 500 の problem+json と中身の非公開、検証エラーで入力値を返さないこと、Content-Type のない本文の拒否、CORS の許可・拒否、設定の環境変数からの読み込みと誤りの検出を確認。FastAPI 0.165.0・Starlette 1.10・Pydantic 2.14・pydantic-settings 2.16・Python 3.13 で実行。uvicorn での起動・プロキシ越しの動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・pytest を実行する。
- 同梱のテスト（test_fastapi_app.py）を実行する（pip install fastapi starlette pydantic pydantic-settings httpx pytest）。
- example.py の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（20 passed, 1 warning）。外部サービス（JWKS など）は差し替えて未接続; npm run catalog:test-databricks -- --library=stack-library

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/fastapi/fastapi_app.py",
    "commit": null,
    "sha256": "8332055ebcadd91b34f404ef1e9a9dd9ce2fe61b4aedfb35f17226e99d04801a",
    "modified": false
  },
  "provenance": [
    {
      "file": "fastapi_app.py",
      "path": "scripts/catalog/stack-library/fastapi/fastapi_app.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

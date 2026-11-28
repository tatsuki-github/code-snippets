# FastAPI の CRUD ルーター（APIRouter・Pydantic 2：Create / 部分更新 / Read のモデル・カーソルのページング・所有者ごとの 404 と 409・ETag と If-Match の楽観ロック・Depends で差し込むリポジトリの Protocol とメモリ実装）

ID: d5a77a89-aa63-48f0-a2f3-01f8d07d16f4
Revision: 1
Fingerprint: 2afdcd105d01cad34bd7b329ab81f80d4b0052030bfb1fa3082c6469cb475a8b

## 用途
create_items_router() で items 資源の一覧・作成・取得・部分更新・削除の APIRouter を作る。Pydantic の ItemCreate / ItemUpdate（送った項目だけ変える）/ ItemRead（内部項目を出さない）、作成日時＋ID のカーソルのページング、他人のものは 404・同名は 409・版の不一致は 412、所有者 ID は認証の依存から受け取り、リポジトリは Protocol と Depends で差し替える（開発・テスト用のメモリ実装つき）。
- FastAPIを新しい案件に組み込むときの土台として。
- create_items_router() で items 資源の一覧・作成・取得・部分更新・削除の APIRouter を作る。Pydantic の ItemCreate / ItemUpdate（送った項目だけ変える）/ ItemRead（内部項目を出さない）、作成日時＋ID のカーソルのページング、他人のものは 404・同名は 409・版の不一致は 412、所有者 ID は認証の依存から受け取り、リポジトリは Protocol と Depends で差し替える（開発・テスト用のメモリ実装つき）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- asyncio: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- base64: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- binascii: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- uuid: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- fastapi: >=0.165 (runtime) pip install fastapi。APIRouter・Depends・Query・Header。
- pydantic: >=2.10 (runtime) pip install pydantic。fastapi に同梱（StringConstraints・model_validator・from_attributes）。
- Python 3.10 以上。pip install fastapi pydantic。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- fastapi_crud_router.py

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. fastapi_crud_router.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_fastapi_crud_router.py）を同じフォルダーに置き、pytest で実行する（外部サービスには接続しない）。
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
- このファイルは from __future__ import annotations を使わない（関数内で作る Annotated の依存が文字列の注釈になると、FastAPI がクエリ引数と誤認する）。メモリ実装はプロセス内だけで再起動で消え、複数ワーカーでは共有されない。本番は Protocol を DB で実装し、(owner_id, name) の UNIQUE 制約と UPDATE ... WHERE version = ? で一意性と版を守る。エラーの本文は HTTPException の detail なので、problem+json にするなら fastapi_app のハンドラーと組み合わせる。
- 同梱テスト（TestClient・httpx）で作成と Location / ETag、内部項目の非公開、入力の検証（空・長すぎ・余計な項目・UUID・limit の範囲）、所有者ごとの 404、同名の 409（他人は可・自分自身は可）、部分更新と null の扱い、If-Match の 412 と必須化の 428、カーソルのページング（割り切れる件数・status の絞り込み）、不正なカーソルの 400、dependency_overrides での差し替えを確認。FastAPI 0.165.0・Pydantic 2.14・Python 3.13 で実行。DB を使う実装は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・pytest を実行する。
- 同梱のテスト（test_fastapi_crud_router.py）を実行する（pip install fastapi pydantic pytest）。
- example.py の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（18 passed, 1 warning）。外部サービス（JWKS など）は差し替えて未接続; npm run catalog:test-databricks -- --library=stack-library

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/fastapi/fastapi_crud_router.py",
    "commit": null,
    "sha256": "6dd36706c4a8743f487081ff25c8bfa7b6721d95b43561d19e9ad78c0d56e812",
    "modified": false
  },
  "provenance": [
    {
      "file": "fastapi_crud_router.py",
      "path": "scripts/catalog/stack-library/fastapi/fastapi_crud_router.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

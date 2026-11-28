# FastAPI の Bearer JWT 検証（PyJWT の PyJWKClient・OIDC 共通：JWKS のキャッシュと鍵のローテーション・RS256 / ES256・iss・aud・exp・Entra ID / Supabase / Auth0 の雛形・スコープとロールの Depends・401 と 403 と WWW-Authenticate）

ID: 727e24d2-ec5d-48b3-bcca-1d59d484461e
Revision: 1
Fingerprint: 7b7834802345d878e3c39eddf0528de8f108baa95ff876d4120e4dfb96fd68d8

## 用途
OIDC のアクセストークンを JWKS で検証して Principal（sub・スコープ・ロール・クレーム）を返す JWTVerifier と、FastAPI の依存 get_principal / get_optional_principal / require_scopes / require_roles。JWKS は PyJWKClient がキャッシュし、未知の kid では cooldown つきで取り直す。設定は環境変数（OIDC_*）か Entra ID・Supabase・Auth0 の雛形から作り、未認証・不正は 401（RFC 6750 の WWW-Authenticate）、権限不足は 403、JWKS の障害は 503 と区別する。
- FastAPIを新しい案件に組み込むときの土台として。
- OIDC のアクセストークンを JWKS で検証して Principal（sub・スコープ・ロール・クレーム）を返す JWTVerifier と、FastAPI の依存 get_principal / get_optional_principal / require_scopes / require_roles。JWKS は PyJWKClient がキャッシュし、未知の kid では cooldown つきで取り直す。設定は環境変数（OIDC_*）か Entra ID・Supabase・Auth0 の雛形から作り、未認証・不正は 401（RFC 6750 の WWW-Authenticate）、権限不足は 403、JWKS の障害は 503 と区別する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- jwt: >=2.15 (runtime) pip install pyjwt[crypto]。PyJWT（PyJWKClient の cooldown_duration を使う）。RS256 / ES256 の検証に cryptography が要るので [crypto] つきで入れる。
- fastapi: >=0.165 (runtime) pip install fastapi。Depends・HTTPBearer。
- fastapi.security: >=0.165 (runtime) pip install fastapi。Depends・HTTPBearer。
- pydantic: >=2.10 (runtime) pip install pydantic。fastapi に同梱（設定の検証）。
- pydantic_settings: >=2.7 (runtime) pip install pydantic-settings。OIDC_ 接頭辞の環境変数から設定を読む。
- Python 3.10 以上。pip install pyjwt[crypto] fastapi pydantic pydantic-settings。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- fastapi_auth.py

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. fastapi_auth.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_fastapi_auth.py）を同じフォルダーに置き、pytest で実行する（外部サービスには接続しない）。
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
- PyJWKClient は同期の HTTP なので依存は def（スレッドプールで実行）にしてある。async def から verify を直接呼ばない。アクセストークン（ID トークンではない）を送ること。Entra ID は v2.0 のトークンを前提にし（アプリ登録で requestedAccessTokenVersion=2）、マルチテナントの issuer は扱わない。Supabase は非対称の JWT 署名鍵に移行したプロジェクトのみ（旧来の HS256 の共有秘密は JWKS で検証できない）。Auth0 の issuer は末尾の / まで一致させる。WWW-Authenticate の error_description は ASCII に限るので英語、本文の detail は日本語。トークンのクレームをログにそのまま出さない。
- 同梱テスト（cryptography で作った RSA / EC 鍵で PyJWT が署名し、PyJWKClient の urllib の opener だけを偽物にしてネットワークに出ない）で正常系、JWKS のキャッシュ（3 回で取得 1 回）、トークンなし・Basic・形式不正・kid なしの 401、期限切れ・aud / iss 違い・exp / sub なし・nbf の 401 と WWW-Authenticate、leeway、別の鍵の署名、HS256 と none のすり替えの拒否、鍵のローテーション（未知の kid で取り直し）と cooldown 中の抑止、JWKS 障害の 503、スコープ不足の 403 insufficient_scope、ロール、任意の認証、ES256 と入れ子のクレーム（Supabase 形式）、Auth0 の permissions と名前空間つきクレーム、設定の環境変数と危険な値の拒否を確認。PyJWT 2.15.1・cryptography 50・FastAPI 0.165.0・Python 3.13 で実行。実際の Entra ID / Supabase / Auth0 のトークンでは未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・pytest を実行する。
- 同梱のテスト（test_fastapi_auth.py）を実行する（pip install pyjwt[crypto] fastapi pydantic pydantic-settings pytest）。
- example.py の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（24 passed, 1 warning）。外部サービス（JWKS など）は差し替えて未接続; npm run catalog:test-databricks -- --library=stack-library

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/fastapi/fastapi_auth.py",
    "commit": null,
    "sha256": "b0a212bf2b2bc3cddb81fcff61844e6d844d6a61c823d2ba58a3a74bb317dee1",
    "modified": false
  },
  "provenance": [
    {
      "file": "fastapi_auth.py",
      "path": "scripts/catalog/stack-library/fastapi/fastapi_auth.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

# Microsoft Entra External ID（CIAM）の Auth.js 設定と、Entra のアクセス トークンを API で検証する関数（jose：issuer・audience・tid・scp / roles・時計のずれ）

ID: bd2e137b-538b-47ac-af8b-dd2991ab969f
Revision: 1
Fingerprint: c316d7e5a0bb5d57526e22e3b013d0c5fb16b92bf2aa9eca55813a02f848c685

## 用途
Entra External ID（https://<テナントID>.ciamlogin.com/<テナントID>/v2.0）を Auth.js の MicrosoftEntraID プロバイダーで使う設定と、API 側で Workforce / External ID 両方のアクセス トークンを jose の createRemoteJWKSet + jwtVerify で検証する関数。issuer・audience・exp / nbf（時計のずれの許容）・tid・クライアント・scp（委任）/ roles（アプリ）を確かめ、失敗は 401 / 403 と WWW-Authenticate にする。
- 認証サービスの組み込みを新しい案件に組み込むときの土台として。
- Entra External ID（https://<テナントID>.ciamlogin.com/<テナントID>/v2.0）を Auth.js の MicrosoftEntraID プロバイダーで使う設定と、API 側で Workforce / External ID 両方のアクセス トークンを jose の createRemoteJWKSet + jwtVerify で検証する関数。issuer・audience・exp / nbf（時計のずれの許容）・tid・クライアント・scp（委任）/ roles（アプリ）を確かめ、失敗は 401 / 403 と WWW-Authenticate にする。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- jose: ^6.2.18 (runtime) JWT の検証と JWKS の取得・キャッシュ（Node.js・Edge・Workers で動く）。
- next-auth: ^5.0.0-beta.32 (runtime) MicrosoftEntraID プロバイダー（entraExternalIdProvider.ts だけが使う。API だけなら不要）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install jose next-auth。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- entraExternalId.ts
- entraExternalIdProvider.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. entraExternalId.ts、entraExternalIdProvider.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（entraExternalId.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- External ID のメタデータとトークンの iss はテナント ID のホスト（https://<テナントID>.ciamlogin.com/<テナントID>/v2.0）で、ポータルに出る authority（<テナント名>.ciamlogin.com）とは違う。Auth.js は issuer の完全一致を求めるので前者を使い、実際のトークンの iss を一度確かめて違えば extraIssuers に足す。API のアプリ登録で requestedAccessTokenVersion を 2 にし、aud にはクライアント ID と api://... の両方を入れる。Microsoft Graph 向けのトークンは自前の API では検証できない。ユーザーの識別は oid を使う。JWKS の取得失敗（ネットワーク）は 401 にせず投げ直す。既存の JWT 署名の自作スニペットとは別物で、Entra が発行したトークンの検証に特化する。
- 同梱テスト（entraExternalId.test.ts）で、jose で作った RSA 鍵と createLocalJWKSet（ネットワークに出ない）を使い、正しいトークン・issuer / audience / tid の不一致・未知の kid・HS256・期限切れと時計のずれ・nbf・スコープ不足の 403 と WWW-Authenticate・許可外のクライアント・v1 トークン・アプリ ロールのトークン、Auth.js のプロバイダー設定（issuer・スコープ・profile）を確認。実際の Entra テナントのトークン・JWKS・サインインは未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（entraExternalId.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/auth/entraExternalId.ts",
    "commit": null,
    "sha256": "7f87a5798848f6a133b478b426c90f61a01cf465a861cd6df3383d8f78dc9d45",
    "modified": false
  },
  "provenance": [
    {
      "file": "entraExternalId.ts",
      "path": "scripts/catalog/stack-library/auth/entraExternalId.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "entraExternalIdProvider.ts",
      "path": "scripts/catalog/stack-library/auth/entraExternalIdProvider.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

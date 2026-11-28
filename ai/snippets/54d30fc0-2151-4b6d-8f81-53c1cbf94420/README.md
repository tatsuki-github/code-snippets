# Auth.js v5（next-auth beta）の auth.ts（GitHub・Google・Entra ID、JWT セッション、role を session に載せる、ドメイン制限、proxy.ts での到達判定）

ID: 54d30fc0-2151-4b6d-8f81-53c1cbf94420
Revision: 1
Fingerprint: 30dfbd9814623a94aef291ad27e4e122103a32db93351fbc09d94f3b942a0237

## 用途
NextAuth({...}) から handlers / auth / signIn / signOut を export する auth.ts の土台。GitHub・Google・Microsoft Entra ID を環境変数があるものだけ有効にし、JWT セッションの callbacks で role を token と session.user に載せる。サインインを許すメールのドメイン（と Entra のテナント）を制限し、proxy.ts の authorized コールバックでパスごとに未ログイン・権限不足を振り分ける。
- 認証サービスの組み込みを新しい案件に組み込むときの土台として。
- NextAuth({...}) から handlers / auth / signIn / signOut を export する auth.ts の土台。GitHub・Google・Microsoft Entra ID を環境変数があるものだけ有効にし、JWT セッションの callbacks で role を token と session.user に載せる。サインインを許すメールのドメイン（と Entra のテナント）を制限し、proxy.ts の authorized コールバックでパスごとに未ログイン・権限不足を振り分ける。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- next-auth: ^5.0.0-beta.32 (runtime) Auth.js の Next.js 版（v5 はベータ版。プロバイダーは next-auth/providers/*）。
- zod: ^4.6.7 (runtime) 環境変数とセッションの値の検証。
- Node.js 20 以上（ESM・TypeScript strict）。npm install next-auth zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- authjsConfig.ts
- authjsPolicy.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. authjsConfig.ts、authjsPolicy.ts を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（authjsConfig.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.tsx

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- next-auth v5 はベータ版で、マイナー更新でも API が変わることがある（版を固定する）。型拡張（declare module 'next-auth'）は使わず、getSessionUser() で session.user を検証して取り出す。JWT セッションなので、ロールの変更は再サインインまで反映されない（即時に反映するなら jwt コールバックで DB を引く）。GitHub のメールは確認済みとは限らないため、ドメイン制限をかけると既定では通さない（AUTH_TRUST_GITHUB_EMAIL で明示的に許す）。Entra ID の issuer は common ではなくテナント ID 入りにする。proxy.ts の config.matcher はファイル内に直接書く。既存の JWT 署名・パスワード ハッシュの自作スニペットとは別物で、OAuth / OIDC のサインインを Auth.js に任せる。
- 同梱テスト（authjsConfig.test.ts）で、ドメイン制限（サブドメイン・末尾一致の偽装）・Google の email_verified・Entra の tid・GitHub の扱い・ロールの決定・jwt / session コールバック・getSessionUser・オープン リダイレクト対策・パスごとの到達判定、createAuthConfig の環境変数の検証と authorized の 401 / 403 を確認（NextAuth() の呼び出しだけ偽物にし、プロバイダーは本物）。実際の OAuth プロバイダーとのサインインは未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（authjsConfig.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/auth/authjsConfig.ts",
    "commit": null,
    "sha256": "3f32118bddf9015d33ef7b0c8c45944e9fb5a44a90ede885f741a7f2d252df4e",
    "modified": false
  },
  "provenance": [
    {
      "file": "authjsConfig.ts",
      "path": "scripts/catalog/stack-library/auth/authjsConfig.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "authjsPolicy.ts",
      "path": "scripts/catalog/stack-library/auth/authjsPolicy.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

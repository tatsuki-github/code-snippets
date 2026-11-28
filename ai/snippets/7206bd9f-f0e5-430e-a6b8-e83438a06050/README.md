# next-intl 4 の組み立て一式（Next.js 16：defineRouting で ja / en・既定 ja・as-needed、createNavigation、getRequestConfig でメッセージの動的 import と既定言語への寄せ、proxy.ts の createMiddleware）

ID: 7206bd9f-f0e5-430e-a6b8-e83438a06050
Revision: 3
Fingerprint: 1d2e035aef59277e6197c458720bd45fa0d3a2c7b76c8d0a257e2a2730bf6ed7

## 用途
next-intl 4.16 で多言語化するときのファイル一式。routing（ja / en・既定 ja・localePrefix as-needed・言語の Cookie）、言語つきの Link / redirect / useRouter、リクエストごとの設定（[locale] の値を検証し未対応は ja へ寄せる・言語ごとのメッセージの動的 import・欠けた訳を既定言語で埋める・タイムゾーンの固定・訳の欠けの扱い）、proxy.ts 用の createMiddleware を分けて置く。使用例は [locale]/layout.tsx（generateStaticParams・setRequestLocale・NextIntlClientProvider）とページ。
- 多言語化（next-intl）を新しい案件に組み込むときの土台として。
- next-intl 4.16 で多言語化するときのファイル一式。routing（ja / en・既定 ja・localePrefix as-needed・言語の Cookie）、言語つきの Link / redirect / useRouter、リクエストごとの設定（[locale] の値を検証し未対応は ja へ寄せる・言語ごとのメッセージの動的 import・欠けた訳を既定言語で埋める・タイムゾーンの固定・訳の欠けの扱い）、proxy.ts 用の createMiddleware を分けて置く。使用例は [locale]/layout.tsx（generateStaticParams・setRequestLocale・NextIntlClientProvider）とページ。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- next-intl: ^4.16.2 (runtime) defineRouting・createNavigation・getRequestConfig・createMiddleware。
- next: ^16.4.6 (runtime) next/server の NextRequest（proxy の型）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install next-intl next。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- nextIntlRouting.ts
- nextIntlNavigation.ts
- nextIntlRequest.ts
- nextIntlProxy.ts
- messages-ja.json
- messages-en.json

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. nextIntlRouting.ts、nextIntlNavigation.ts、nextIntlRequest.ts、nextIntlProxy.ts、messages-ja.json、messages-en.json を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（nextIntlRouting.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- next-intl 4.16 では requestLocale と setRequestLocale が非推奨になり next/root-params への移行が案内されているが、root-params は Server Action・Route Handler でまだ使えないため両方で動く書き方にしている（移行の仕方は nextIntlRequest.ts の注記）。localePrefix は公開後に変えると URL が変わる。proxy.ts の matcher は字面で書き、/api とドットを含むパスを外す。NextIntlClientProvider は既定で全メッセージをブラウザへ送るので、秘密の文言を入れず、必要なら名前空間を絞る。メッセージの型を効かせる AppConfig の拡張（declare module）はプロジェクトの global.d.ts で行う。
- 同梱テスト（nextIntlRouting.test.ts）で、routing の値と locale の判定、getPathname の接頭辞、getRequestConfig の関数（言語の読み込み・未対応と未指定の寄せ・明示の locale の優先・既定言語での穴埋め・訳の欠けの警告と表示）、同梱の ja / en のキーの一致、本物の createMiddleware の書き換え・/ja のリダイレクト・Link ヘッダー・Accept-Language と Cookie の優先順を確認。next-intl の ESM が拡張子なしで next/* を import するため、テストは Node の解決フックで '.js' を補っている（vitest.config で next-intl をインライン化すれば不要）。実際の Next.js のビルドと描画（layout・NextIntlClientProvider）は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（nextIntlRouting.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/i18n/nextIntlRouting.ts",
    "commit": null,
    "sha256": "70522460221a51739e0a26c48f2c46053472fe0515f90ae8942d7550b9db5268",
    "modified": false
  },
  "provenance": [
    {
      "file": "nextIntlRouting.ts",
      "path": "scripts/catalog/stack-library/i18n/nextIntlRouting.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "nextIntlNavigation.ts",
      "path": "scripts/catalog/stack-library/i18n/nextIntlNavigation.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "nextIntlRequest.ts",
      "path": "scripts/catalog/stack-library/i18n/nextIntlRequest.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "nextIntlProxy.ts",
      "path": "scripts/catalog/stack-library/i18n/nextIntlProxy.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "messages-ja.json",
      "path": "scripts/catalog/stack-library/i18n/messages-ja.json",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "messages-en.json",
      "path": "scripts/catalog/stack-library/i18n/messages-en.json",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

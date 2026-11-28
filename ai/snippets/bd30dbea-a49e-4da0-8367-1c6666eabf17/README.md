# 環境変数の検証（Next.js 16・zod 4：サーバー専用と NEXT_PUBLIC_ の分離・起動時に一度だけ検証・足りない名前の一覧・クライアントからサーバー値を読めなくする）

ID: bd30dbea-a49e-4da0-8367-1c6666eabf17
Revision: 1
Fingerprint: 22ee36be5f99aae081785e03fc89ef016a4c7f3062893e7dc95a94fd481248c3

## 用途
createEnv に server（サーバー専用）と client（NEXT_PUBLIC_）の zod スキーマを渡し、モジュールの評価時に一度だけ検証して型つきの値を返す。足りない・不正な変数名を値を出さずに一覧で投げ、クライアントではサーバー専用の値を読むと例外にする。NEXT_PUBLIC_ の値はビルド時の置き換えに合わせて字面で受け取る。
- Next.js App Routerを新しい案件に組み込むときの土台として。
- createEnv に server（サーバー専用）と client（NEXT_PUBLIC_）の zod スキーマを渡し、モジュールの評価時に一度だけ検証して型つきの値を返す。足りない・不正な変数名を値を出さずに一覧で投げ、クライアントではサーバー専用の値を読むと例外にする。NEXT_PUBLIC_ の値はビルド時の置き換えに合わせて字面で受け取る。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- zod: ^4.6.7 (runtime) 環境変数の検証と型変換（z.coerce・z.stringbool）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- env.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. env.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（env.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- NEXT_PUBLIC_ の値はビルド時に process.env.NEXT_PUBLIC_X の字面だけが置き換わるので clientRuntimeEnv に 1 つずつ書く。ビルド後に値を変えても反映されない。起動時に落とすなら instrumentation.ts の register() で、ビルド時に落とすなら next.config.ts の先頭で import する。skipValidation を使うと型は信用できなくなる。空文字は既定で未設定と見なす。
- 同梱テスト（env.test.ts）で runtimeEnv と isServer を差し替え、型変換、足りない名前と不正な名前の一覧（値を出さない・空文字は未設定扱い）、クライアントでの client だけの検証とサーバー専用の値の拒否、process.env を読まないこと、接頭辞の誤りと clientRuntimeEnv の書き漏れの拒否、書き換えの禁止、skipValidation を確認。実際の Next.js のビルドでの置き換えは未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（env.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/nextjs/env.ts",
    "commit": null,
    "sha256": "892b0f0a737e938140aeb69476b6317ad8c49e9c36ac9778f56619861c515eb6",
    "modified": false
  },
  "provenance": [
    {
      "file": "env.ts",
      "path": "scripts/catalog/stack-library/nextjs/env.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

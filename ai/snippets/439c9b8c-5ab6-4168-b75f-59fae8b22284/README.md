# JSON Schema の検証（draft 2020-12 の主要なキーワード・$ref・format・エラーの場所と日本語メッセージ）

ID: 439c9b8c-5ab6-4168-b75f-59fae8b22284
Revision: 3
Fingerprint: 2bba52381504497e29afce9f384145bb191041f92f5466736ebe548c7a118373

## 用途
JSON Schema（type・enum・const・数値・文字列・配列・オブジェクト・prefixItems・contains・patternProperties・propertyNames・dependentRequired・allOf / anyOf / oneOf / not・if / then / else・boolean スキーマ・$ref / $defs / $anchor・再帰）で値を検証し、違反を JSON Pointer の場所・キーワード・日本語のメッセージつきですべて返す。スキーマの誤り（未知の type・存在しない $ref・不正な正規表現・循環参照）は検証前に SchemaError。format（date・date-time・email・uuid・ipv4・ipv6・uri・hostname）は有効にしたときだけ検証する。エラー数と $ref の深さに上限がある。
- JSON Schema の検証（draft 2020-12 の主要なキーワード・$ref・format・エラーの場所と日本語メッセージ）が必要な案件の実装で。
- JSON Schema（type・enum・const・数値・文字列・配列・オブジェクト・prefixItems・contains・patternProperties・propertyNames・dependentRequired・allOf / anyOf / oneOf / not・if / then / else・boolean スキーマ・$ref / $defs / $anchor・再帰）で値を検証し、違反を JSON Pointer の場所・キーワード・日本語のメッセージつきですべて返す。スキーマの誤り（未知の type・存在しない $ref・不正な正規表現・循環参照）は検証前に SchemaError。format（date・date-time・email・uuid・ipv4・ipv6・uri・hostname）は有効にしたときだけ検証する。エラー数と $ref の深さに上限がある。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- jsonSchema.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル jsonSchema.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- unevaluatedProperties / unevaluatedItems・$dynamicRef・外部の $ref（URL・別ファイル）・contentEncoding は未対応。pattern は信頼できる正規表現だけを使う（信頼できないスキーマの正規表現による暴走は、長さの上限だけが対策）。format は既定では検証しない（2020-12 の仕様どおり）。multipleOf は小数の誤差に許容を持たせている。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（jsonSchema.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/jsonSchema.ts",
    "commit": null,
    "sha256": "eb54c08e3fffa3218246df1d093e88c2cd56aab9df371d7afb8a1960ea9e56ad",
    "modified": false
  },
  "provenance": [
    {
      "file": "jsonSchema.ts",
      "path": "scripts/catalog/pc-library/jsonSchema.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

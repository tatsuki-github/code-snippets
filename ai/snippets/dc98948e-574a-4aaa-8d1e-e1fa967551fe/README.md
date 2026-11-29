# 多言語メッセージ JSON の突き合わせ（next-intl / ICU 形式：キーの不足・余分・取り違え、{name}・plural / select のプレースホルダーとタグの食い違い、構文の誤りを CI で検出）

ID: dc98948e-574a-4aaa-8d1e-e1fa967551fe
Revision: 1
Fingerprint: 8214b89f8fd952e350b497ec57ebb9c98a3b25f800d771ae0340a8ab7cb0f244

## 用途
言語ごとのメッセージ JSON を基準の言語と比べ、キーの不足・余分・文字列と名前空間の取り違え、ICU の引数（{name}・{count, plural, …}・{d, date} など分岐の中も含む）の名前と種類の違い、リッチテキストのタグの違い、構文の誤り（括弧・タグの対応・other のない plural）、'.' を含むキー、空文字を一覧にする。plural の分岐は言語ごとに違ってよいので比べない。CI 用に整形と終了判定の関数を含む。
- 多言語化（next-intl）を新しい案件に組み込むときの土台として。
- 言語ごとのメッセージ JSON を基準の言語と比べ、キーの不足・余分・文字列と名前空間の取り違え、ICU の引数（{name}・{count, plural, …}・{d, date} など分岐の中も含む）の名前と種類の違い、リッチテキストのタグの違い、構文の誤り（括弧・タグの対応・other のない plural）、'.' を含むキー、空文字を一覧にする。plural の分岐は言語ごとに違ってよいので比べない。CI 用に整形と終了判定の関数を含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible

- Node.js 20 以上（ESM・TypeScript strict）。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- messageKeysCheck.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. messageKeysCheck.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（messageKeysCheck.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- ICU メッセージ形式（next-intl / FormatJS の {name}）が対象で、i18next の {{name}} 形式は対象外（そちらは既存の「翻訳 JSON のキーと i18next 補間の差分検査」を使う）。アポストロフィは ICU と同じ扱い（'' は '、'{…}' は文字）。書式つきの引数（{d, date, ::yyyyMMdd}）の書式の中身と、訳文の自然さ・長さは検査しない。
- 同梱テスト（messageKeysCheck.test.ts）で、単純・書式つき・plural / select / selectordinal（offset・=N・分岐の中の引数）の引数の取り出し、アポストロフィの扱い、タグ（入れ子・自己終了・タグでない <）、構文の誤り 8 種、平らにする処理と不正なキー、不足・余分・取り違え・プレースホルダー・タグの違いの検出と並び順、構文の誤りの除外、baseLocale・ignore・allowEmpty、3 言語以上、整形と終了判定を確認。intl-messageformat の実際の構文解析との突き合わせは未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（messageKeysCheck.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/i18n/messageKeysCheck.ts",
    "commit": null,
    "sha256": "aac73873cf980cbae7314d3942924d9e79d640630d6518128e3323e6a6cc3b00",
    "modified": false
  },
  "provenance": [
    {
      "file": "messageKeysCheck.ts",
      "path": "scripts/catalog/stack-library/i18n/messageKeysCheck.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

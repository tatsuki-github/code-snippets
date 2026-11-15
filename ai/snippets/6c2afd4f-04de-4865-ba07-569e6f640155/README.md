# Markdown → HTML（CommonMark + GFM の表・取り消し線・生の HTML は既定でエスケープ・危険な URL を無効化）

ID: 6c2afd4f-04de-4865-ba07-569e6f640155
Revision: 3
Fingerprint: 4e77fc934254e0c330f68c40b6683659f81c1d9ca75d4d22b69e883bf3f78192

## 用途
Markdown を HTML にする。CommonMark の見出し（ATX・setext）・段落・強調（delimiter run の規則）・コード（スパン・インデント・フェンス・言語）・引用・リスト（密・ゆるい・入れ子・番号の開始）・リンク・画像・参照定義・自動リンク・ハードブレーク・エスケープ・文字参照・区切り線と、GFM の表（配置）・取り消し線に対応する。生の HTML は既定で文字として表示し、javascript: / vbscript: / file: / data: の URL（自動リンク・画像を含む）は無効にし、属性・URL・タイトルはエスケープする。入れ子の深さと入力の大きさに上限があり、悪意のある入力（強調 2 万組・ハードブレーク 5 万・参照定義 5000 など）でも線形に近い時間で終わる。
- Markdown → HTML（CommonMark + GFM の表・取り消し線・生の HTML は既定でエスケープ・危険な URL を無効化）が必要な案件の実装で。
- Markdown を HTML にする。CommonMark の見出し（ATX・setext）・段落・強調（delimiter run の規則）・コード（スパン・インデント・フェンス・言語）・引用・リスト（密・ゆるい・入れ子・番号の開始）・リンク・画像・参照定義・自動リンク・ハードブレーク・エスケープ・文字参照・区切り線と、GFM の表（配置）・取り消し線に対応する。生の HTML は既定で文字として表示し、javascript: / vbscript: / file: / data: の URL（自動リンク・画像を含む）は無効にし、属性・URL・タイトルはエスケープする。入れ子の深さと入力の大きさに上限があり、悪意のある入力（強調 2 万組・ハードブレーク 5 万・参照定義 5000 など）でも線形に近い時間で終わる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- markdown.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル markdown.ts を同じフォルダへ配置し、import パスを調整する。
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
- HTML → Markdown の逆変換は含まない。脚注・定義リスト・タスクリスト・数式・絵文字の短縮記法・URL の自動リンク化（linkify）は未対応。html: true は信頼できる入力にだけ使う（スクリプトも通る）。名前つきの文字参照は約 50 個。IDN の URL のパニコード変換は行わない。複数行のコードスパンの行頭の空白は CommonMark の仕様どおり取り除く（markdown-it は残す）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（markdown.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/markdown.ts",
    "commit": null,
    "sha256": "5fd26f50bf544117fdcf0801db1af8820007d846d6ff7d3dcf93ce3052b8c82b",
    "modified": false
  },
  "provenance": [
    {
      "file": "markdown.ts",
      "path": "scripts/catalog/pc-library/markdown.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

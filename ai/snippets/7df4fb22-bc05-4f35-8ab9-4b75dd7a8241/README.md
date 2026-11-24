# テキストの差分（Myers 法の最小の編集・unified diff の生成と適用・語 / 文字単位・HTML への描画）

ID: 7df4fb22-bc05-4f35-8ab9-4b75dd7a8241
Revision: 4
Fingerprint: 31d48a7a28cca9888255d2b84b7f04f5eb517bdc76bd6083f88d679bc6bf3be7

## 用途
配列・行・語・文字の最小の編集列（Myers の O(ND) 法。先頭と末尾の共通部分を除き、計算量の上限つき）、GNU diff -u と同じ形式の unified diff の生成（文脈の行数・ハンクの結合・「\ No newline at end of file」）と適用（行がずれていても文脈の合う場所に適用し、合わなければ何も変えずにエラー）、語（日本語は 1 文字ずつ）単位の差分、変更箇所を <del> / <ins> で示すエスケープ済みの HTML への描画を備える。
- テキストの差分（Myers 法の最小の編集・unified diff の生成と適用・語 / 文字単位・HTML への描画）が必要な案件の実装で。
- 配列・行・語・文字の最小の編集列（Myers の O(ND) 法。先頭と末尾の共通部分を除き、計算量の上限つき）、GNU diff -u と同じ形式の unified diff の生成（文脈の行数・ハンクの結合・「\ No newline at end of file」）と適用（行がずれていても文脈の合う場所に適用し、合わなければ何も変えずにエラー）、語（日本語は 1 文字ずつ）単位の差分、変更箇所を <del> / <ins> で示すエスケープ済みの HTML への描画を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- textDiff.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル textDiff.ts を同じフォルダへ配置し、import パスを調整する。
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
- 行のペアを動かす移動の検出・単語単位のハンクの結合・バイナリの差分は対象外。巨大な差分は計算量の上限（maxCost）を超えると、最小ではない「全部入れ替え」になる。パッチの適用は fuzz なし（文脈が一致する場所だけ）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（textDiff.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/textDiff.ts",
    "commit": null,
    "sha256": "55f84c9389df5020b6d4ab61bad43e9dbb8518cb18662a4f4906e511a727465f",
    "modified": false
  },
  "provenance": [
    {
      "file": "textDiff.ts",
      "path": "scripts/catalog/pc-library/textDiff.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

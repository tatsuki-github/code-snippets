# 外部コマンドの安全な実行（シェルを使わない・環境変数の許可リスト・タイムアウトで木ごと終了）と ffmpeg・ImageMagick・pdftoppm・tesseract・ssh・rsync・デスクトップ通知の引数ビルダー

ID: b23bb8b9-b7ee-4674-9280-a94d7f5762d9
Revision: 1
Fingerprint: 6fa07a4dcf8f8567fff4df48d3193bfdd1925336fbd0226cae7f40cc416e05a7

## 用途
外部コマンドを、実行ファイルと引数の配列で、シェルを使わずに実行する（; | $() ` を含む値もそのまま 1 つの引数）。環境変数は許可したものだけ渡し、タイムアウトで孫プロセスまで終了し、出力は上限まで、AbortSignal で中断できる。ffmpeg（変換・サムネイル・音声）・ImageMagick・pdftoppm・tesseract・ssh・rsync・OS の通知の引数を、危険な形式（URL・@ファイル・ハイフン始まり）を拒否して作る。
- 外部コマンドの安全な実行（シェルを使わない・環境変数の許可リスト・タイムアウトで木ごと終了）と ffmpeg・ImageMagick・pdftoppm・tesseract・ssh・rsync・デスクトップ通知の引数ビルダーが必要な案件の実装で。
- 外部コマンドを、実行ファイルと引数の配列で、シェルを使わずに実行する（; | $() ` を含む値もそのまま 1 つの引数）。環境変数は許可したものだけ渡し、タイムアウトで孫プロセスまで終了し、出力は上限まで、AbortSignal で中断できる。ffmpeg（変換・サムネイル・音声）・ImageMagick・pdftoppm・tesseract・ssh・rsync・OS の通知の引数を、危険な形式（URL・@ファイル・ハイフン始まり）を拒否して作る。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- child_process: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- runCommand.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル runCommand.ts を同じフォルダへ配置し、import パスを調整する。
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
- ffmpeg は -n（上書きしない）で既存の出力があっても終了コード 0 を返すことがあるので、出力の有無を事前に確認する。macOS / Windows の通知は引数の組み立てだけを検証しており、実機の表示は未確認。.bat / .cmd は実行できない。ImageMagick は 6 系（convert）と 7 系（magick）を binary で選ぶ。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（runCommand.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/runCommand.ts",
    "commit": null,
    "sha256": "21f7ac7ee1c54a72ad8b4b1a644e951e1ed35f56e1fb9127d2477bdbe8c68c35",
    "modified": false
  },
  "provenance": [
    {
      "file": "runCommand.ts",
      "path": "scripts/catalog/pc-library/runCommand.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

# CSV の読み書き（RFC 4180・Excel/Shift_JIS 対応）

ID: 470d73df-4822-4a5b-83c6-45270688563e
Revision: 6
Fingerprint: 5982f58bee81dd23a38a330affbbf30bca6f5fede95f5af8e4c0a036734d8ad4

## 用途
引用符・改行・BOM に対応した CSV パーサーと、Excel で開ける CSV 出力（数式インジェクション対策付き）。
- CSV の読み書き（RFC 4180・Excel/Shift_JIS 対応）が必要な案件の実装で。
- 引用符・改行・BOM に対応した CSV パーサーと、Excel で開ける CSV 出力（数式インジェクション対策付き）。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- csv.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル csv.ts を同じフォルダへ配置し、import パスを調整する。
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
- 全体をメモリに読み込む。数十万行以上はストリーミング処理を検討する。文字コード変換は Shift_JIS のデコードのみ（出力は UTF-8 BOM 付き）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（csv.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/csv.ts",
    "commit": null,
    "sha256": "647601044430d36caef478ebedb9544bab5d7019f7df90d215cb4e7e722af12f",
    "modified": false
  },
  "provenance": [
    {
      "file": "csv.ts",
      "path": "scripts/catalog/biz-library/csv.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

# 行動ログの分析（セッション化・ファネル・継続率のコホート）

ID: e73ef4e4-cdaa-44de-8601-759ad71d01ef
Revision: 1
Fingerprint: babeebd71615526b19f02d15fa7ec919137f2d6289cad33484796ce95c11b7bf

## 用途
利用者ごとの行動ログを無操作の時間でセッションに分け、順番つきの段階を期限内に通った人数と転換率（ファネル）、初回の日・週ごとのコホートの継続率を求める。日付の区切りはタイムゾーンを考慮する。
- 行動ログの分析（セッション化・ファネル・継続率のコホート）が必要な案件の実装で。
- 利用者ごとの行動ログを無操作の時間でセッションに分け、順番つきの段階を期限内に通った人数と転換率（ファネル）、初回の日・週ごとのコホートの継続率を求める。日付の区切りはタイムゾーンを考慮する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- eventSessions.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル eventSessions.ts を同じフォルダへ配置し、import パスを調整する。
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
- ファネルは利用者ごとに最も先まで進んだ試行を数える（GA4 などの集計方法と差が出ることがある）。週の区切りは月曜または日曜。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（eventSessions.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/eventSessions.ts",
    "commit": null,
    "sha256": "77ff0ca20f2b3821a277f4463c180bd05fffc40556f4614a8f94df249620c5a7",
    "modified": false
  },
  "provenance": [
    {
      "file": "eventSessions.ts",
      "path": "scripts/catalog/pc-library/eventSessions.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

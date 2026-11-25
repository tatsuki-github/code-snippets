# テスト用の時計とタイマー（setTimeout / setInterval を時刻順に実行・async の処理も進める・無限ループの検出）

ID: 48d6ef49-c3a6-431c-818e-18e9f9339ed2
Revision: 2
Fingerprint: 9294ec5e70580089623dc563f0eef25946873361a5349f8d07a0dae03b51aacd

## 用途
グローバルを書き換えずに、時計を受け取るコードへ偽の時計を渡して、再試行の間隔・有効期限・定期実行を実時間を待たずに確かめる。tickAsync は各タイマーの間で Promise の続きを流すので await を挟む処理も順に進む。
- テスト用の時計とタイマー（setTimeout / setInterval を時刻順に実行・async の処理も進める・無限ループの検出）が必要な案件の実装で。
- グローバルを書き換えずに、時計を受け取るコードへ偽の時計を渡して、再試行の間隔・有効期限・定期実行を実時間を待たずに確かめる。tickAsync は各タイマーの間で Promise の続きを流すので await を挟む処理も順に進む。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- fakeClock.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fakeClock.ts を同じフォルダへ配置し、import パスを調整する。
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
- Date.now や setTimeout を直接呼ぶコードには効かない（時計を引数で受け取る作りにする）。グローバルごと差し替えるなら vitest の vi.useFakeTimers を使う。マイクロタスクは一定回数だけ流すので、深い Promise の連鎖は flushMicrotasks の回数を増やす。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（fakeClock.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/fakeClock.ts",
    "commit": null,
    "sha256": "586382369874d7345d01e49ed229014307c87fddf3bb16ecb36fc48189c25173",
    "modified": false
  },
  "provenance": [
    {
      "file": "fakeClock.ts",
      "path": "scripts/catalog/biz-library/fakeClock.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

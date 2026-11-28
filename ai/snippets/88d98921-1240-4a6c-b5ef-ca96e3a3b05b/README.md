# SaaS の指標計算（MRR の動き・NRR/GRR・解約率・LTV・回収期間・NPS・CSAT）

ID: 88d98921-1240-4a6c-b5ef-ca96e3a3b05b
Revision: 1
Fingerprint: bb8201e150739eccbf184d3ae885caf0845a265b924dc3457a0e94399d1deb2e

## 用途
顧客ごとの月次の MRR から、新規・拡大・縮小・解約・再開に分けた増減、NRR・GRR・顧客数ベースの解約率を出す（start + 増減 = end の検算つき）。LTV・CAC 回収期間・NPS・CSAT の計算も含む。
- SaaS の指標計算（MRR の動き・NRR/GRR・解約率・LTV・回収期間・NPS・CSAT）が必要な案件の実装で。
- 顧客ごとの月次の MRR から、新規・拡大・縮小・解約・再開に分けた増減、NRR・GRR・顧客数ベースの解約率を出す（start + 増減 = end の検算つき）。LTV・CAC 回収期間・NPS・CSAT の計算も含む。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- saasMetrics.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル saasMetrics.ts を同じフォルダへ配置し、import パスを調整する。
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
- MRR の定義（年額契約の月割り・割引・従量の扱い）は利用先で決めて渡す。コホート分析・予測は含まない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（saasMetrics.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/saasMetrics.ts",
    "commit": null,
    "sha256": "32de31605e7514faea4c9b78712d1bc8b49433b3a1d4e619742d5885eefd8b58",
    "modified": false
  },
  "provenance": [
    {
      "file": "saasMetrics.ts",
      "path": "scripts/catalog/biz-library/saasMetrics.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

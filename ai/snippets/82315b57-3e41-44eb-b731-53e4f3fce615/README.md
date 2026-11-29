# LLM評価の言語・用途別の最低件数と合格率ゲート

ID: 82315b57-3e41-44eb-b731-53e4f3fce615
Revision: 2
Fingerprint: 464d05c44235bc39c5c431595d37319a676bfadbdc893be84bfd8895aaef3101

## 用途
全体平均で見落としやすい言語・用途ごとに、評価件数と合格率の基準を確認します。
- LLM評価の言語・用途別の最低件数と合格率ゲートが必要な案件の実装で。
- 全体平均で見落としやすい言語・用途ごとに、評価件数と合格率の基準を確認します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- llmEvalSliceGate.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル llmEvalSliceGate.ts を同じフォルダへ配置し、import パスを調整する。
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
- 評価ケースと閾値は運用側で固定します。件数不足は合格から分離して追加評価に回します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（llmEvalSliceGate.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/llmEvalSliceGate.ts",
    "commit": null,
    "sha256": "a6e6ef7cc68fc69601600ebf0aa58b260a228ad97157142d597b2c1058115560",
    "modified": false
  },
  "provenance": [
    {
      "file": "llmEvalSliceGate.ts",
      "path": "scripts/catalog/biz-library/llmEvalSliceGate.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

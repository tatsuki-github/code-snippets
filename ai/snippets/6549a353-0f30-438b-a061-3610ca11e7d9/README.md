# LLM の分類の評価（混同行列・適合率 / 再現率 / F1・κ・信頼区間・McNemar 検定）

ID: 6549a353-0f30-438b-a061-3610ca11e7d9
Revision: 1
Fingerprint: f098e0eed9c4691aab5e1752089341d8d122d037427aec2208ce8dee2bb6f6cc

## 用途
正解ラベルと予測から混同行列・ラベルごとの適合率 / 再現率 / F1・マクロ / 加重平均・判定保留のカバー率・Cohen の κ・正解率の Wilson 信頼区間を出し、2 つのプロンプト・モデルの差を McNemar 検定で比べる。
- LLM の分類の評価（混同行列・適合率 / 再現率 / F1・κ・信頼区間・McNemar 検定）が必要な案件の実装で。
- 正解ラベルと予測から混同行列・ラベルごとの適合率 / 再現率 / F1・マクロ / 加重平均・判定保留のカバー率・Cohen の κ・正解率の Wilson 信頼区間を出し、2 つのプロンプト・モデルの差を McNemar 検定で比べる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- classifierMetrics.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル classifierMetrics.ts を同じフォルダへ配置し、import パスを調整する。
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
- 評価データの偏り（ラベルの比率・難易度）で結果が変わる。小さなデータでの差は信頼区間・検定の結果と合わせて判断する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（classifierMetrics.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/classifierMetrics.ts",
    "commit": null,
    "sha256": "0d8c7ed272d026287ed74bb690e4f6bf9524daad147dfbd81363a20700100e64",
    "modified": false
  },
  "provenance": [
    {
      "file": "classifierMetrics.ts",
      "path": "scripts/catalog/biz-library/classifierMetrics.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。

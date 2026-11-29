# Prometheus テキスト形式のカウンターとゲージ出力

ID: 90713551-82dd-4bb7-bf68-58e0fe5cd2cb
Revision: 3
Fingerprint: 042e66b8ba9fc98713c509875208e1efbc4ca86037ebc10b4e5d3e045cd3d6e2

## 用途
監視用の数値をPrometheusテキスト形式へ変換し、ラベルの改行や引用符をエスケープします。
- Prometheus テキスト形式のカウンターとゲージ出力が必要な案件の実装で。
- 監視用の数値をPrometheusテキスト形式へ変換し、ラベルの改行や引用符をエスケープします。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- prometheusText.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル prometheusText.ts を同じフォルダへ配置し、import パスを調整する。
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
- text/plain; version=0.0.4のcounterとgaugeに限定します。ヒストグラム、時系列の永続化、ラベル数の運用上限は利用先で扱います。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（prometheusText.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/prometheusText.ts",
    "commit": null,
    "sha256": "eb5995fae310a3a783d7cd994747f1551fdb21b4b390080c0a6b2c5915b110bb",
    "modified": false
  },
  "provenance": [
    {
      "file": "prometheusText.ts",
      "path": "scripts/catalog/biz-library/prometheusText.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
